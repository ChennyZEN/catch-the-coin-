/* Catch the Coin - PWA: installazione e service worker
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- PWA: pulsante "Install app" e service worker ----
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
  el.installBtn.classList.remove("hidden");
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  el.installBtn.classList.add("hidden");
});
el.installBtn.addEventListener("click", async () => {
  unlockAudio();
  SFX.click();
  if (installPrompt) {
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch (e) {}
    installPrompt = null;
    el.installBtn.classList.add("hidden");
  }
  el.installBtn.blur();
});

let swUpdateReady = false; // [audit] nuova versione pronta (vedi reloadIfUpdated)
const IS_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
if ("serviceWorker" in navigator) {
  if (urlFlag("nopwa")) {
    const scope = new URL("./", location.href).href;
    navigator.serviceWorker.getRegistrations().then((list) => {
      for (const r of list) {
        const worker = r.active || r.waiting || r.installing;
        if (r.scope === scope && worker?.scriptURL === scope + "sw.js") r.unregister();
      }
    });
    if (window.caches) caches.keys().then((list) => {
      for (const key of list) if (/^catch-the-coin-\d+\.\d+\.\d+$/.test(key)) caches.delete(key);
    });
  } else if (
    location.protocol.startsWith("http") &&
    window.self === window.top &&
    (!IS_LOCAL || urlFlag("pwa"))
  ) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
    // [audit] se una nuova versione prende il controllo mentre il gioco è aperto,
    // la pagina si ricarica appena si è nel menu principale (mai durante una partita),
    // così HTML e JS sono sempre della stessa versione
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController) return; // prima installazione: niente da allineare
      swUpdateReady = true;
      reloadIfUpdated();
    });
  }
}
function reloadIfUpdated() {
  if (swUpdateReady && state === "menu") {
    swUpdateReady = false;
    location.reload();
  }
}

let shownState = null;
function syncScreens() {
  if (shownState === state) return;
  shownState = state;
  const map = {
    menu: el.menu,
    skins: el.skins,
    howto: el.howto,
    stats: el.stats,
    settings: el.settings,
    progress: el.progress,
    welcome: el.welcome, // [v1.7.2]
    codex: el.codex,
    access: el.access,
    data: el.data,
    social: el.social, // [v1.9.3]
    practice: el.practice, // [v1.9.1]
    expchoice: el.expChoice, // [v2.0.0]
    expsetup: el.expSetup, // [v2.1.0]
    bosstut: el.bossTut, // [v2.0.0]
    paused: el.pause,
    gameover: el.gameover
  };
  for (const key in map) map[key].classList.toggle("hidden", state !== key);
  el.pauseBtn.classList.toggle("hidden", state !== "playing");
  el.dashBtn?.classList.toggle("hidden", state !== "playing" || !dashOn() || !IS_TOUCH); // [v1.9.2]
  // [v1.8.0] pulsante schermo intero nel menu, in pausa e a fine partita
  $("btn-fullscreen").classList.toggle(
    "hidden",
    !FS_OK ||
      !["menu", "paused", "gameover", "settings", "access", "social", "practice", "expsetup"].includes(state)
  );
  if (state === "menu") refreshModeUI();
  if (state === "menu") reloadIfUpdated(); // [audit]
  if (state === "skins") renderSkins();
  if (state === "stats") renderStats();
  if (state === "progress") progressHook("render"); // [v1.7.1]
  if (state === "welcome" || state === "codex") extHook("welcome", "render", state); // [v1.7.2]
  if (state === "access" || state === "data") extHook("options", "render", state);
  if (state === "gameover") fillGameOver();
  if (state === "practice" || state === "paused") renderPractice(); // [v1.9.1]
  if (state === "expchoice") renderExpChoice(); // [v2.0.0]
  if (state === "expsetup") renderExpSetup(); // [v2.1.0]
  if (state === "paused") $("pause-note").textContent = mode === "expedition" ? t(loadRunSave() ? "exp_pause_saved" : "exp_pause_lost") : "";
  if (state === "bosstut") renderBossTutorial(); // [v2.0.0]
  if (state !== "data") disarmReset(); // [v1.7.2] RESET DATA ora è in Salvataggi
}
