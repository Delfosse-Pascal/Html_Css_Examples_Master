// Banc de test Chrome headless piloté par CDP (Node 22+, WebSocket natif, sans Puppeteer). Site : L’Atelier du calligraphe (58 démos HTML/CSS/JS traduites en français).
// Usage : node _site/tests/banc.mjs [socle|site|modules|reduit|contraste|horsligne|tout]   — captures dans _site/tests/captures/
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, mkdtempSync, existsSync, rmSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";
import { CONTRASTE } from "./contraste.mjs";

const RACINE = resolve(import.meta.dirname, "..", "..");
const CAPT = join(RACINE, "_site", "tests", "captures");
mkdirSync(CAPT, { recursive: true });
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MODE = process.argv[2] || "tout";
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const fu = (p) => pathToFileURL(join(RACINE, p)).href;
const res = [];
const note = (ok, nom, preuve) => { res.push({ ok, nom, preuve }); console.log(`${ok ? "✔" : "✘"} ${nom} — ${preuve}`); };
const PAGE = "pages/23-fullwebsite-design-agency.html"; // fiche + 1 vidéo + 17 images : visionneuse, holo, loupe, Exposition
const FICHE = "pages/01-social-icon-hover-glow-effect.html", VARIANTES = "pages/41-css-scroll-snap.html"; // fiche seule ; fiche + 7 pages
const MUSIQUE = "pages/musique.html", LECTEUR = "_site/musique.html", NB_SONS = 9; // dossier musique : page vinyles + lecteur en fenêtre
const CARROUSEL = "pages/galerie.html"; // grand rouleau des captures
const NB = 58; // démos

async function lancer(horsLigne, port) {
  const prof = mkdtempSync(join(tmpdir(), "banc-"));
  const args = ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run",
    "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--window-size=1920,1080", "about:blank"];
  if (horsLigne) args.push("--host-resolver-rules=MAP * ~NOTFOUND");
  const proc = spawn(CHROME, args, { stdio: "ignore" });
  let v;
  for (let i = 0; i < 100 && !v; i++) { await dormir(300); try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch {} }
  const ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const att = new Map(); const ecout = [];
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id && att.has(d.id)) { const { r, j } = att.get(d.id); att.delete(d.id); d.error ? j(new Error(JSON.stringify(d.error))) : r(d.result); }
    else ecout.forEach((f) => f(d));
  });
  const send = (method, params = {}, sessionId) => new Promise((r, j) => { const i = ++id; att.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  return { proc, send, ecout, port, fermer: () => new Promise((r) => { // profil temporaire effacé une fois Chrome sorti (sinon il reste dans %TEMP%)
    proc.once("exit", () => { try { rmSync(prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} r(); });
    try { ws.close(); } catch {} proc.kill(); }) };
}

async function page(b, url, mouvement = "no-preference") {
  const { targetId } = await b.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await b.send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => b.send(m, p, sessionId);
  const erreurs = [];
  b.ecout.push((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === "Runtime.exceptionThrown") erreurs.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
    if (d.method === "Runtime.consoleAPICalled" && (d.params.type === "error" || d.params.type === "assert")) erreurs.push("CONSOLE " + d.params.args.map((a) => a.value ?? a.description).join(" "));
    if (d.method === "Log.entryAdded" && d.params.entry.level === "error" && d.params.entry.source !== "network") erreurs.push("LOG " + d.params.entry.text);
  });
  await s("Runtime.enable"); await s("Log.enable"); await s("Page.enable");
  // headless signale « reduce » : on force no-preference, puis une passe dédiée en reduce
  await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: mouvement }, { name: "prefers-color-scheme", value: "light" }] });
  const p = {
    targetId, sessionId, s, erreurs,
    async aller(u, attente = 600) { await s("Page.navigate", { url: u }); await attendreCharge(); await dormir(attente); },
    async ev(expr) { const r = await s("Runtime.evaluate", { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval"); return r.result.value; },
    async taille(w, h = 1000) { await s("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }); },
    async clicVrai(sel) {
      const c = await p.ev(`const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
      await dormir(60);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await s("Input.dispatchMouseEvent", { type, x: c[0], y: c[1], button: "left", clickCount: 1 });
    },
    async souris(type, x, y, extra = {}) { await s("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra }); },
    async touche(key, code, kc, modifiers = 0) { for (const type of ["keyDown", "keyUp"]) await s("Input.dispatchKeyEvent", { type, key, code: code || key, windowsVirtualKeyCode: kc, modifiers }); },
    async capture(nom) { const { data } = await s("Page.captureScreenshot", { format: "png" }); writeFileSync(join(CAPT, nom + ".png"), Buffer.from(data, "base64")); return nom + ".png"; },
    fermer: () => b.send("Target.closeTarget", { targetId }),
  };
  let resoudre; const attendreCharge = () => new Promise((r) => { resoudre = r; setTimeout(r, 15000); });
  b.ecout.push((d) => { if (d.sessionId === sessionId && d.method === "Page.loadEventFired" && resoudre) resoudre(); });
  if (url) await p.aller(url);
  return p;
}

const MESURE = `
  const cw=document.documentElement.clientWidth;
  const union=(els)=>{const r=[...els].map(e=>e.getBoundingClientRect()).filter(r=>r.width);return {l:Math.min(...r.map(x=>x.left)),r:Math.max(...r.map(x=>x.right))}};
  const so=union(document.querySelectorAll('nav.social-menu li'));
  const tbEl=document.querySelector('header.toolbar');const tb=tbEl.getBoundingClientRect();
  const pills=[...tbEl.children].filter(e=>e.id!=='panneau-themes');
  // rangées : une pilule ouvre une nouvelle rangée si elle commence sous le bas de la rangée courante (hauteurs inégales tolérées)
  const rects=pills.map(e=>e.getBoundingClientRect()).filter(r=>r.width).sort((a,b)=>a.top-b.top);const tops=new Set();let bas=-1e9;
  for(const r of rects){if(r.top>=bas-2){tops.add(Math.round(r.top));bas=r.bottom}else bas=Math.max(bas,r.bottom)}
  const ordre=[...document.body.children].slice(0,3).map(e=>e.tagName.toLowerCase()+'.'+(e.className||'').toString().split(' ')[0]);
  const lis=[...document.querySelectorAll('nav.menu li')];
  return {cw, ecSocial:Math.abs((so.l+so.r)/2-cw/2), ecBarre:Math.abs((tb.left+tb.right)/2-cw/2), lignes:tops.size,
          debord:document.documentElement.scrollWidth-cw, ordre:ordre.join(' > '), dernier:lis.length?lis.at(-1).textContent.trim():'', nbMenu:lis.length};`;

function pages() {
  const out = ["index.html"];
  for (const f of readdirSync(join(RACINE, "pages")).sort()) if (f.endsWith(".html")) out.push("pages/" + f);
  return out;
}

async function socle(b) {
  const p = await page(b, fu("index.html"));
  for (const url of ["index.html", PAGE, FICHE, VARIANTES, MUSIQUE]) for (const w of [1920, 1280, 375]) {
    await p.taille(w); await p.aller(fu(url), 1200);
    const m = await p.ev(MESURE);
    note(m.ecSocial <= 2, `Menu social centré ${url} @${w}`, `écart ${m.ecSocial.toFixed(2)} px`);
    note(m.ecBarre <= 2 && (w < 600 || m.lignes === 1) && m.debord <= 0, `Barre centrée ${url} @${w}`, `écart ${m.ecBarre.toFixed(2)} px, ${m.lignes} ligne(s), débord ${m.debord} px`);
    note(m.ordre === "nav.social-menu > nav.menu > header.toolbar" && m.dernier === "✦ Mes sites", `Ordre des menus ${url} @${w}`, `${m.ordre} ; ${m.nbMenu} entrées, dernière « ${m.dernier} »`);
  }
  await p.taille(1920); await p.aller(fu("index.html"), 1200);
  await p.clicVrai("#btn-themes"); await dormir(300);
  const pan = await p.ev(`const p=document.getElementById('panneau-themes'),r=p.getBoundingClientRect();return {l:r.left,r:r.right,cw:document.documentElement.clientWidth,n:p.querySelectorAll('.btn-theme').length,exp:document.getElementById('btn-themes').getAttribute('aria-expanded'),focus:document.activeElement.dataset.themeId,titre:p.querySelector('.panneau-titre').textContent,ecart:Math.abs((r.left+r.right)/2-document.documentElement.clientWidth/2)}`);
  await p.capture("panneau-themes");
  await p.touche("Escape", "Escape", 27); await dormir(100);
  const apres = await p.ev(`return {cache:document.getElementById('panneau-themes').hidden,focus:document.activeElement.id,exp:document.getElementById('btn-themes').getAttribute('aria-expanded')}`);
  note(pan.l >= 0 && pan.r <= pan.cw && pan.n === 23 && pan.exp === "true" && apres.cache && apres.focus === "btn-themes" && apres.exp === "false",
    "Panneau thèmes", `left ${pan.l.toFixed(0)} right ${pan.r.toFixed(0)}/${pan.cw}, écart centre ${pan.ecart.toFixed(1)}, ${pan.n} boutons, focus initial ${pan.focus}, « ${pan.titre} », Échap → fermé + focus ${apres.focus}`);
  await p.taille(375); await p.aller(fu("index.html"), 800); await p.clicVrai("#btn-themes"); await dormir(300);
  const pm = await p.ev(`const r=document.getElementById('panneau-themes').getBoundingClientRect();return [r.left,r.right,document.documentElement.clientWidth,getComputedStyle(document.querySelector('.grille-themes')).gridTemplateColumns.split(' ').length]`);
  note(pm[0] >= 0 && pm[1] <= pm[2] && pm[3] === 2, "Panneau thèmes mobile 375", `left ${pm[0].toFixed(0)} right ${pm[1].toFixed(0)}/${pm[2]}, ${pm[3]} colonnes`);
  await p.taille(1920); await p.aller(fu("index.html"), 800);
  const lib = [];
  for (let i = 0; i < 9; i++) { await p.clicVrai("#btn-police"); lib.push(await p.ev(`return document.getElementById('btn-police').textContent+'|'+getComputedStyle(document.body).fontFamily.split(',')[0]`)); }
  note(new Set(lib).size === 9 && lib[8].startsWith("Aa Calligraphie"), "Bouton police (9 polices)", lib.map((x) => x.split("|")[0]).join(", "));
  await p.clicVrai("#btn-themes"); await dormir(300); await p.clicVrai('.btn-theme[data-theme-id="nuit"]'); await dormir(600); await p.aller(fu("index.html"), 500);
  const th = await p.ev(`return document.documentElement.dataset.theme+' / fond '+getComputedStyle(document.documentElement).backgroundColor`);
  note(th.startsWith("nuit"), "Thème change (fondu radial) et persiste après rechargement", th);
  await p.ev(`localStorage.setItem('theme','clair');return 1`);
  await p.aller(fu(PAGE), 500); await p.clicVrai("#btn-accueil"); await dormir(1200);
  const acc = await p.ev(`return location.href+' | anim '+getComputedStyle(document.getElementById('btn-accueil')).animationName`);
  note(acc.startsWith(fu("index.html")) && acc.includes("arcenciel"), "Bouton ⌂ Accueil (pilule arc-en-ciel animée) → racine", acc);
  // Pop-up lecteur : vrai clic souris, 1 seule fenêtre
  const compter = async () => (await (await fetch(`http://127.0.0.1:${b.port}/json/list`)).json()).filter((t) => t.type === "page");
  note(await p.ev(`return document.querySelectorAll('#btn-videos').length`) === 0 && !existsSync(join(RACINE, "_site", "videos.html")),
    "Pas de bouton ▶ Vidéos à la suite ni de videos.html (retirés à la demande)", "0 bouton, videos.html absent");
  await p.clicVrai("#btn-musique"); await dormir(1200); await p.clicVrai("#btn-musique"); await dormir(1200);
  const n = (await compter()).filter((t) => t.url.includes("_site/musique.html")).length;
  note(n === 1, "Bouton ♫ Musique ouvre une seule fenêtre", `${n} fenêtre(s) musique.html après 2 clics`);
  for (const t of (await compter()).filter((t) => t.url.includes("_site/"))) await b.send("Target.closeTarget", { targetId: t.id });
  await p.ev(`const o=window.open;window.open=()=>null;document.getElementById('btn-musique').click();window.open=o;return 1`); await dormir(300);
  const msg = await p.ev(`const m=document.getElementById('message-popup');return m&&!m.hidden?m.textContent:''`);
  note(msg.includes("Autorisez les fenêtres pop-up"), "Message pop-up bloquée", msg || "(aucun)");
  // ✦ Mes sites (Galaxie)
  await p.aller(fu("index.html"), 800);
  await p.clicVrai("#btn-mes-sites"); await dormir(700);
  const gx = await p.ev(`const g=document.getElementById('galaxie');const c=[...g.querySelectorAll('.gx-carte')];
    return {vis:!g.hidden,n:c.length,reg:(window.SITES_PASCAL&&SITES_PASCAL.sites.length)||0,ici:g.querySelectorAll('.gx-carte.ici .gx-ici').length,
      liens:c.map(a=>a.href),info:g.querySelector('.gx-info').textContent,focus:document.activeElement.id}`);
  await p.capture("galaxie-mes-sites");
  const liensOk = gx.liens.every((h) => existsSync(fileURLToPath(h)));
  await p.touche("Escape", "Escape", 27); await dormir(150);
  const gf = await p.ev(`return document.getElementById('galaxie').hidden+' focus '+document.activeElement.id`);
  note(gx.vis && gx.n === gx.reg && gx.n > 0 && gx.ici === 1 && liensOk && gf === "true focus btn-mes-sites",
    "« ✦ Mes sites » : panneau, cartes, liens existants, « Vous êtes ici », Échap", `${gx.n}/${gx.reg} sites, ${gx.ici} « Vous êtes ici », liens ${liensOk ? "tous présents" : "manquants"}, « ${gx.info} », focus ${gx.focus} → Échap : ${gf}`);
  await p.ev(`const r=window.SITES_PASCAL;window.SITES_PASCAL=undefined;window.SITE.ouvrirGalaxie();const t=document.querySelector('#galaxie .gx-info').textContent;window.SITES_PASCAL=r;return 1`);
  const rep = await p.ev(`const t=document.querySelector('#galaxie .gx-info').textContent;document.querySelector('#galaxie .gx-fermer').click();return t`);
  note(rep.includes("Registre des sites introuvable"), "Galaxie : repli registre absent", rep);
  // Curseur
  for (let i = 0; i < 16; i++) await p.souris("mouseMoved", 500 + i * 26, 420 + Math.sin(i / 2) * 40);
  await dormir(30);
  const cur = await p.ev(`const a=document.getElementById('curseur'),c=document.getElementById('curseur-trainee');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;
    return {vis:a.classList.contains('visible'),tr:a.style.transform,pix:n,actif:document.documentElement.classList.contains('curseur-actif'),cursor:getComputedStyle(document.body).cursor}`);
  await p.capture("curseur-mouvement");
  await p.clicVrai("#btn-police"); await dormir(80);
  const surv = await p.ev(`return document.getElementById('curseur').className+' « '+document.querySelector('#curseur .c-libelle').textContent+' »'`);
  const lc = await p.ev(`const e=document.querySelector('.dossiers .case');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  await dormir(100); await p.souris("mouseMoved", lc[0], lc[1]); await dormir(80);
  const lib2 = await p.ev(`return document.querySelector('#curseur .c-libelle').textContent`);
  const lc2 = await p.ev(`const e=document.getElementById('btn-cabinet');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  await dormir(100); await p.souris("mouseMoved", lc2[0], lc2[1]); await dormir(80);
  const lib3 = await p.ev(`return document.querySelector('#curseur .c-libelle').textContent+' / pinceau '+getComputedStyle(document.querySelector('#curseur .c-pinceau')).transform.slice(0,30)+' / libellé '+getComputedStyle(document.querySelector('#curseur .c-libelle')).opacity`);
  note(cur.vis && cur.actif && cur.cursor === "none" && cur.pix > 0 && surv.includes("survol") && lib2 === "Ouvrir" && lib3.startsWith("Lancer") && /matrix\(0\.9/.test(lib3) && +lib3.split("libellé ")[1] > 0.9, "Curseur pinceau de calligraphe (suit, trait d'encre en traînée, pinceau incliné + libellé cachet au survol)",
    `visible, ${cur.tr}, ${cur.pix} px d'encre, cursor:${cur.cursor}, survol bouton → ${surv}, case → « ${lib2} », bouton du rouleau → « ${lib3} »`);
  await p.ev(`localStorage.removeItem('police');return 1`);
  // Curseur système quand pointer: coarse (tactile)
  await p.s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await p.s("Emulation.setEmitTouchEventsForMouse", { enabled: true });
  await p.aller(fu("index.html"), 600);
  const tactile = await p.ev(`return {coarse:matchMedia('(pointer: coarse)').matches,actif:document.documentElement.classList.contains('curseur-actif'),el:!!document.getElementById('curseur'),cursor:getComputedStyle(document.body).cursor}`);
  note(tactile.coarse && !tactile.actif && !tactile.el && tactile.cursor !== "none", "Curseur système en pointer: coarse", JSON.stringify(tactile));
  await p.s("Emulation.setTouchEmulationEnabled", { enabled: false }); await p.s("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  note(p.erreurs.length === 0, "Console sans erreur (socle)", p.erreurs.join(" | ") || "0 erreur");
  await p.fermer();
}

// Bouton « Dérouler le grand rouleau » + fiches de démo (bouton ▶ Lancer vers un vrai fichier, voisins, état)
async function testCabinet(p) {
  await p.aller(fu("index.html"), 800);
  const bz = await p.ev(`const a=document.getElementById('btn-cabinet');if(!a)return null;const s=a.querySelector('span');
    return {txt:a.textContent.trim(),anim:getComputedStyle(a,'::before').animationName+'/'+getComputedStyle(a,'::after').animationName,couleur:getComputedStyle(s||a).color}`);
  await p.clicVrai("#btn-cabinet");
  for (let i = 0; i < 30; i++) { await dormir(300); try { if (await p.ev(`return location.pathname.endsWith('/galerie.html')&&document.readyState==='complete'`)) break; } catch {} }
  const ga = await p.ev(`return {url:location.pathname.split('/').slice(-2).join('/'),n:document.querySelectorAll('main [data-lb]').length}`);
  note(bz && /Dérouler le grand rouleau des captures/.test(bz.txt) && ga.url === "pages/galerie.html" && ga.n === NB, "Bouton « 🖌 Dérouler le grand rouleau des captures » → galerie",
    `« ${bz && bz.txt} » anim ${bz && bz.anim}, texte ${bz && bz.couleur} → ${ga.url}, ${ga.n} captures`);
  const pb = []; let n = 0;
  for (const u of pages().filter((x) => x.startsWith("pages/"))) {
    await p.aller(fu(u), 150);
    const f = await p.ev(`const a=document.querySelector('.bloc.fiche a.btn-lancer');if(!a)return null;
      return {href:a.href,cible:a.target,etat:(document.querySelector('.fiche .etat')||{}).textContent||'',desc:(document.querySelector('.fiche-desc')||{}).textContent||'',
        voisins:[...document.querySelectorAll('nav.voisins a')].map(x=>x.href),cap:!!document.querySelector('#m-capture [data-lb]')}`);
    if (!f) continue;
    n++;
    const ok = f.cible === "_blank" && existsSync(fileURLToPath(f.href)) && f.etat.length > 10 && f.desc.length > 20 && f.cap && f.voisins.length === 2 && f.voisins.every((h) => existsSync(fileURLToPath(h)));
    if (!ok) pb.push(u + " " + JSON.stringify(f));
  }
  note(pb.length === 0 && n === NB, `Fiches : ${n} démos avec ▶ Lancer (copie française réelle, nouvel onglet), capture, état, voisins`, pb.slice(0, 3).join(" ; ") || `${n} fiches complètes, tous les liens pointent sur des fichiers existants`);
}

async function site(b) {
  const liste = pages();
  const p = await page(b);
  let pb = [];
  for (const u of liste) for (const w of [1920, 1280, 375]) {
    await p.taille(w); await p.aller(fu(u), 500);
    const m = await p.ev(MESURE);
    if (!(m.ecSocial <= 2 && m.ecBarre <= 2 && m.debord <= 0 && (w < 600 || m.lignes === 1) && m.dernier === "✦ Mes sites" && m.ordre === "nav.social-menu > nav.menu > header.toolbar")) pb.push(`${u}@${w}: ${JSON.stringify(m)}`);
  }
  note(pb.length === 0, `Menus centrés et ordonnés sur ${liste.length} pages × 3 largeurs`, pb.length ? pb.slice(0, 4).join(" ; ") : `${liste.length * 3} mesures ≤ 2 px, sans débord, social > menu > « ✦ Mes sites » > barre`);

  await p.taille(1920);
  pb = [];
  for (const u of liste) {
    await p.aller(fu(u), 400);
    const r = await p.ev(`const f=document.querySelector('footer.pied-pellicule');const piste=f&&f.querySelector('.pied-piste');
      return {anim:piste?getComputedStyle(piste).animationName+' '+getComputedStyle(piste).animationDuration:'',
      liens:f?f.querySelectorAll('a').length:0, copies:f?f.querySelectorAll('ul[aria-hidden="true"] a[tabindex="-1"]').length:0, titre:f?f.querySelector('h2').textContent:'',
      curseur:document.documentElement.classList.contains('curseur-actif')&&!!document.getElementById('curseur')&&!!document.getElementById('curseur-trainee')&&getComputedStyle(document.body).cursor==='none'}`);
    if (!(/^defile \d+s$/.test(r.anim) && r.copies === NB && r.liens === 2 * NB && r.curseur && r.titre === "Défilé des démos")) pb.push(u + " " + JSON.stringify(r));
  }
  note(pb.length === 0, `Pellicule défilante + curseur sur ${liste.length} pages`, pb.length ? pb.slice(0, 3).join(" ; ") : `« Défilé des démos », animation defile, ${2 * NB} liens (${NB} + ${NB} copies tabindex=-1), curseur actif + canvas + cursor:none`);
  note(p.erreurs.length === 0, "Console sans erreur JS (toutes les pages)", p.erreurs.slice(0, 5).join(" | ") || "0 erreur");

  pb = [];
  for (const u of [liste[0], liste[1], liste[9], liste.at(-1), LECTEUR]) {
    await p.aller(fu(u), 300);
    const r = await p.ev(`const ids=window.SITE.themes.map(t=>t[0]);
      const fonds=new Set();for(const t of ids){document.documentElement.dataset.theme=t;fonds.add(getComputedStyle(document.documentElement).backgroundColor+getComputedStyle(document.body).backgroundColor)}
      const pol=new Set();for(const [n,s] of window.POLICES){document.documentElement.style.setProperty('--police',s);pol.add(getComputedStyle(document.body).fontFamily)}
      document.documentElement.style.removeProperty('--police');document.documentElement.dataset.theme='clair';return [fonds.size,pol.size]`);
    if (r[0] !== 23 || r[1] !== 9) pb.push(u + " " + r);
  }
  note(pb.length === 0, "23 thèmes et 9 polices opérationnels (pages + lecteur)", pb.join(" ; ") || "23 fonds distincts et 9 polices distinctes sur 5 pages dont le lecteur");

  // Visionneuse sur toutes les pages qui ont des visuels
  pb = []; let nbPages = 0;
  for (const u of liste.filter((x) => x.startsWith("pages/"))) {
    await p.aller(fu(u), 300);
    const n = await p.ev(`return document.querySelectorAll('main [data-lb]').length`);
    if (!n) continue;
    nbPages++;
    await p.clicVrai("main [data-lb]"); await dormir(350);
    const c = [await p.ev(`return document.querySelector('.lb-compteur').textContent`)];
    await p.touche("ArrowRight", "ArrowRight", 39); c.push(await p.ev(`return document.querySelector('.lb-compteur').textContent`));
    await p.touche("ArrowLeft", "ArrowLeft", 37); await p.touche("ArrowLeft", "ArrowLeft", 37); c.push(await p.ev(`return document.querySelector('.lb-compteur').textContent`));
    await dormir(500);
    const info = await p.ev(`return document.querySelector('#lightbox figcaption').textContent`);
    if (u === PAGE) await p.capture("visionneuse");
    await p.touche("Escape", "Escape", 27);
    const f = await p.ev(`return document.getElementById('lightbox').hidden+' '+(document.activeElement.dataset.lb?'focus-origine':'focus-ailleurs')`);
    const ok = c[0] === `1 / ${n}` && c[1] === `${Math.min(2, n)} / ${n}` && c[2] === `${n} / ${n}` && f === "true focus-origine" && /\d+ × \d+ px/.test(info);
    if (!ok) pb.push(`${u}: ${c.join(" → ")} ${f} ${info}`);
  }
  note(pb.length === 0, `Visionneuse + flèches + Échap (${nbPages} pages avec visuels)`, pb.slice(0, 3).join(" ; ") || "1 / N → 2 / N → N / N, nom + infos + dimensions, Échap ferme et rend le focus");

  // Dimensions, ordre des ressources (sons du plus long au plus court, puis images par ordre alphabétique)
  await p.aller(fu(PAGE), 800);
  const dm = await p.ev(`const t=[...document.querySelectorAll('.galerie .media')];const c=t.filter(a=>!a.classList.contains('video'));return {n:c.length,dims:c.filter(a=>/^\\d+ × \\d+ px$/.test((a.querySelector('.dims')||{}).textContent||'')).length,
    ex:(c[0].querySelector('.dims')||{}).textContent,noms:c.map(a=>a.querySelector('.infos strong').textContent),videoPremiere:t[0].classList.contains('video')}`);
  // même clé que cle_naturelle() de medias.py : minuscules sans accents, nombres comparés comme des nombres, sinon ordre des caractères
  const cle = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/(\d+)/).map((t, i) => (i % 2 ? +t : t));
  const cmp = (a, b) => { const A = cle(a), B = cle(b); for (let i = 0; i < Math.min(A.length, B.length); i++) if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1; return A.length - B.length; };
  console.assert(cmp("9.png", "10.png") < 0 && cmp("button.png", "button_over.png") < 0 && cmp("39.png", "bedrock.png") < 0, "banc : clé naturelle");
  const tri = dm.noms.every((v, i) => !i || cmp(dm.noms[i - 1], v) <= 0);
  note(dm.n >= 10 && dm.dims === dm.n && tri && dm.videoPremiere, "Vidéo d'abord, puis images avec dimensions, triées par nom (ordre naturel)", `vidéo en tête : ${dm.videoPremiere} ; ${dm.dims}/${dm.n} cartes avec « ${dm.ex} », ordre ${tri ? "alphabétique" : "NON trié : " + dm.noms.slice(0, 6).join(", ")}`);
  const vc = await p.ev(`const a=document.querySelector('.galerie .media.video');const v=a&&a.querySelector('video');return v?{poster:v.getAttribute('poster'),src:v.getAttribute('src'),agrandir:!!a.querySelector('[data-agrandir]'),auto:v.autoplay,w:v.getBoundingClientRect().width}:null`);
  const posterOk = vc && existsSync(fileURLToPath(new URL(vc.poster, fu(PAGE)))) && existsSync(fileURLToPath(new URL(vc.src, fu(PAGE))));
  note(vc && posterOk && vc.agrandir && !vc.auto && vc.w > 100, "Carte vidéo : affiche, fichier réel, bouton ⤢ Agrandir, pas d'autoplay", JSON.stringify(vc));

  await p.aller(fu(MUSIQUE), 1200);
  const du = await p.ev(`return [...document.querySelectorAll('.liste-audio .duree')].map(d=>d.textContent)`);
  const sa = du.map((x) => x.split(":").reduce((a, v) => a * 60 + +v, 0));
  note(du.length === NB_SONS && sa.every((v, i) => !i || sa[i - 1] >= v), `${MUSIQUE} : ${NB_SONS} morceaux du plus long au plus court`, du.join(" > "));

  // Accueil
  await p.aller(fu("index.html"), 800);
  const acc = await p.ev(`return {h2:[...document.querySelectorAll('main h2')].map(h=>h.textContent),cases:document.querySelectorAll('.dossiers .case').length,
    img:document.querySelectorAll('.dossiers .case .case-image img').length,deg:document.querySelectorAll('.dossiers .case .case-degrade').length,copeaux:document.querySelectorAll('.carte-pellicule').length,
    r:[...document.querySelectorAll('.carte-pellicule')].slice(0,3).map(c=>c.style.getPropertyValue('--r'))}`);
  note(acc.h2[0] === "Les dossiers" && acc.h2[1] === "Copeaux de pellicule", "Accueil : « Les dossiers » puis « Copeaux de pellicule »", acc.h2.join(" → "));
  note(acc.cases === NB + 1 && acc.img === NB && acc.deg === 1 && acc.copeaux === 24, `Cases des ${NB} démos (capture en fond) + ♫ Musique + 24 copeaux`, `${acc.cases} cases, ${acc.img} captures, ${acc.deg} case dégradée, ${acc.copeaux} copeaux, inclinaisons ${acc.r}`);
  const pel = await p.ev(`const p=document.querySelector('.pellicule');p.scrollIntoView({block:'center'});const r=p.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,p.scrollLeft]`);
  await p.s("Input.dispatchMouseEvent", { type: "mouseWheel", x: pel[0], y: pel[1], deltaX: 0, deltaY: 400 }); await dormir(500);
  const sl = await p.ev(`return document.querySelector('.pellicule').scrollLeft`);
  note(sl > pel[2], "Pellicule : molette verticale → défilement horizontal", `scrollLeft ${pel[2]} → ${sl}`);

  await testCabinet(p);

  // Captures
  await p.aller(fu("index.html"), 1800); await p.capture("accueil-clair");
  const zone = async (sel, nom) => { const r = await p.ev(`const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});const b=e.getBoundingClientRect();return {x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height}`);
    await dormir(500); const { data } = await p.s("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...r, x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 10), width: r.width + 20, height: r.height + 20, scale: 1 } });
    writeFileSync(join(CAPT, nom + ".png"), Buffer.from(data, "base64")); };
  await zone("header.toolbar", "barre-outils"); await zone(".cta-cabinet", "bouton-cabinet"); await zone(".dossiers .case", "case-dossier"); await zone(".pellicule", "copeaux-pellicule"); await zone("footer.pied-pellicule", "pied-pellicule");
  await p.ev(`localStorage.setItem('theme','sombre');return 1`);
  await p.aller(fu("index.html"), 1800); await p.capture("accueil-sombre");
  await p.aller(fu(PAGE), 2500); await p.capture("page-media-sombre");
  await p.ev(`localStorage.setItem('theme','clair');return 1`);
  await p.aller(fu(PAGE), 2500); await p.capture("page-media-clair");
  const vues = new Set();
  for (const u of liste.filter((x) => x.startsWith("pages/"))) {
    if (vues.size >= 7) break;
    await p.aller(fu(u), 400);
    const d = await p.ev(`return document.getElementById('contenu').dataset.disposition`);
    if (!d || vues.has(d) || !(await p.ev(`return document.querySelectorAll('.galerie .media').length`))) continue; // fiche sans galerie
    vues.add(d); await dormir(1100); await p.capture("disposition-" + d);
  }
  await p.aller(fu(FICHE), 1500); await p.capture("page-fiche");
  await p.aller(fu(CARROUSEL), 2500); await p.capture("page-galerie");
  await p.aller(fu(VARIANTES), 1500); await p.capture("page-variantes");
  await p.aller(fu(MUSIQUE), 1000); await p.capture("page-musique");

  // Lecteur musique : pas d'autoplay, musique continue entre pages, enchaînement, onde, thème suivi
  await p.aller(fu("index.html"), 600);
  const cibles = async () => (await (await fetch(`http://127.0.0.1:${b.port}/json/list`)).json()).filter((t) => t.type === "page");
  await p.clicVrai("#btn-musique"); await dormir(1500);
  const tm = (await cibles()).find((t) => t.url.includes("musique.html"));
  const { sessionId: sm } = await b.send("Target.attachToTarget", { targetId: tm.id, flatten: true });
  const evm = async (x) => (await b.send("Runtime.evaluate", { expression: `(()=>{${x}})()`, returnByValue: true }, sm)).result.value;
  const avant = await evm(`const a=document.getElementById('audio');return {paused:a.paused,vol:a.volume,liste:[...document.querySelectorAll('#liste button')].map(b=>b.textContent)}`);
  note(avant.paused && avant.vol === 1, "Lecteur musique : pas d'autoplay, volume 100 %", `paused=${avant.paused}, volume=${avant.vol}`);
  const lst = avant.liste.map((t) => t.split("— ")[1]).map((z) => +z.split(":")[0] * 60 + +z.split(":")[1]);
  note(lst.length === NB_SONS && lst.every((v, i) => !i || lst[i - 1] >= v), "Playlist complète, du plus long au plus court", avant.liste.join(" | "));
  const c = await evm(`const r=document.getElementById('btn-lecture').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, x: c[0], y: c[1], button: "left", clickCount: 1 }, sm);
  await dormir(1500);
  await p.aller(fu(PAGE), 800); await p.aller(fu(VARIANTES), 1500);
  await p.clicVrai("#btn-musique"); await dormir(800);
  const son = await evm(`const a=document.getElementById('audio');return {paused:a.paused,t:a.currentTime.toFixed(1),dec:a.webkitAudioDecodedByteCount,muted:a.muted,vol:a.volume,titre:document.getElementById('titre-piste').textContent}`);
  const nbM = (await cibles()).filter((t) => t.url.includes("musique.html")).length;
  note(!son.paused && son.dec > 0 && !son.muted && nbM === 1, "Musique continue après 2 navigations (+ 3e clic Musique)", `${son.titre}, t=${son.t}s, décodé ${son.dec} o, muted=${son.muted}, volume=${son.vol}, ${nbM} fenêtre`);
  const ondeL = await evm(`const c=document.querySelector('canvas.onde');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n+' px, '+document.getElementById('audio').getAttribute('data-pics').split(',').length+' pics'`);
  note(parseInt(ondeL) > 500, "Lecteur : onde sonore réelle dessinée", ondeL);
  await evm(`const a=document.getElementById('audio');a.currentTime=a.duration-0.6;return 1`); await dormir(2500);
  const ench = await evm(`return document.getElementById('titre-piste').textContent+' paused='+document.getElementById('audio').paused`);
  note(ench.startsWith("2.") && ench.includes("paused=false"), "Musique : enchaînement automatique", ench);
  const test = await evm(`return JSON.stringify(window.autoTestAleatoire(30000))`);
  note(JSON.parse(test).ok, "Aléatoire pondéré par la durée : auto-test", test);
  await p.clicVrai("#btn-themes"); await dormir(300);
  const ouvert = await p.ev(`return document.getElementById('panneau-themes').hidden?'fermé':'ouvert'`);
  await p.clicVrai('.btn-theme[data-theme-id="braise"]'); await dormir(900);
  const tp = await p.ev(`return document.documentElement.dataset.theme+' / stockage '+localStorage.getItem('theme')+' / caché '+document.hidden`);
  const tl = await evm(`return document.documentElement.dataset.theme`);
  note(tl === "braise", "Lecteur suit le changement de thème", `panneau ${ouvert} ; page : ${tp} ; thème du lecteur : ${tl}`);
  await b.send("Page.captureScreenshot", { format: "png" }, sm).then((r) => writeFileSync(join(CAPT, "lecteur-musique.png"), Buffer.from(r.data, "base64")));
  await evm(`document.getElementById('audio').pause();return 1`);
  await p.ev(`localStorage.setItem('theme','clair');return 1`);
  note(p.erreurs.length === 0, "Console sans erreur JS (fin du parcours)", p.erreurs.slice(0, 5).join(" | ") || "0 erreur");
  await p.fermer();
}

async function modules(b) {
  const p = await page(b);
  await p.taille(1920, 1000);
  await p.aller(fu("index.html"), 1500);
  const M = await p.ev(`return window.MODULES`);
  // 13 Constellation
  if (!M.constellation) note(true, "Module 13 Constellation : écarté (58 dossiers > 40)", "absent : " + await p.ev(`return document.querySelectorAll('.constellation').length+' élément'`));
  else {
  const co = await p.ev(`const c=document.querySelector('.constellation');return {ok:!!c,astres:c?c.querySelectorAll('.astre, [data-astre]').length||(window.CONSTELLATION&&CONSTELLATION.astres):0,
    cases:document.querySelectorAll('.dossiers .case').length,grille:getComputedStyle(document.querySelector('.dossiers')).display,aria:c&&c.getAttribute('aria-hidden')}`);
  await p.ev(`document.querySelector('.constellation').scrollIntoView({block:'center'});return 1`); await dormir(900);
  await p.capture("module-constellation");
  note(!M.constellation || (co.ok && co.astres === co.cases && co.grille !== "none"), "Module 13 Constellation", JSON.stringify(co));
  }
  // 7 Palette Ctrl+K
  await p.ev(`scrollTo(0,0);return 1`);
  await p.touche("k", "KeyK", 75, 2); await dormir(300);
  const pal = await p.ev(`const d=document.querySelector('[role=dialog][aria-modal=true]:not([hidden])');return {ouvert:!!(window.PALETTE&&d),focus:document.activeElement.tagName}`);
  await p.ev(`const i=document.activeElement;i.value='glitch';i.dispatchEvent(new Event('input',{bubbles:true}));return 1`); await dormir(200);
  await p.capture("module-palette");
  const r1 = await p.ev(`return window.PALETTE.chercher('glitch').slice(0,3).map(r=>r.t+' ('+r.k+')')`);
  const r2 = await p.ev(`return window.PALETTE.chercher('glasmorphism').slice(0,3).map(r=>r.t+' ('+r.k+')')`);
  await p.touche("Escape", "Escape", 27); await dormir(150);
  await dormir(400);
  const perf = await p.ev(`const base=window.RECHERCHE;const e=[];for(let i=0;i<30000;i++){const b=base[i%base.length];e.push({t:b.t+' '+i,s:b.s,l:b.l,i:b.i,k:b.k})}
    PALETTE.indexer(e);const q=['a','bo','bou','bout','bouton','effet verre','glasmorphism','navigaton','défilement','zzz'];let max=0;for(const x of q){const t=performance.now();PALETTE.chercher(x);max=Math.max(max,performance.now()-t)}
    PALETTE.indexer(null);return max.toFixed(2)`);
  note(!M.palette || (pal.ouvert && pal.focus === "INPUT" && r1.some((t) => /glitch/i.test(t)) && r2.some((t) => /glassmorphism/i.test(t)) && +perf < 16),
    "Module 7 Palette Ctrl+K (index chargé à la 1re ouverture)", `ouverte, focus ${pal.focus}, « glitch » → ${r1.join(" | ")} ; « glasmorphism » (faute) → ${r2.join(" | ")} ; pire frappe sur 30 000 entrées ${perf} ms`);
  // 3 Rideau
  await p.aller(fu("index.html"), 800);
  await p.clicVrai(".dossiers .case"); await dormir(150);
  const rid = await p.ev(`const e=document.querySelector('.rideau, #rideau');return e?getComputedStyle(e).display+' '+e.className:'absent'`);
  await dormir(1500);
  const arrivee = await p.ev(`return location.pathname.split('/').slice(-2).join('/')`);
  await dormir(900);
  const retire = await p.ev(`const e=document.querySelector('.rideau, #rideau');if(!e)return 'retiré';const r=e.getBoundingClientRect();return getComputedStyle(e).visibility+' '+getComputedStyle(e).opacity+' '+e.className`);
  note(!M.rideau || (rid !== "absent" && arrivee.startsWith("pages/") && /retiré|hidden|^visible 0| 0 /.test(retire)), "Module 3 Rideau de théâtre", `au clic : ${rid} → ${arrivee} → à l'arrivée : ${retire}`);
  // 5 Holo
  await p.aller(fu(PAGE), 1200);
  const hv = await p.ev(`const m=document.querySelector('.galerie .media');m.scrollIntoView({block:'center'});const r=m.getBoundingClientRect();return [r.x+r.width*0.8,r.y+r.height*0.2]`);
  await dormir(200);
  for (let i = 0; i < 6; i++) { await p.souris("mouseMoved", hv[0] - i * 3, hv[1] + i * 3); await dormir(30); }
  await dormir(300);
  const ho = await p.ev(`const m=document.querySelector('.galerie .media');return getComputedStyle(m).transform+' | --mx '+m.style.getPropertyValue('--mx')`);
  note(!M.holo || /matrix3d/.test(ho), "Module 5 Cartes holographiques", ho.slice(0, 140));
  // 4 Ambilight + 9 Loupe
  await p.clicVrai("main [data-lb]"); await dormir(800);
  const amb = await p.ev(`const h=document.querySelector('#lightbox .lb-halo');return h.classList.contains('actif')+' '+h.style.getPropertyValue('--c1')+' opacité '+getComputedStyle(h).opacity`);
  note(!M.ambilight || amb.startsWith("true #"), "Module 4 Ambilight (couleurs dominantes calculées)", amb);
  if (M.loupe) {
    await p.touche("l", "KeyL", 76); await dormir(900);
    const img = await p.ev(`const i=document.querySelector('#lightbox .lb-media img').getBoundingClientRect();return [i.x+i.width/2,i.y+i.height/3]`);
    await p.souris("mouseMoved", img[0], img[1]); await dormir(600);
    const lp = await p.ev(`const l=document.querySelector('.lb-lentille');const src=LOUPE.src()||'';const im=new Image();im.src=src;await im.decode().catch(()=>0);
      return JSON.stringify({active:LOUPE.active(),niveau:LOUPE.niveau(),src:src.split('/').slice(-2).join('/'),fond:getComputedStyle(l).backgroundImage.includes('/captures/'),visible:l.classList.contains('visible'),largeur:im.naturalWidth})`);
    await p.capture("module-loupe");
    note(!M.loupe || (JSON.parse(lp).active && JSON.parse(lp).src.startsWith("captures/") && JSON.parse(lp).fond && JSON.parse(lp).visible && JSON.parse(lp).largeur >= 1024), "Module 9 Loupe (original chargé à l'activation)", lp);
  } else note(true, "Module 9 Loupe : écarté (moins de 20 % d'images ≥ 1024 px)", 'LOUPE ' + await p.ev(`return typeof window.LOUPE+', bouton '+document.querySelectorAll('#lightbox .lb-loupe').length`));
  await p.touche("Escape", "Escape", 27); await dormir(200);
  // 10 Exposition
  await p.clicVrai("#btn-exposition"); await dormir(800);
  const e1 = await p.ev(`return EXPOSITION.ouverte()+' '+EXPOSITION.index()`);
  await p.capture("module-exposition");
  await p.touche("ArrowRight", "ArrowRight", 39); await dormir(700);
  const e2 = await p.ev(`return EXPOSITION.index()`);
  await p.touche("Escape", "Escape", 27); await dormir(400);
  const e3 = await p.ev(`return EXPOSITION.ouverte()+' focus '+document.activeElement.id`);
  note(!M.exposition || (e1.startsWith("true") && +e2 !== +e1.split(" ")[1] && e3 === "false focus btn-exposition"), "Module 10 Exposition", `ouverte index ${e1} → → index ${e2} → Échap : ${e3}`);
  // 8 Carrousel
  await p.aller(fu(CARROUSEL), 1500);
  const ca = await p.ev(`const s=document.querySelector('.carrousel-scene');if(!s)return 'absent';const a=CARROUSEL.angle();CARROUSEL.tourner(45);return s.querySelectorAll('*').length+' éléments, angle '+a+' → '+CARROUSEL.angle()`);
  await p.ev(`document.querySelector('.carrousel-scene').scrollIntoView({block:'center'});return 1`); await dormir(900);
  await p.capture("module-carrousel");
  note(!M.carrousel || (ca !== "absent" && !/angle (\S+) → \1$/.test(ca)), "Module 8 Carrousel cylindrique 3D", ca);
  // 11 Révélations + 15 Mini-carte + 16 Garde-fou
  await p.aller(fu(PAGE), 2500);
  const rv = await p.ev(`return {barre:!!document.getElementById('progression-lecture'),tl:CSS.supports('animation-timeline: view()'),anim:getComputedStyle(document.querySelector('.galerie .media')).animationName}`);
  note(!M.revelations || (rv.barre && (rv.tl ? rv.anim !== "none" : true)), "Module 11 Révélations au défilement", JSON.stringify(rv));
  const mc = await p.ev(`return JSON.stringify({active:window.MINICARTE&&MINICARTE.active(),h:document.documentElement.scrollHeight,vh:innerHeight})`);
  await p.capture("module-minicarte");
  note(!M.minicarte || JSON.parse(mc).active, "Module 15 Mini-carte (page haute, ≥ 1200 px)", mc);
  const gf = await p.ev(`await new Promise(r=>setTimeout(r,2300));const avant={fps:GARDE_FOU.fps(),reduit:GARDE_FOU.reduit()};GARDE_FOU.simuler(20);await new Promise(r=>setTimeout(r,300));
    return JSON.stringify({avant,apres:{reduit:GARDE_FOU.reduit(),classe:document.documentElement.classList.contains('effets-reduits')}})`);
  note(JSON.parse(gf).apres.reduit && JSON.parse(gf).apres.classe, "Module 16 Garde-fou de fluidité (mesure i/s galerie, simulation 20 i/s)", gf);
  await p.aller(fu("index.html"), 3800); // 1 s de chauffe après « load » + fenêtre de 2 s
  const gfa = await p.ev(`return GARDE_FOU.fps().toFixed ? GARDE_FOU.fps().toFixed(1) : GARDE_FOU.fps()`);
  note(+gfa > 0, "Garde-fou : mesure i/s accueil", `${gfa} i/s`);
  // 12 Explosions
  await p.souris("mouseMoved", 900, 300); await p.souris("mousePressed", 900, 300); await p.souris("mouseReleased", 900, 300); await dormir(60);
  const ex = await p.ev(`return window.SITE.curseur().particules()`);
  note(!M.explosions || ex >= 8, "Module 12 Explosions « coup de sceau » au clic", `${ex} sceaux, gouttes et traits d'encre en vol`);
  await p.capture("module-explosion");
  // 6 Onde
  await p.aller(fu(MUSIQUE), 1500);
  const on = await p.ev(`const c=document.querySelector('canvas.onde');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;
    const a=document.getElementById('a-1');a.muted=true;await a.play().catch(()=>0);await new Promise(r=>setTimeout(r,900));const pulse=getComputedStyle(document.documentElement).getPropertyValue('--pulse');
    return JSON.stringify({px:n,pulse,dur:a.duration})`);
  const cr = await p.ev(`const c=document.querySelector('canvas.onde');c.scrollIntoView({block:'center'});const r=c.getBoundingClientRect();return [r.x+r.width*0.5,r.y+r.height/2]`);
  await p.souris("mouseMoved", cr[0], cr[1]); await p.souris("mousePressed", cr[0], cr[1]); await p.souris("mouseReleased", cr[0], cr[1]); await dormir(200);
  const saut = await p.ev(`const a=document.getElementById('a-1');const t=a.currentTime/a.duration;a.pause();return t.toFixed(2)`);
  note(M.onde && JSON.parse(on).px > 500 && Math.abs(+saut - 0.5) < 0.08 && JSON.parse(on).pulse !== "", "Module 6 Onde sonore réelle (dessin, pulsation, clic = saut)", `${on}, clic au milieu → ${saut}`);
  await p.aller(fu("index.html"), 800);
  // 14 Carnet
  const cn = await p.ev(`const b=window.CARNET&&CARNET.badges();return JSON.stringify({btn:!!document.getElementById('btn-carnet'),badges:b})`);
  note(!M.carnet || JSON.parse(cn).btn, "Module 14 Carnet d'explorateur", cn.slice(0, 300));
  await p.clicVrai("#btn-carnet"); await dormir(400); await p.capture("module-carnet"); await p.touche("Escape", "Escape", 27);
  note(p.erreurs.length === 0, "Console sans erreur JS (modules)", p.erreurs.slice(0, 5).join(" | ") || "0 erreur");
  await p.fermer();
}

async function reduit(b) {
  const p = await page(b, null, "reduce");
  await p.taille(1920);
  await p.aller(fu("index.html"), 1200);
  const r = await p.ev(`return {trainee:!!document.getElementById('curseur-trainee'),piste:getComputedStyle(document.querySelector('.pied-piste')).animationName,
    fen:getComputedStyle(document.querySelector('.pied-fenetre')).overflowX,consteAnim:document.querySelector('.constellation')?getComputedStyle(document.querySelector('.constellation')).animationName:'-',
    bus:getComputedStyle(document.querySelector('.trait-pinceau i')).animationName+'/'+getComputedStyle(document.querySelector('.trait-pinceau b')).animationName,
    trait:getComputedStyle(document.querySelector('.trait-pinceau i')).transform+'/'+getComputedStyle(document.querySelector('.trait-pinceau b')).opacity}`);
  await p.clicVrai(".dossiers .case"); await dormir(80);
  const rid = await p.ev(`const e=document.querySelector('.rideau, #rideau');return e?getComputedStyle(e).display+'/'+getComputedStyle(e).visibility:'absent'`);
  await dormir(800);
  await p.aller(fu(CARROUSEL), 800);
  const car = await p.ev(`return !!document.querySelector('.carrousel-scene')`);
  note(!r.trainee && r.piste === "none" && r.fen === "auto" && r.bus === "none/none" && r.trait === "none/1" && /absent|none|hidden/.test(rid) && !car,
    "Mouvement réduit : replis (pas de traînée, de rideau, de défilement auto, de carrousel ; trait de pinceau figé visible)", `${JSON.stringify(r)}, rideau ${rid}, carrousel ${car}`);
  note(p.erreurs.length === 0, "Console sans erreur JS (mouvement réduit)", p.erreurs.slice(0, 5).join(" | ") || "0 erreur");
  await p.fermer();
}

async function contraste(b) {
  const p = await page(b);
  await p.taille(1600, 1000);
  const ids = ["clair", "sombre", "lavande", "nuit", "menthe", "foret", "coucher", "braise", "lagon", "abysses", "journal", "ardoise", "barbe", "neon", "sable", "chocolat", "citron", "terminal", "givre", "aurore", "cerise", "vin", "minuit"];
  const scenes = [
    ["index.html", ""], ["index.html", "document.getElementById('btn-themes').click()"], ["index.html", "SITE.ouvrirGalaxie()"],
    [PAGE, ""], [FICHE, "document.querySelectorAll('.fichiers details').forEach(d=>d.open=true)"], [PAGE, "document.querySelector('main [data-lb]').click()"],
    [PAGE, "PALETTE.ouvrir();const i=document.getElementById('palette-champ');i.value='bouton';i.dispatchEvent(new Event('input',{bubbles:true}))"],
    [PAGE, "document.getElementById('btn-carnet').click()"], [PAGE, "document.getElementById('btn-exposition').click()"],
    [FICHE, ""], [VARIANTES, "document.querySelectorAll('details').forEach(d=>d.open=true)"], [CARROUSEL, ""], [MUSIQUE, ""], [LECTEUR, ""],
    ["pages/55-beautiful-table.html", ""], ["pages/09-japanese-pronunciation.html", "document.querySelectorAll('details').forEach(d=>d.open=true)"],
  ];
  const pb = []; let total = 0; const surImg = new Set();
  for (const [u, action] of scenes) {
    await p.aller(fu(u), 900);
    // état final : on attend 320 ms après chaque changement de thème (fin des transitions de couleur de 150 ms)
    if (action) { await p.ev(`${action};return 1`); await dormir(700); }
    for (const t of ids) {
      const r = await p.ev(`document.documentElement.dataset.theme='${t}';await new Promise(r=>setTimeout(r,320));${CONTRASTE}`);
      total += r.n; r.images.forEach((x) => surImg.add(x));
      if (r.echecs.length) pb.push(`${u}${action ? " [" + action.slice(0, 30) + "]" : ""} / ${t} : ${r.echecs.slice(0, 4).join(" ; ")}`);
    }
    await p.ev(`document.documentElement.dataset.theme='clair';return 1`);
  }
  note(pb.length === 0, `Contraste réel mesuré (${scenes.length} vues × 23 thèmes)`, pb.length ? `${pb.length} vue(s) en échec : ` + pb.slice(0, 6).join(" | ") : `${total} textes mesurés, 0 sous 4,5:1 (3:1 gros texte)`);
  note(surImg.size === 0, "Textes sur image/dégradé : tous avec text-shadow ou voile", [...surImg].slice(0, 6).join(" | ") || "aucun texte nu sur image");
  await p.fermer();
}

async function horsLigne(b) {
  const p = await page(b);
  const pb = [];
  for (const u of pages().concat([LECTEUR])) {
    const t0 = Date.now(); await p.aller(fu(u), 300); const dt = Date.now() - t0;
    const r = await p.ev(`return {ordre:[...document.body.children].slice(0,3).map(e=>e.tagName.toLowerCase()+'.'+e.className.split(' ').join('.')).join(' > '),
      lecteur:document.documentElement.hasAttribute('data-lecteur'),pied:!!document.querySelector('footer.pied-pellicule'),mes:(document.querySelector('nav.menu li:last-child')||{}).textContent}`);
    const ok = r.lecteur || (r.ordre === "nav.social-menu > nav.menu.menu-local > header.toolbar" && r.pied && r.mes === "✦ Mes sites");
    if (!ok || dt > 8000) pb.push(`${u} ${JSON.stringify(r)} ${dt}ms`);
  }
  await p.aller(fu("index.html"), 300);
  const m = await p.ev(MESURE);
  await p.capture("hors-ligne-accueil");
  note(pb.length === 0 && m.ecBarre <= 2, "Hors-ligne : toutes les pages rendues, social > menu local « ✦ Mes sites » > barre", pb.slice(0, 3).join(" ; ") || `ordre ${m.ordre}, écart barre ${m.ecBarre.toFixed(2)} px`);
  note(p.erreurs.length === 0, "Hors-ligne : console sans erreur JS", p.erreurs.slice(0, 5).join(" | ") || "0 erreur (hors échecs réseau)");
}

const PORT = { site: 9345, modules: 9346, reduit: 9347, contraste: 9348 }[MODE] || 9343; // modes lançables en parallèle
const b = await lancer(false, PORT);
try {
  if (MODE === "socle" || MODE === "tout") await socle(b);
  if (MODE === "site" || MODE === "tout") await site(b);
  if (MODE === "modules" || MODE === "tout") await modules(b);
  if (MODE === "reduit" || MODE === "tout") await reduit(b);
  if (MODE === "contraste" || MODE === "tout") await contraste(b);
} finally { await b.fermer(); }
if (MODE === "horsligne" || MODE === "tout") { const h = await lancer(true, 9344); try { await horsLigne(h); } finally { await h.fermer(); } }
writeFileSync(join(CAPT, `resultats-${MODE}.json`), JSON.stringify(res, null, 1));
console.log(`\n${res.filter((r) => r.ok).length}/${res.length} tests OK`);
process.exit(res.every((r) => r.ok) ? 0 : 1);
