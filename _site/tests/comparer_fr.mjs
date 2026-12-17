// Preuve de la traduction : ouvre chaque page d'origine et sa copie française (Chrome headless + CDP, sans Puppeteer),
// compare les exceptions JS et les fichiers bloqués, compte le texte VISIBLE resté en chinois (et en anglais courant),
// et mesure le contraste réel des textes (WCAG AA : 4,5:1, 3:1 en gros texte ; texte sur image sans ombre signalé à part).
// Usage : node _site/tests/comparer_fr.mjs [projet…] [--captures]   → _site/tests/comparaison_fr.json + résumé
//   --captures : capture PNG de chaque page française dans _site/tests/captures/fr/
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { contraste } from "./contraste.mjs";

const RACINE = resolve(import.meta.dirname, "..", "..");
const BILAN = JSON.parse(readFileSync(join(RACINE, "_site", "fr", "bilan.json"), "utf8"));
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = 9371;
const prof = mkdtempSync(join(tmpdir(), "cmpfr-"));
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, "--no-first-run", "--mute-audio",
  "--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1280,800", "about:blank"], { stdio: "ignore" });
let v;
for (let i = 0; i < 100 && !v; i++) { await dormir(300); try { v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch {} }
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const att = new Map(); const ecout = [];
ws.addEventListener("message", (m) => {
  const d = JSON.parse(m.data);
  if (d.id && att.has(d.id)) { const { r, j } = att.get(d.id); att.delete(d.id); d.error ? j(new Error(JSON.stringify(d.error))) : r(d.result); }
  else ecout.forEach((f) => f(d));
});
const send = (method, params = {}, sessionId) => new Promise((r, j) => { const i = ++id; att.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

// texte visible : innerText du document + attributs affichés (placeholder, value des boutons, title) + titre d'onglet
const MESURE = `(() => {
  const t = [document.title, document.body ? document.body.innerText : ""];
  document.querySelectorAll("[placeholder],input[type=button],input[type=submit],button[value]").forEach(e => t.push(e.placeholder || e.value || ""));
  document.querySelectorAll("canvas").forEach(() => {});
  const s = t.join("\\n");
  const han = s.match(/[\\u3400-\\u9fff]/g) || [];
  const anglais = (s.match(/\\b(the|and|with|your|you|click|here|this|that|from|about|more|read|login|sign|submit|search|home|contact|welcome|hello|password|username|email|services?|team|news|button)\\b/gi) || []);
  return { han: han.length, extraitHan: (s.match(/[^\\n]*[\\u3400-\\u9fff][^\\n]*/g) || []).slice(0, 4).map(l => l.slice(0, 80)), anglais: [...new Set(anglais.map(w => w.toLowerCase()))].slice(0, 12), longueur: s.length };
})()`;

const CAPTURES = process.argv.includes("--captures"), FILTRE = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const DOSSIER_CAPT = join(RACINE, "_site", "tests", "captures", "fr");
if (CAPTURES) mkdirSync(DOSSIER_CAPT, { recursive: true });

async function ouvrir(fichier, capture) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const info = { exceptions: [], bloques: 0 };
  let fin; const charge = new Promise((r) => { fin = r; setTimeout(r, 15000); });
  ecout.push((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === "Page.loadEventFired") fin();
    if (d.method === "Runtime.exceptionThrown") info.exceptions.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || "").split("\n")[0].slice(0, 120));
    if (d.method === "Network.loadingFailed" && /^file:/.test(d.params?.request?.url || "") || (d.method === "Network.loadingFailed" && /ERR_FILE|ERR_ACCESS/.test(d.params.errorText))) info.bloques++;
  });
  await s("Page.enable"); await s("Network.enable"); await s("Runtime.enable");
  await s("Page.navigate", { url: pathToFileURL(fichier).href });
  await charge; await dormir(2500);
  try { const r = await s("Runtime.evaluate", { expression: MESURE, returnByValue: true }); Object.assign(info, r.result.value); } catch (e) { info.erreur = String(e.message); }
  try { const r = await s("Runtime.evaluate", { expression: `(()=>{${contraste(true)}})()`, returnByValue: true }); info.contraste = r.result.value; } catch (e) { info.contraste = { n: 0, echecs: ["mesure impossible : " + e.message], images: [] }; }
  if (capture) { const { data } = await s("Page.captureScreenshot", { format: "png" }); writeFileSync(join(DOSSIER_CAPT, capture), Buffer.from(data, "base64")); }
  await send("Target.closeTarget", { targetId });
  return info;
}

const resultats = {};
const taches = [];
for (const [d, b] of Object.entries(BILAN)) for (const rel of b.copies) if (/\.html?$/i.test(rel) && (!FILTRE.length || FILTRE.some((x) => d.startsWith(x)))) taches.push([d, rel]);
console.log(`Comparaison origine / français : ${taches.length} pages…`);
const file = [...taches];
await Promise.all([0, 1, 2, 3].map(async () => {
  while (file.length) {
    const [d, rel] = file.shift();
    try {
      const o = await ouvrir(join(RACINE, d, rel));
      const f = await ouvrir(join(RACINE, "_site", "fr", d, rel), CAPTURES && `${d}--${rel.replace(/[\\/]/g, "-")}.png`);
      resultats[`${d}/${rel}`] = { origine: o, fr: f };
    } catch (e) { resultats[`${d}/${rel}`] = { erreur: String(e.message || e) }; }
  }
}));
ws.close(); proc.kill(); await dormir(800);
try { rmSync(prof, { recursive: true, force: true }); } catch {}
if (!FILTRE.length) writeFileSync(join(RACINE, "_site", "tests", "comparaison_fr.json"), JSON.stringify(resultats, null, 1)); // rapport complet seulement

let pb = 0;
for (const [k, r] of Object.entries(resultats).sort()) {
  if (r.erreur) { console.log(`✗ ${k} : ${r.erreur}`); pb++; continue; }
  const nouv = r.fr.exceptions.filter((x) => !r.origine.exceptions.includes(x));
  const ok = r.fr.han === 0 && nouv.length === 0 && r.fr.bloques <= r.origine.bloques && !r.fr.contraste.echecs.length;
  if (!ok) pb++;
  console.log(`${ok ? "✓" : "✗"} ${k.padEnd(58)} chinois visible ${String(r.origine.han).padStart(4)} → ${String(r.fr.han).padStart(3)}` +
    `  exceptions ${r.origine.exceptions.length} → ${r.fr.exceptions.length}  bloqués ${r.origine.bloques} → ${r.fr.bloques}` +
    (r.fr.anglais.length ? `  anglais ? ${r.fr.anglais.join(",")}` : "") + (nouv.length ? `  NOUVELLES : ${nouv.join(" | ")}` : "") +
    (r.fr.han ? `  reste : ${r.fr.extraitHan.join(" / ")}` : "") +
    (r.fr.contraste.echecs.length ? `\n    CONTRASTE (${r.fr.contraste.echecs.length}/${r.fr.contraste.n}) : ${r.fr.contraste.echecs.slice(0, FILTRE.length ? 99 : 6).join(" ; ")}` : "") +
    (r.fr.contraste.images.length ? `\n    sur image sans ombre : ${r.fr.contraste.images.slice(0, 4).join(" ; ")}` : ""));
}
console.log(`→ ${Object.keys(resultats).length} pages comparées, ${pb} à revoir`);
process.exit(0);
