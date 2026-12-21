/* Catch the Coin - campo di gioco, schermo, parametri di prova e palette
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

/*
  Catch the Coin by ChennyZEN
  Grafica: Kenney.nl (CC0) - pacchetto Platformer Art Pixel
  Musica menu: "Crystal Cave (song18)" - The Cynic Project / pixelsphere.org (CC0)
  Musica di gioco: "Enchanted Tiki 86" - cynicmusic.com (CC0)
  Musica di gioco 2: "Neon Overdrive" - ChennyZEN, creata con Google Lyria 4 (IA) [v1.9.1]
  Musica del boss: "The Hollow Protocol" / "The Hollow Protocol (Corrupted)" - ChennyZEN, create con Google Lyria 4 (IA) [v2.0.0]
*/

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false; // pixel art nitida

// ---- [v1.8.0] CAMPO DI GIOCO E SCHERMO ----
// Il campo resta 480x640 logici per tutti (equità e Daily uguali su ogni dispositivo).
// Il canvas copre tutto lo schermo: il campo è ingrandito al massimo e centrato,
// fuori dal campo continua lo scenario dello stage, più scuro.
const FIELD_W = 480;
const FIELD_H = 640;
const STEP = 1 / 240; // passo fisso della logica: stessa partita a 30, 60 o 144 Hz
const view = { s: 1, ox: 0, oy: 0, dpr: 1, w: FIELD_W, h: FIELD_H };
function resizeCanvas() {
  const w = window.innerWidth || FIELD_W;
  const h = window.innerHeight || FIELD_H;
  const dpr = Math.min(window.devicePixelRatio || 1, 2); // massimo 2: nitido ma leggero
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  view.dpr = dpr;
  view.w = w;
  view.h = h;
  // aree sicure dei telefoni con notch (variabili --sat/--sar/--sab/--sal di style.css)
  const cs = typeof getComputedStyle === "function" ? getComputedStyle(document.documentElement) : null;
  const inset = (k) => (cs && parseFloat(cs.getPropertyValue(k))) || 0;
  const it = inset("--sat"), ir = inset("--sar"), ib = inset("--sab"), il = inset("--sal");
  view.s = Math.min((w - il - ir) / FIELD_W, (h - it - ib) / FIELD_H);
  view.ox = il + (w - il - ir - FIELD_W * view.s) / 2;
  view.oy = it + (h - it - ib - FIELD_H * view.s) / 2;
  ctx.imageSmoothingEnabled = false; // cambiare le dimensioni del canvas azzera il contesto
  // i menu HTML hanno esattamente la stessa larghezza del campo (variabile CSS --fw)
  document.documentElement.style.setProperty("--fw", FIELD_W * view.s + "px");
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

// Parametri di prova nell'indirizzo:
// ?debug  mostra hitbox e dati          ?test  stage corti, frenesia e vento rapidi
// ?pattern=stairs  forza lo schema delle ondate (wall, stairs, arrow, snake, pincer, checker)
// ?unlockall  sblocca le skin             ?pwa / ?nopwa  service worker
// [v2.1.0] nome esatto del parametro: ?ref=latest o ?contest=1 non accendono più la modalità di prova.
// Acceso con ?test, ?test=1 o ?test=true; spento con ?test=0 o qualunque altro valore.
function urlParam(name) {
  for (const part of String(location.search || "").replace(/^\?/, "").split("&")) {
    const i = part.indexOf("=");
    if ((i < 0 ? part : part.slice(0, i)) === name) return i < 0 ? "" : part.slice(i + 1);
  }
  return undefined;
}
function urlFlag(name) {
  return ["", "1", "true"].includes(urlParam(name));
}
const DEBUG = urlFlag("debug");
const TEST = urlFlag("test");
const UNLOCK_ALL = urlFlag("unlockall");
const FORCE_PATTERN = ["wall", "stairs", "arrow", "snake", "pincer", "checker"].find((p) => p === urlParam("pattern"));
// [v2.1.0] sessione di prova: cambia regole o sblocchi, quindi legge i dati veri ma scrive altrove
// (chiavi con il prefisso "ctcTest:"): record, obiettivi e Giornaliera del giocatore non cambiano.
const SANDBOX = TEST || UNLOCK_ALL || !!FORCE_PATTERN;
const REDUCED = !!(
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
);

const $ = (id) => document.getElementById(id);

// [v1.8.3] parametri del feedback (solo grafica e suoni: non toccano la curva Fair Play)
const HUD = {
  groupWindow: 0.3, // s: raccolte entro questo intervallo si sommano in un solo "+N"
  expireSec: 2 // s: ultimi secondi di un bonus a tempo, l'icona lampeggia e suona un avviso
};

// [v1.9.0] Restyling Neon: un solo carattere (Exo 2, OFL, in Assets/) e una sola palette
// per menu, HUD e scritte sul campo. Solo grafica: non tocca simulazione, hitbox o ritmo.
const UI_FONT = '"Exo 2", "Trebuchet MS", "Segoe UI", sans-serif';
function uiFont(px) {
  return "700 " + px + "px " + UI_FONT;
}
const NEON = {
  cyan: "#4cc9f0",
  pink: "#f72585",
  gold: "#ffd60a",
  ink: "#10002b" // contorno scuro delle scritte
};
// il bagliore resta sugli accenti (punteggio, striscioni, conto alla rovescia, bordo del campo)
// e si spegne con qualità bassa e con "Alto contrasto"
function neonOn() {
  return !lowFx && !settings.contrast;
}
// blur in unità del campo: shadowBlur ignora la scala del canvas, quindi si moltiplica per la vista
function neonGlow(color, blur) {
  if (!neonOn()) return;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * view.s * view.dpr;
}
function neonGlowOff() {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}
// il carattere arriva dal file locale (anche offline); finché non è pronto si usa quello di sistema
if (document.fonts && document.fonts.load) {
  document.fonts.load(uiFont(20)).catch(() => {});
}
