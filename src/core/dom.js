/* Catch the Coin - elementi HTML
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- ELEMENTI HTML ----
const el = {
  menu: $("screen-menu"),
  skins: $("screen-skins"),
  howto: $("screen-howto"),
  stats: $("screen-stats"),
  settings: $("screen-settings"),
  pause: $("screen-pause"),
  gameover: $("screen-gameover"),
  pauseBtn: $("btn-pause"),
  dashBtn: $("btn-dash"), // [v1.9.2]
  soundBtn: $("btn-sound"),
  fxBtn: $("btn-biomefx"),
  resetBtn: $("btn-reset"),
  installBtn: $("btn-install"),
  menuRecord: $("menu-record"),
  modeDesc: $("mode-desc"),
  finalScore: $("final-score"),
  finalRecord: $("final-record"),
  newRecord: $("new-record"),
  overMode: $("over-mode"),
  overAch: $("over-ach"),
  statsList: $("stats-list"),
  skinList: $("skin-list"),
  skinTotal: $("skin-total"),
  progress: $("screen-progress"), // [v1.7.1]
  // [v1.7.2] benvenuto, Codex, grafica e accessibilità, salvataggi
  welcome: $("screen-welcome"),
  codex: $("screen-codex"),
  access: $("screen-access"),
  data: $("screen-data"),
  social: $("screen-social"), // [v1.9.3]
  practice: $("screen-practice"), // [v1.9.1] Allenamento
  expChoice: $("screen-expchoice"), // [v2.0.0] scelta fra 3 carte della Spedizione
  bossTut: $("screen-bosstut"), // [v2.0.0] mini-tutorial del boss
  expSetup: $("screen-expsetup") // [v2.1.0] livello della Spedizione e corsa sospesa
};
const modeBtns = document.querySelectorAll(".mode-btn");
const langBtns = document.querySelectorAll(".lang-btn");
const volMusic = document.querySelectorAll(".vol-music");
const volSfx = document.querySelectorAll(".vol-sfx");

// [v2.0.0] Spedizione: quinta modalità (record e ricompense separati, vedi src/modes/expedition.js)
const MODES = ["classic", "daily", "time", "zen", "expedition"];
const SCHEMA = 4; // [v1.7.0] versione dei dati salvati ([v1.7.1] 3: livello, missioni, storico; [v1.7.2] 4: Codex)

// skin del personaggio: "need" = monete totali per sbloccarla
const SKINS = [
  { id: "default", file: "Assets/player.png", need: 0 },
  { id: "green", file: "Assets/player_green.png", need: 500 },
  { id: "pink", file: "Assets/player_pink.png", need: 1000 },
  { id: "neon", file: "Assets/player_neon.png", need: 2000 }, // [v1.9.2] skin finale al neon
  // [v1.9.3] Rainbow: una striscia di 7 fotogrammi, uno per colore della palette (vedi RAINBOW)
  { id: "rainbow", file: "Assets/player_rainbow.png", need: 3000, frames: 7 },
  // [v2.2.0] Void Eclipse: striscia di 4 fotogrammi (riposo, carica, picco, dissolvenza), 0,24 s ciascuno.
  // Solo estetica: nessun alone, nessun vantaggio.
  { id: "void_eclipse", file: "Assets/player_void_eclipse.png", need: 4000, frames: 4, frameSec: 0.24 },
  // [v2.0.0] skin del Re: si sblocca sconfiggendo il Re dei Pipistrelli (non con le monete).
  // Lo sprite è alto 28 px invece di 21: le 7 righe in più (la corona) stanno sopra la testa.
  { id: "king", file: "Assets/player_king.png", need: 0, boss: true, extraTop: 7 }
];
// [v1.9.3] colori della skin Rainbow, nell'ordine della striscia: rosso, arancio, oro, verde,
// azzurro, viola, rosa (gli stessi della palette del gioco). Cambia colore ogni secondo di gioco.
const RAINBOW = ["#ff1744", "#ff9f1c", "#ffd60a", "#9bf000", "#4cc9f0", "#9d4edd", "#f72585"];
const RAINBOW_SEC = 1;
