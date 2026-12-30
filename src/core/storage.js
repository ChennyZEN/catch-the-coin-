/* Catch the Coin - impostazioni, statistiche e salvataggi
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- ACCESSO A localStorage ----
// [v2.1.0] un solo punto di lettura e scrittura. Nelle sessioni di prova (SANDBOX, vedi canvas.js) si
// scrive su chiavi separate; impostazioni e statistiche vere si leggono una volta come partenza.
const SANDBOX_PREFIX = "ctcTest:";
const SANDBOX_SEED = ["ctcSettings", "ctcStats", "highScore"];
const saves = {
  key: (k) => (SANDBOX ? SANDBOX_PREFIX + k : k),
  get(k) {
    const v = localStorage.getItem(saves.key(k));
    return v === null && SANDBOX && SANDBOX_SEED.includes(k) ? localStorage.getItem(k) : v;
  },
  set: (k, v) => localStorage.setItem(saves.key(k), v),
  remove: (k) => localStorage.removeItem(saves.key(k))
};

// ---- IMPOSTAZIONI E STATISTICHE (salvate nel browser) ----
function detectLang() {
  // [v2.0.1] cinque lingue: la prima del browser che il gioco conosce, altrimenti inglese
  const code = String(navigator.language || "en").toLowerCase().slice(0, 2);
  return LANGS.includes(code) ? code : "en";
}
// [v1.7.2] dispositivo touch: la vibrazione parte accesa solo qui
const IS_TOUCH =
  !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
  (navigator.maxTouchPoints || 0) > 0;
const settings = {
  music: CONFIG.musicVolume,
  sfx: 1,
  sound: true,
  mode: "classic",
  lang: detectLang(),
  skin: "default",
  biomeFx: true,
  // [v1.7.2] grafica e accessibilità (schermata in options.js)
  quality: "auto", // auto | high | low
  shake: "on", // on | low | off
  colorblind: false,
  contrast: false,
  sensitivity: 1, // da 0.5 a 1.5, solo mouse e touch
  vibrate: IS_TOUCH,
  welcomeDone: false, // benvenuto già visto (welcome.js)
  autoFullscreen: IS_TOUCH, // [v1.8.0] schermo intero al primo START (solo touch)
  aids: true, // [v1.8.0] aiuti visivi: segnale a terra dei pipistrelli in arrivo
  dash: true, // [v1.9.2] Dash; [v1.9.4] ufficiale: acceso di default
  dashOfficial: true, // [v1.9.4] il valore di "dash" è stato scelto con il Dash ufficiale
  bossFx: true, // [v2.0.0] effetti del boss pieni (fulmini, corruzione); false = ridotti
  expLevel: 0 // [v2.1.0] livello della Spedizione: -1 Esploratore, 0 Normale, 1-5 Ascensione
};
let settingsRevision = null;
try {
  settingsRevision = saves.get("ctcSettings");
  const saved = JSON.parse(settingsRevision);
  if (saved) {
    if (typeof saved.music === "number") settings.music = Math.min(1, Math.max(0, saved.music));
    if (typeof saved.sfx === "number") settings.sfx = Math.min(1, Math.max(0, saved.sfx));
    if (typeof saved.sound === "boolean") settings.sound = saved.sound;
    if (typeof saved.biomeFx === "boolean") settings.biomeFx = saved.biomeFx;
    if (MODES.includes(saved.mode)) settings.mode = saved.mode;
    if (LANGS.includes(saved.lang)) settings.lang = saved.lang; // [v2.0.1] anche es, de, fr
    if (SKINS.some((s) => s.id === saved.skin)) settings.skin = saved.skin;
    // [v1.7.2]
    if (["auto", "high", "low"].includes(saved.quality)) settings.quality = saved.quality;
    if (["on", "low", "off"].includes(saved.shake)) settings.shake = saved.shake;
    if (typeof saved.colorblind === "boolean") settings.colorblind = saved.colorblind;
    if (typeof saved.contrast === "boolean") settings.contrast = saved.contrast;
    if (typeof saved.sensitivity === "number" && Number.isFinite(saved.sensitivity))
      settings.sensitivity = Math.min(1.5, Math.max(0.5, Math.round(saved.sensitivity * 10) / 10));
    if (typeof saved.vibrate === "boolean") settings.vibrate = saved.vibrate;
    if (typeof saved.welcomeDone === "boolean") settings.welcomeDone = saved.welcomeDone;
    // [v1.8.0]
    if (typeof saved.autoFullscreen === "boolean") settings.autoFullscreen = saved.autoFullscreen;
    if (typeof saved.aids === "boolean") settings.aids = saved.aids;
    // [v1.9.2] Dash. [v1.9.4] Con il Dash sperimentale (fino alla v1.9.3) era spento di default:
    // quei salvataggi (senza dashOfficial) passano una volta sola al nuovo valore predefinito, acceso.
    // Da qui in poi la scelta del giocatore viene rispettata.
    if (typeof saved.dash === "boolean" && saved.dashOfficial === true) settings.dash = saved.dash;
    if (typeof saved.bossFx === "boolean") settings.bossFx = saved.bossFx; // [v2.0.0]
    if (Number.isInteger(saved.expLevel) && saved.expLevel >= -1 && saved.expLevel <= 5)
      settings.expLevel = saved.expLevel; // [v2.1.0] se è ancora bloccato vale l'ultimo sbloccato
  }
} catch (e) {}
soundOn = settings.sound;
selectedMode = settings.mode;
mode = selectedMode;
let lang = settings.lang;
function saveSettings() {
  try {
    if (reloadingSave || saves.get("ctcSettings") !== settingsRevision) {
      showSaveWarning("conflict");
      return;
    }
    const next = JSON.stringify(settings);
    saves.set("ctcSettings", next);
    settingsRevision = next;
  } catch (e) {
    showSaveWarning("storage");
  }
}
function t(key) {
  return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
}

function defaultStats() {
  return {
    schema: SCHEMA,
    games: 0,
    playTime: 0,
    coins: 0,
    gold: 0,
    powerups: 0,
    bestStreak: 0,
    bestStage: 0,
    grazes: 0,
    fevers: 0,
    bestRunGrazes: 0,
    best: { classic: 0, time: 0, zen: 0, expedition: 0 }, // [v2.0.0] + Spedizione
    daily: {},
    ach: {},
    skinSeen: {},
    // [v1.7.1] livello, missioni giornaliere e storico (vedi progress.js)
    xp: 0,
    history: [],
    missions: null,
    missionsDone: 0,
    missionStreak: 0,
    bestMissionStreak: 0,
    missionLastDay: "",
    codex: {}, // [v1.7.2] schede del Codex scoperte (vedi welcome.js)
    // [v2.0.0] Spedizione: statistiche separate (il record è in best.expedition)
    exped: defaultExped(),
    expx: defaultExpx() // [v2.1.0] Esploratore e Ascensione
  };
}
// [v2.1.0] livelli della Spedizione, separati da "exped": tornando alla 2.0.1 questi campi restano
// nel salvataggio (la 2.0.1 conserva i campi che non conosce)
function defaultExpx() {
  return {
    xRuns: 0, // corse da Esploratore finite
    xWins: 0, // corse da Esploratore vinte (niente ricompense del Re)
    xBest: 0, // record da Esploratore
    asc: 0 // Ascensione più alta vinta (0 = nessuna)
  };
}
function defaultExped() {
  return {
    runs: 0, // corse finite (vinte o perse)
    sectors: 0, // settori superati in totale
    bosses: 0, // volte arrivati al Re dei Pipistrelli
    wins: 0, // vittorie
    bestWin: 0, // corsa vinta più veloce (s, 0 = nessuna)
    pactWin: 0 // patti attivi nella vittoria con più patti
  };
}
// [v2.0.0] solo numeri validi: un salvataggio rovinato non blocca la Spedizione
// [v2.1.0] stessa regola di tutti gli altri contatori (src/core/validate.js)
function cleanExped(e) {
  const out = defaultExped();
  if (!isRecordObj(e)) return out;
  for (const k of Object.keys(out)) {
    const v = repairCount(e[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
let stats = defaultStats();
// La revisione è il testo esatto letto o scritto da questa scheda, anche per i vecchi salvataggi.
let statsRevision = null;
let reloadingSave = false;
let saveWarningTimer;
function showSaveWarning(kind) {
  const box = $("save-warning");
  if (!box || reloadingSave) return;
  const conflict = kind === "conflict";
  box.textContent = t(conflict ? "save_conflict" : "save_failed"); // [v2.0.1] testi in i18n, tutte le lingue
  box.classList.remove("hidden");
  clearTimeout(saveWarningTimer);
  saveWarningTimer = setTimeout(() => box.classList.add("hidden"), 7000);
}
function checkSaveRevision() {
  const current = saves.get("ctcStats") === statsRevision;
  if (!current) showSaveWarning("conflict");
  return current;
}
window.addEventListener("storage", (e) => {
  if (e.key !== saves.key("ctcStats") && e.key !== null) return;
  try {
    checkSaveRevision();
  } catch (err) {
    showSaveWarning("storage");
  }
});
// [v1.7.0] caricamento con versione dello schema, copia di sicurezza e migrazione
try {
  statsRevision = saves.get("ctcStats");
  const raw = statsRevision;
  if (raw) {
    let s = null;
    try {
      s = JSON.parse(raw);
      if (!s || typeof s !== "object" || Array.isArray(s)) throw new Error("Invalid save");
    } catch (e) {
      s = null;
      try {
        saves.set("ctcStatsCorrupt", raw);
        s = JSON.parse(saves.get("ctcStatsPrevious"));
        if (!s || typeof s !== "object" || Array.isArray(s)) s = null;
      } catch (e2) {}
    }
    if (s && typeof s === "object") {
      const from = Number(s.schema) || 1;
      if (from < SCHEMA) {
        try {
          if (!saves.get("ctcStatsBackup_v" + from))
            saves.set("ctcStatsBackup_v" + from, raw);
        } catch (e) {}
      }
      // [v2.1.0] controllo campo per campo: un valore rovinato torna a quello della copia
      // precedente (o al predefinito), il resto del profilo non cambia
      let prev = null;
      try {
        prev = JSON.parse(saves.get("ctcStatsPrevious"));
      } catch (e) {}
      const fixed = repairStats(s, prev, defaultStats());
      stats = fixed.stats;
      if (fixed.repaired.length) {
        if (DEBUG) console.warn("campi del salvataggio riparati:", fixed.repaired.join(", "));
        try {
          saves.set("ctcStatsCorrupt", raw); // il testo originale resta recuperabile
        } catch (e) {}
      }
      // [v1.7.1] XP iniziali per chi giocava già
      if (from < 3)
        stats.xp = Math.floor(stats.coins + 2 * stats.gold + stats.grazes / 2);
      stats.schema = SCHEMA;
    }
  }
  stats.best.classic = Math.max(stats.best.classic, repairCount(saves.get("highScore")) || 0);
} catch (e) {}
SKINS.forEach((s) => {
  if (s.need > 0 && stats.coins >= s.need) stats.skinSeen[s.id] = true;
});

function saveStats() {
  const days = Object.keys(stats.daily).sort();
  while (days.length > 60) delete stats.daily[days.shift()];
  try {
    if (reloadingSave || !checkSaveRevision()) return false;
    const next = JSON.stringify(stats);
    if (next !== statsRevision) {
      // La copia precedente è facoltativa se lo spazio è limitato.
      if (statsRevision) {
        try {
          const previous = JSON.parse(statsRevision);
          // [v2.1.0] una revisione con record rovinati non sostituisce l'ultima copia buona
          if (isRecordObj(previous) && !recordErrors(previous).length)
            saves.set("ctcStatsPrevious", statsRevision);
        } catch (err) {}
      }
      if (!checkSaveRevision()) return false;
      saves.set("ctcStats", next);
      statsRevision = next;
    }
    saves.set("highScore", stats.best.classic);
    return true;
  } catch (e) {
    showSaveWarning("storage");
    return false;
  }
}
window.addEventListener("pagehide", saveStats);

function todayKey() {
  const d = new Date();
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}
function bestFor(m) {
  // [v2.1.0] l'Esploratore ha un record separato: in partita conta il livello della corsa, nel menu quello scelto
  if (m === "expedition" && (mode === "expedition" && state !== "menu" && state !== "expsetup" ? exped.level : expLevelChosen()) < 0)
    return stats.expx.xBest;
  return m === "daily" ? stats.daily[todayKey()] || 0 : stats.best[m] || 0;
}
// [v1.7.1] chiama una funzione di progress.js solo se il file è stato caricato
// [v1.7.2] lo stesso per options.js (CTC_OPTIONS) e welcome.js (CTC_WELCOME):
// se un file manca, il gioco continua a funzionare senza quella parte
const EXT = { progress: "CTC_PROGRESS", options: "CTC_OPTIONS", welcome: "CTC_WELCOME" };
function extHook(mod, name, arg) {
  const p = window[EXT[mod]];
  if (!p || typeof p[name] !== "function") return undefined;
  try {
    return p[name](arg);
  } catch (e) {
    if (DEBUG) console.warn(mod + ".js:", e);
    return undefined;
  }
}
function progressHook(name, arg) {
  return extHook("progress", name, arg);
}
// [v1.7.2] una cosa è comparsa per la prima volta? (scheda del Codex, vedi welcome.js)
function codexSeen(id) {
  if (mode === "practice") return; // [v1.9.1] l'Allenamento non sblocca schede del Codex
  extHook("welcome", "seen", id);
}
// [v1.7.2] vibrazione sui telefoni che la supportano (impostazione "Vibrazione")
function vibrate(pattern) {
  if (!settings.vibrate || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch (e) {}
}
// [v1.7.2] quanto tremano e zoomano le scosse (impostazione "Scuotimento")
function shakeMul() {
  if (REDUCED) return 0;
  return settings.shake === "off" ? 0 : settings.shake === "low" ? 0.4 : 1;
}
// [v1.7.2] colori dei pipistrelli speciali: con "Daltonici" blu e arancione invece di verde e rosso
function batTint(kind) {
  if (kind === "zig") return settings.colorblind ? "#2d9cff" : "#9bf000";
  if (kind === "fast") return settings.colorblind ? "#ff9f1c" : "#ff1744";
  if (kind === "hop") return settings.colorblind ? "#ffffff" : "#ff9f1c"; // [v2.2.0] guizzo
  return "#f72585";
}
function powerColor(kind) {
  return kind === "shield" ? "#4cc9f0" : kind === "magnet" ? "#f72585" : "#9d4edd";
}
