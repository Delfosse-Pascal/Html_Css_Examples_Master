// Capture headless (Chrome + CDP, Node 22+, sans Puppeteer) de la page d'entrée (version française) de chaque démo du tiroir.
// Usage : node _site/capturer.mjs [--geste] [dossier…]   (sans dossier : toutes les expériences sans capture ; --geste : tracé souris + touches)
// Écrit _site/captures/<slug>.jpg (1280 × 800) et _site/captures/rapport.json : erreurs file://, requêtes Internet, WebGL.
// Ne modifie aucun fichier de l'utilisateur. Lancé par medias.py quand une capture manque.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, existsSync, statSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

const RACINE = resolve(import.meta.dirname, "..");
const SORTIE = join(RACINE, "_site", "captures");
mkdirSync(SORTIE, { recursive: true });
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const IGNORER = new Set(["_site", "pages", "node_modules", ".git", "src"]);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
export const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
console.assert(slug("A_Soft_Mur_Mur") === "a-soft-mur-mur" && slug("piano-roll") === "piano-roll", "capturer : slug en échec");

function entree(dossier) {
  const fs = readdirSync(join(RACINE, dossier));
  for (const f of ["index.html", "index.htm"]) if (fs.includes(f)) return f;
  return fs.filter((f) => /\.html?$/i.test(f)).sort()[0] || null;
}

const GESTE = process.argv.includes("--geste");
const demandes = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dossiers = readdirSync(RACINE).filter((d) => !IGNORER.has(d) && !d.startsWith(".") && statSync(join(RACINE, d)).isDirectory() && entree(d))
  .filter((d) => demandes.length ? demandes.includes(d) : !existsSync(join(SORTIE, slug(d) + ".jpg")));
const RAPPORT = join(SORTIE, "rapport.json");
const rapport = existsSync(RAPPORT) ? JSON.parse(readFileSync(RAPPORT, "utf8")) : {};
if (!dossiers.length) { console.log("Captures : rien à faire."); process.exit(0); }

const prof = mkdtempSync(join(tmpdir(), "capt-"));
const PORT = 9361;
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, "--no-first-run",
  "--no-default-browser-check", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars",
  "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--window-size=1280,800", "about:blank"], { stdio: "ignore" });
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

async function capturer(dossier) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const s = (m, p) => send(m, p, sessionId);
  const info = { entree: entree(dossier), erreursFichier: 0, internet: new Set(), exceptions: 0, charge: false };
  let finCharge;
  const charge = new Promise((r) => { finCharge = r; setTimeout(r, 20000); });
  ecout.push((d) => {
    if (d.sessionId !== sessionId) return;
    if (d.method === "Page.loadEventFired") { info.charge = true; finCharge(); }
    if (d.method === "Network.requestWillBeSent" && /^https?:/.test(d.params.request.url)) info.internet.add(new URL(d.params.request.url).host);
    if (d.method === "Network.loadingFailed" && /file|CORS|net::ERR_FILE|ERR_ACCESS/i.test(d.params.errorText + " " + (d.params.blockedReason || "") + " " + (d.params.corsErrorStatus?.corsError || ""))) info.erreursFichier++;
    if (d.method === "Runtime.exceptionThrown") info.exceptions++;
  });
  await s("Page.enable"); await s("Network.enable"); await s("Runtime.enable");
  await s("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  // la version française (copie traduite dans _site/fr/) est celle que le site ouvre : c'est elle qu'on mesure et qu'on capture
  const fr = join(RACINE, "_site", "fr", dossier, info.entree);
  info.version = existsSync(fr) ? "fr" : "origine";
  await s("Page.navigate", { url: pathToFileURL(existsSync(fr) ? fr : join(RACINE, dossier, info.entree)).href });
  await charge;
  await dormir(GESTE ? 9000 : 5000); // laisser l'animation démarrer (chargements lents : plus long)
  if (GESTE) { // peintures et fluides attendent un geste : tracé en spirale bouton enfoncé, puis quelques touches
    const sx = (k) => 640 + Math.cos(k / 6) * (60 + k * 4), sy = (k) => 400 + Math.sin(k / 6) * (40 + k * 2.6);
    await s("Input.dispatchMouseEvent", { type: "mousePressed", x: sx(0), y: sy(0), button: "left", buttons: 1, clickCount: 1 });
    for (let k = 1; k < 90; k++) { await s("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx(k), y: sy(k), button: "left", buttons: 1 }); await dormir(16); }
    await s("Input.dispatchMouseEvent", { type: "mouseReleased", x: sx(89), y: sy(89), button: "left", buttons: 0, clickCount: 1 });
    for (const k of "asdfjkl") { for (const type of ["keyDown", "keyUp"]) await s("Input.dispatchKeyEvent", { type, key: k, text: type === "keyDown" ? k : undefined, code: "Key" + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) }); await dormir(120); }
    await dormir(600);
  }
  try {
    const { data } = await s("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    writeFileSync(join(SORTIE, slug(dossier) + ".jpg"), Buffer.from(data, "base64"));
  } catch (e) { info.erreurCapture = String(e.message || e); }
  await send("Target.closeTarget", { targetId });
  rapport[dossier] = { ...info, internet: [...info.internet].sort(), date: new Date().toISOString().slice(0, 10) };
  console.log(`  ${dossier} → ${slug(dossier)}.jpg (charge=${info.charge}, erreurs fichier=${info.erreursFichier}, internet=${rapport[dossier].internet.length}, exceptions=${info.exceptions})`);
}

console.log(`Captures : ${dossiers.length} démo(s)…`);
const file = [...dossiers];
await Promise.all([0, 1, 2, 3].map(async () => { while (file.length) { const d = file.shift(); try { await capturer(d); } catch (e) { console.log(`  ${d} : échec ${e.message}`); } } }));
writeFileSync(RAPPORT, JSON.stringify(rapport, null, 1));
try { ws.close(); } catch {}
proc.kill();
await dormir(1000);
try { rmSync(prof, { recursive: true, force: true }); } catch {}
console.log("Captures terminées.");
