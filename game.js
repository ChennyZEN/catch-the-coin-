/*
  Catch the Coin by ChennyZEN
  Grafica: Kenney.nl (CC0) - pacchetto Platformer Art Pixel
  Musica menu: "Crystal Cave (song18)" - The Cynic Project / pixelsphere.org (CC0)
  Musica di gioco: "Enchanted Tiki 86" - cynicmusic.com (CC0)
  Musica di gioco 2: "Neon Overdrive" - ChennyZEN, creata con Google Lyria 4 (IA) [v1.9.1]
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
const DEBUG = location.search.includes("debug");
const TEST = location.search.includes("test");
const UNLOCK_ALL = location.search.includes("unlockall");
const FORCE_PATTERN = (location.search.match(/[?&]pattern=([a-z]+)/) || [])[1];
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
  practice: $("screen-practice") // [v1.9.1] Allenamento
};
const modeBtns = document.querySelectorAll(".mode-btn");
const langBtns = document.querySelectorAll(".lang-btn");
const volMusic = document.querySelectorAll(".vol-music");
const volSfx = document.querySelectorAll(".vol-sfx");

const MODES = ["classic", "daily", "time", "zen"];
const SCHEMA = 4; // [v1.7.0] versione dei dati salvati ([v1.7.1] 3: livello, missioni, storico; [v1.7.2] 4: Codex)

// skin del personaggio: "need" = monete totali per sbloccarla
const SKINS = [
  { id: "default", file: "Assets/player.png", need: 0 },
  { id: "green", file: "Assets/player_green.png", need: 500 },
  { id: "pink", file: "Assets/player_pink.png", need: 1000 },
  { id: "neon", file: "Assets/player_neon.png", need: 2000 }, // [v1.9.2] skin finale al neon
  // [v1.9.3] Rainbow: una striscia di 7 fotogrammi, uno per colore della palette (vedi RAINBOW)
  { id: "rainbow", file: "Assets/player_rainbow.png", need: 3000, frames: 7 }
];
// [v1.9.3] colori della skin Rainbow, nell'ordine della striscia: rosso, arancio, oro, verde,
// azzurro, viola, rosa (gli stessi della palette del gioco). Cambia colore ogni secondo di gioco.
const RAINBOW = ["#ff1744", "#ff9f1c", "#ffd60a", "#9bf000", "#4cc9f0", "#9d4edd", "#f72585"];
const RAINBOW_SEC = 1;

// ---- CONFIGURAZIONE ----
const CONFIG = {
  playerSpeed: 500, // velocità iniziale del player (pixel/secondo)
  playerSpeedGain: 8, // quanta velocità in più per ogni moneta raccolta
  playerSpeedMax: 1000, // limite massimo
  spawnInterval: 0.8, // secondi tra un oggetto e l'altro (all'inizio)
  itemSpeed: 270, // velocità iniziale di caduta ([v1.8.0] era 300: primi stage più lenti)
  itemSpeedGain: 3.5, // aumento per moneta ([v1.8.0] era 3: dalla moneta 60 velocità uguale a prima)
  lives: 1, // Classic e Daily: una sola vita
  playerW: 50,
  playerH: 40,
  itemSize: 30,
  musicVolume: 0.5,

  // ---- v1.2.0 ----
  playerHitbox: 0.8,
  batHitbox: 0.7,
  batHitboxEarly: 0.62, // [v1.8.0] nei primi stage: il passo fisso a 240/s conta anche gli sfiori di pochi pixel
  batHitboxEarlyStages: 5, // per quanti stage vale batHitboxEarly (stage 1-5)
  coinHitbox: 1.0,
  laneWindow: 1.2,
  safeLaneWidth: 60,
  laneMargin: 10,
  burstChance: 0,
  countdown: 3,
  dyingTime: 0.9, // [v1.7.0] la morte dura un po' di più (al rallentatore)
  maxParticles: 200,

  // ---- v1.3.0 ----
  stageSize: 20, // [v1.7.0] ogni quante monete cambia stage (prima 25)
  comboStep: 5,
  comboMax: 5,
  goldChance: 0.08,
  goldValue: 5,
  goldSize: 40,
  powerupChance: 0.06,
  powerupFrom: 5,
  magnetTime: 6,
  magnetRadius: 170,
  magnetPull: 380,
  slowTime: 5,
  slowFactor: 0.55,
  zigFrom: 1,
  zigChance: 0.25,
  zigAmp: 55,
  fastFrom: 2,
  fastChance: 0.2,
  fastMul: 1.6,
  fastWarning: 0.6,
  fastWarnTotal: 1.2, // [v1.8.0] avviso + discesa del pipistrello veloce durano almeno 1,2 s
  waveWarning: 1.6,
  waveWarningEarly: 1.8, // fino allo stage 5 incluso
  openingDelay: 0.18, // secondi extra tra gli oggetti, si azzerano alla 40a moneta
  narrowStairsStage: 7,
  waveColumns: 6, // non modificare: gli schemi delle ondate usano 6 colonne
  musicRateMax: 1.25,

  // ---- v1.4.0 ----
  timeAttackTime: 60,
  timePenalty: 5,
  invulnTime: 1,
  zenTime: 90,
  zenGoldChance: 0.15,
  zenRamp: 0.5,

  // ---- v1.6.0 ----
  accel: 26,
  followGain: 16,
  slowEase: 6,
  scoreEase: 12,
  lowFpsMs: 24,

  // ---- [v1.7.0] nuova curva di difficoltà ----
  badStart: 0.28, // probabilità di pipistrello all'inizio
  badRamp: 0.012, // aumento per moneta raccolta
  badMax: 0.5, // massimo fino allo stage 5
  badTransition: 0.53, // stage 6
  badLate: 0.6, // stage 10 e successivi
  fullPressureStage: 10, // numero mostrato al giocatore
  checkerRowTime: 0.5, // più tempo per i cambi di corsia
  checkerFullStage: 14,
  spawnMin: 0.48, // l'intervallo tra oggetti scende fino a qui ([v1.8.0] era 0.55)
  spawnRamp: 0.0035, // di quanto scende per moneta
  fallGainFrom: 60, // dopo questa moneta la caduta accelera più piano
  fallGainLate: 1.5, // [v1.8.0] era 1.8: la caduta cresce meno, ma arrivano più oggetti
  calmTime: 2.5, // respiro senza pipistrelli dopo un'ondata

  // ---- [v1.7.0] near-miss (sfioro) ----
  grazeDist: 16, // distanza massima (px) per contare come sfioro
  grazePoints: 2,
  grazeChainMax: 3, // bonus massimo della catena di sfiori
  grazeChainTime: 2.0, // secondi per concatenare gli sfiori
  grazeFever: 0.1,
  grazeTimeBonus: 0.5, // secondi guadagnati in Time Attack

  // ---- [v1.9.1] Allenamento e Perfect Dodge (solo scritta e suono: nessun effetto sulla partita) ----
  // Distanza massima (px logici) tra i bordi delle hitbox per un Perfect Dodge. Alla velocità
  // massima il personaggio fa 1000/240 = 4,2 px per passo: con 6 px la finestra non si salta mai.
  perfectDodgeDist: 6,
  practiceGap: 1.0, // secondi di respiro tra una ripetizione dell'ondata e la successiva
  practiceStageMax: 20, // stage più alto selezionabile
  timeCap: 99,
  // [v1.9.2] Dash sperimentale: opzione spenta di default, solo Classic, Daily e Allenamento.
  // Tempi in secondi di gioco (si fermano in pausa). Nessuna invulnerabilità: le collisioni
  // valgono su tutto il percorso (a 240 passi/s lo scatto avanza di ~5 px per passo).
  dashDist: 110, // px percorsi dallo scatto
  dashTime: 0.09, // durata dello scatto
  dashCooldown: 1.5, // recupero prima del prossimo scatto (dalla fine dello scatto)

  // ---- [v1.7.0] frenesia ----
  feverCoin: 0.05,
  feverGold: 0.2,
  feverMissLoss: 0.08,
  feverTime: 7,
  feverMult: 2,
  feverMagnetMul: 1.6,
  feverSpawnMul: 0.8,
  feverBadAdd: 0.05,
  feverGoldMul: 2.5,
  feverMusicRate: 0.08,

  // ---- [v1.7.0] ambienti ----
  nightLight: 230, // raggio di luce attorno al personaggio (Notte)
  nightDark: 0.72, // quanto è scuro il resto (0-1)
  windEveryMin: 7,
  windEveryMax: 11,
  windWarn: 1.0,
  windTime: 1.6,
  windBase: 150,
  windPerStage: 8,

  // ---- [v1.7.0] ondate disegnate a mano ----
  waveRowTime: [0.7, 0.5, 0.42], // secondi tra una riga e l'altra per livello ([v1.8.0] il primo era 0.6)

  // ---- [v1.7.0] impatto ----
  hitStopDeath: 0.12,
  hitStopGold: 0.04,
  hitStopFever: 0.08,
  hitStopShield: 0.06,
  deathSlow: 0.4
};
if (TEST) {
  Object.assign(CONFIG, {
    stageSize: 3,
    powerupFrom: 0,
    powerupChance: 0.5,
    goldChance: 0.4,
    zigFrom: 0,
    fastFrom: 0,
    timeAttackTime: 20,
    zenTime: 20,
    feverCoin: 0.25,
    feverGold: 0.5,
    windEveryMin: 2,
    windEveryMax: 3,
    calmTime: 1
  });
}

// ---- TESTI (EN / IT) ----
const I18N = {
  en: {
    start: "START",
    how_to: "HOW TO PLAY",
    stats: "STATS",
    settings: "SETTINGS",
    back: "BACK",
    customize: "CUSTOMIZE",
    install: "INSTALL APP",
    record: "Record",
    score: "Score",
    points: "Points",
    speed: "Speed",
    pause: "PAUSE",
    resume: "RESUME",
    menu: "MENU",
    restart: "RESTART",
    gameover: "Game over",
    new_record: "New Record!",
    music: "Music",
    sfx: "SFX",
    sound_on: "SOUND: ON",
    sound_off: "SOUND: OFF",
    fx_on: "BIOME EFFECTS: ON",
    fx_off: "BIOME EFFECTS: OFF",
    language: "Language",
    reset: "RESET DATA",
    reset_confirm: "CLICK AGAIN TO CONFIRM",
    mode_classic: "Classic",
    mode_daily: "Daily",
    mode_time: "Time Attack",
    mode_zen: "Zen",
    desc_classic: "One life. Everything gets faster.",
    desc_daily: "The same run for everyone, every day.",
    desc_time: "60 seconds. Every bat costs 5 seconds.",
    desc_zen: "90 relaxed seconds. No bats, just coins.",
    stage: "STAGE",
    warning_wave: "WARNING: WAVE INCOMING",
    coin_shower: "COIN SHOWER!",
    times_up: "TIME'S UP!",
    go: "GO!",
    muted: "MUTED (M)",
    combo: "COMBO",
    shield: "SHIELD",
    magnet: "MAGNET",
    slow: "SLOW-MO",
    time: "TIME",
    close: "CLOSE!",
    fever: "FEVER",
    fever_banner: "FEVER!",
    wind: "WIND!",
    power_over: "OVER", // [v1.8.3]
    pat_wall: "WALL",
    pat_stairs: "STAIRS",
    pat_arrow: "ARROWHEAD",
    pat_snake: "SNAKE",
    pat_pincer: "PINCER",
    pat_checker: "CHECKERBOARD",
    ach_unlocked: "Achievement unlocked",
    skins_total: "Total coins",
    skin_default: "Classic",
    skin_green: "Green",
    skin_pink: "Pink",
    skin_selected: "Selected",
    skin_select: "Tap to select",
    skin_locked: "Locked",
    skin_unlocked: "Skin unlocked",
    htp_move: "Move: arrows / A-D, or mouse / touch.",
    htp_coin: "Coin: +1 point (times your combo).",
    htp_gold: "Golden coin: +5 points.",
    htp_bat: "Bats end the run. Zig-zag bats weave; fast bats show a red warning mark.",
    htp_shield: "Shield: absorbs one bat.",
    htp_magnet: "Magnet: pulls coins toward you.",
    htp_slow: "Slow-mo: slows falling objects.",
    htp_combo: "Combo: x2 at 5 coins in a row, up to x5 at 20.",
    htp_stage:
      "Every 20 coins: a new stage and a named warning wave. Follow the coin trail: it shows the safe path.",
    htp_graze:
      "Near-miss: pass close to a bat without touching it for bonus points (and extra time in Time Attack).",
    htp_fever:
      "Fever: coins, golden coins and near-misses fill the bar at the top. When full: double points, a stronger magnet and more action for a few seconds.",
    htp_biomes:
      "Night limits your vision (everything glows). Storm brings wind gusts: watch the arrows. Biome effects can be turned off in Settings (always on in Daily).",
    htp_modes: "Daily: same seed for everyone. Time Attack: bats cost 5 seconds. Zen: no bats.",
    htp_skins: "Skins: unlock new looks with your total coins (500 and 1000) in Customize.",
    htp_keys: "Keys: P pause · M mute · F fullscreen · 1-4 choose a mode · Esc back.",
    htp_full: "Full screen: the corners button (top right) or F. On iPhone, tap Share › Add to Home Screen to play without the browser bar.", // [v1.8.0]
    st_games: "Games played",
    st_time: "Time played",
    st_coins: "Coins caught",
    st_gold: "Golden coins",
    st_powerups: "Power-ups",
    st_combo: "Best combo streak",
    st_stage: "Best stage",
    st_skins: "Skins unlocked",
    st_grazes: "Near-misses",
    st_best_graze: "Best near-misses (run)",
    st_fevers: "Fevers triggered",
    st_best_classic: "Best Classic",
    st_best_daily: "Daily best (today)",
    st_best_time: "Best Time Attack",
    st_best_zen: "Best Zen",
    st_ach: "Achievements",
    ach_first_coin: "First coin",
    achd_first_coin: "Catch your first coin.",
    ach_coins_100: "Collector",
    achd_coins_100: "Catch 100 coins in total.",
    ach_coins_500: "Treasure hunter",
    achd_coins_500: "Catch 500 coins in total.",
    ach_combo_10: "Combo starter",
    achd_combo_10: "Reach a streak of 10 coins.",
    ach_combo_20: "Max combo",
    achd_combo_20: "Reach the x5 combo (20 in a row).",
    ach_gold_3: "Gold rush",
    achd_gold_3: "Catch 3 golden coins in one run.",
    ach_stage_3: "Deep dive",
    achd_stage_3: "Reach stage 3.",
    ach_shield_save: "Close call",
    achd_shield_save: "Block a bat with a shield.",
    ach_daily_done: "Daily player",
    achd_daily_done: "Finish a Daily run.",
    ach_time_40: "Speed runner",
    achd_time_40: "Score 40 points in Time Attack.",
    ach_all_skins: "Wardrobe",
    achd_all_skins: "Unlock every skin.",
    ach_graze_25: "Daredevil",
    achd_graze_25: "Get 25 near-misses in total.",
    ach_graze_run: "Razor's edge",
    achd_graze_run: "Get 10 near-misses in one run.",
    ach_fever_1: "Feeling the heat",
    achd_fever_1: "Trigger Fever for the first time.",
    ach_fever_10: "Fever master",
    achd_fever_10: "Trigger Fever 10 times in total."
  },
  it: {
    start: "INIZIA",
    how_to: "COME SI GIOCA",
    stats: "STATISTICHE",
    settings: "IMPOSTAZIONI",
    back: "INDIETRO",
    customize: "PERSONALIZZA",
    install: "INSTALLA APP",
    record: "Record",
    score: "Punteggio",
    points: "Punti",
    speed: "Velocità",
    pause: "PAUSA",
    resume: "RIPRENDI",
    menu: "MENU",
    restart: "RIGIOCA",
    gameover: "Game over",
    new_record: "Nuovo record!",
    music: "Musica",
    sfx: "Effetti",
    sound_on: "SUONO: ON",
    sound_off: "SUONO: OFF",
    fx_on: "EFFETTI AMBIENTE: ON",
    fx_off: "EFFETTI AMBIENTE: OFF",
    language: "Lingua",
    reset: "AZZERA DATI",
    reset_confirm: "CLICCA ANCORA PER CONFERMARE",
    mode_classic: "Classico",
    mode_daily: "Giornaliera",
    mode_time: "Time Attack",
    mode_zen: "Zen",
    desc_classic: "Una sola vita. Tutto accelera.",
    desc_daily: "La stessa partita per tutti, ogni giorno.",
    desc_time: "60 secondi. Ogni pipistrello costa 5 secondi.",
    desc_zen: "90 secondi rilassati. Niente pipistrelli, solo monete.",
    stage: "STAGE",
    warning_wave: "ATTENZIONE: ONDATA IN ARRIVO",
    coin_shower: "PIOGGIA DI MONETE!",
    times_up: "TEMPO SCADUTO!",
    go: "VIA!",
    muted: "MUTO (M)",
    combo: "COMBO",
    shield: "SCUDO",
    magnet: "MAGNETE",
    slow: "SLOW-MO",
    time: "TEMPO",
    close: "SFIORO!",
    fever: "FRENESIA",
    fever_banner: "FRENESIA!",
    wind: "VENTO!",
    power_over: "FINITO", // [v1.8.3]
    pat_wall: "MURO",
    pat_stairs: "SCALE",
    pat_arrow: "FRECCIA",
    pat_snake: "SERPENTE",
    pat_pincer: "TENAGLIA",
    pat_checker: "SCACCHIERA",
    ach_unlocked: "Obiettivo sbloccato",
    skins_total: "Monete totali",
    skin_default: "Classica",
    skin_green: "Verde",
    skin_pink: "Rosa",
    skin_selected: "Selezionata",
    skin_select: "Tocca per scegliere",
    skin_locked: "Bloccata",
    skin_unlocked: "Skin sbloccata",
    htp_move: "Movimento: frecce / A-D, oppure mouse / touch.",
    htp_coin: "Moneta: +1 punto (per il tuo combo).",
    htp_gold: "Moneta d'oro: +5 punti.",
    htp_bat:
      "I pipistrelli chiudono la partita. Quelli a zig-zag ondeggiano; quelli veloci mostrano un segnale rosso.",
    htp_shield: "Scudo: assorbe un pipistrello.",
    htp_magnet: "Magnete: attira le monete verso di te.",
    htp_slow: "Slow-mo: rallenta gli oggetti che cadono.",
    htp_combo: "Combo: x2 a 5 monete di fila, fino a x5 a 20.",
    htp_stage:
      "Ogni 20 monete: nuovo stage e ondata di avviso con un nome. Segui la scia di monete: mostra il percorso sicuro.",
    htp_graze:
      "Sfioro: passa vicino a un pipistrello senza toccarlo per punti bonus (e tempo extra in Time Attack).",
    htp_fever:
      "Frenesia: monete, monete d'oro e sfiori riempiono la barra in alto. Quando è piena: punti doppi, magnete più forte e più azione per qualche secondo.",
    htp_biomes:
      "La Notte riduce la visuale (tutto brilla). La Tempesta porta raffiche di vento: guarda le frecce. Gli effetti ambiente si disattivano nelle Impostazioni (sempre attivi nella Giornaliera).",
    htp_modes:
      "Giornaliera: stesso seme per tutti. Time Attack: i pipistrelli costano 5 secondi. Zen: niente pipistrelli.",
    htp_skins: "Skin: sblocca nuovi look con le monete totali (500 e 1000) in Personalizza.",
    htp_keys: "Tasti: P pausa · M muto · F schermo intero · 1-4 scegli modalità · Esc indietro.",
    htp_full: "Schermo intero: pulsante con i quattro angoli (in alto a destra) o F. Su iPhone tocca Condividi › Aggiungi alla schermata Home per giocare senza la barra del browser.", // [v1.8.0]
    st_games: "Partite giocate",
    st_time: "Tempo di gioco",
    st_coins: "Monete raccolte",
    st_gold: "Monete d'oro",
    st_powerups: "Power-up",
    st_combo: "Miglior serie combo",
    st_stage: "Miglior stage",
    st_skins: "Skin sbloccate",
    st_grazes: "Sfiori",
    st_best_graze: "Miglior numero di sfiori (partita)",
    st_fevers: "Frenesie attivate",
    st_best_classic: "Record Classico",
    st_best_daily: "Record Giornaliera (oggi)",
    st_best_time: "Record Time Attack",
    st_best_zen: "Record Zen",
    st_ach: "Obiettivi",
    ach_first_coin: "Prima moneta",
    achd_first_coin: "Raccogli la tua prima moneta.",
    ach_coins_100: "Collezionista",
    achd_coins_100: "Raccogli 100 monete in totale.",
    ach_coins_500: "Cacciatore di tesori",
    achd_coins_500: "Raccogli 500 monete in totale.",
    ach_combo_10: "Inizio combo",
    achd_combo_10: "Raggiungi una serie di 10 monete.",
    ach_combo_20: "Combo massimo",
    achd_combo_20: "Raggiungi il combo x5 (20 di fila).",
    ach_gold_3: "Corsa all'oro",
    achd_gold_3: "Raccogli 3 monete d'oro in una partita.",
    ach_stage_3: "Immersione",
    achd_stage_3: "Raggiungi lo stage 3.",
    ach_shield_save: "Per un soffio",
    achd_shield_save: "Blocca un pipistrello con lo scudo.",
    ach_daily_done: "Giocatore del giorno",
    achd_daily_done: "Finisci una partita Giornaliera.",
    ach_time_40: "Velocista",
    achd_time_40: "Fai 40 punti in Time Attack.",
    ach_all_skins: "Guardaroba",
    achd_all_skins: "Sblocca tutte le skin.",
    ach_graze_25: "Temerario",
    achd_graze_25: "Fai 25 sfiori in totale.",
    ach_graze_run: "Sul filo",
    achd_graze_run: "Fai 10 sfiori in una partita.",
    ach_fever_1: "Che caldo!",
    achd_fever_1: "Attiva la Frenesia per la prima volta.",
    ach_fever_10: "Maestro della frenesia",
    achd_fever_10: "Attiva la Frenesia 10 volte in totale."
  }
};

// [v1.9.1] Allenamento e Perfect Dodge
Object.assign(I18N.en, {
  practice: "PRACTICE",
  pr_wave: "Wave",
  pr_stage: "Stage",
  pr_seed: "Seed",
  pr_new_seed: "NEW SEED",
  pr_info:
    "Repeat one wave with the same seed. Records, XP, missions, achievements, Codex and Daily don't change. Esc: pause and exit.",
  pr_last: "Last session: {c} cleared · {p} Perfect Dodge",
  pr_none: "No session yet.",
  pr_clear: "CLEAR!",
  pr_clears: "Cleared",
  pr_exit: "EXIT",
  perfect: "PERFECT DODGE!",
  htp_practice:
    "Practice (menu): pick a wave and a stage and repeat it with the same seed. Perfect Dodge: a bat that passes within 6 px of you without touching you (message and sound only, no extra points)."
});
Object.assign(I18N.it, {
  practice: "ALLENAMENTO",
  pr_wave: "Ondata",
  pr_stage: "Stage",
  pr_seed: "Seme",
  pr_new_seed: "NUOVO SEME",
  pr_info:
    "Ripeti un'ondata con lo stesso seme. Record, XP, missioni, obiettivi, Codex e Daily non cambiano. Esc: pausa e uscita.",
  pr_last: "Ultima sessione: {c} superate · {p} Perfect Dodge",
  pr_none: "Nessuna sessione.",
  pr_clear: "SUPERATA!",
  pr_clears: "Superate",
  pr_exit: "ESCI",
  perfect: "PERFECT DODGE!",
  htp_practice:
    "Allenamento (menu): scegli un'ondata e uno stage e ripetila con lo stesso seme. Perfect Dodge: un pipistrello che ti passa a 6 px o meno senza toccarti (solo scritta e suono, nessun punto in più)."
});

// [v1.9.2] Dash sperimentale, ambienti Fuoco e Ghiaccio, skin Neon
Object.assign(I18N.en, {
  dash: "DASH",
  skin_neon: "Neon",
  htp_dash:
    "Dash (experimental, Settings): a quick sprint in the direction you're moving. Keys: W, Up arrow or X; on touch screens the DASH button. Classic, Daily and Practice only. No invincibility: bats still hit you during the dash. The ring at top left shows when it's ready.",
  htp_biomes:
    "Five zones in a loop: Cave, Night, Storm, Fire, Ice. Night limits your vision (everything glows). Storm brings wind gusts: watch the arrows. Fire and Ice only change the scenery. Biome effects can be turned off in Settings (always on in Daily).",
  htp_skins: "Skins: unlock new looks with your total coins (500, 1000 and 2000) in Customize."
});
// [v1.9.3] Progressione: skin Rainbow
Object.assign(I18N.en, {
  skin_rainbow: "Rainbow",
  social: "SOCIAL",
  social_info: "Follow the author: the profile opens in a new tab.",
  htp_skins:
    "Skins: unlock new looks with your total coins (500, 1000, 2000 and 3000) in Customize. Rainbow changes colour every second."
});
Object.assign(I18N.it, {
  dash: "DASH",
  skin_neon: "Neon",
  htp_dash:
    "Dash (sperimentale, Impostazioni): uno scatto rapido nella direzione in cui ti muovi. Tasti: W, freccia su o X; sui touch il pulsante DASH. Solo Classic, Giornaliera e Allenamento. Nessuna invulnerabilità: durante lo scatto i pipistrelli ti colpiscono. L'anello in alto a sinistra mostra quando è pronto.",
  htp_biomes:
    "Cinque zone in ciclo: Grotta, Notte, Tempesta, Fuoco, Ghiaccio. La Notte riduce la visuale (tutto brilla). La Tempesta porta raffiche di vento: guarda le frecce. Fuoco e Ghiaccio cambiano solo lo scenario. Gli effetti ambiente si disattivano nelle Impostazioni (sempre attivi nella Giornaliera).",
  htp_skins: "Skin: sblocca nuovi look con le monete totali (500, 1000 e 2000) in Personalizza."
});
Object.assign(I18N.it, {
  skin_rainbow: "Rainbow",
  social: "SOCIAL",
  social_info: "Segui l'autore: il profilo si apre in una nuova scheda.",
  htp_skins:
    "Skin: sblocca nuovi look con le monete totali (500, 1000, 2000 e 3000) in Personalizza. Rainbow cambia colore ogni secondo."
});

// ---- STATO ----
let state = "menu"; // menu | skins | howto | stats | settings | progress | countdown | playing | paused | dying | gameover
let mode = "classic";
let selectedMode = "classic";
let score, lives, player, items, spawnTimer;
let targetX = null;
let newRecord = false;
const keys = {};
let soundOn = true;

let particles = [];
let popups = [];
let shake = 0,
  flash = 0,
  streak = 0;
let countdown = 0,
  lastCount = 0,
  goFlash = 0,
  dyingTimer = 0;
let gameTime = 0;

let coinsCaught = 0,
  stage = 0;
let shield = false,
  magnetTimer = 0,
  slowTimer = 0;
let wavePending = false,
  waveTimer = 0,
  waveGap = 0;
let bannerText = "",
  bannerTimer = 0;
let theme = 0,
  prevTheme = 0,
  themeFade = 1;

let timeLeft = 0,
  invuln = 0,
  runTime = 0,
  spawnIndex = 0,
  playerHidden = false;
let run = {
  coins: 0,
  gold: 0,
  powerups: 0,
  shieldSaves: 0,
  grazes: 0,
  fevers: 0,
  bestStreak: 0,
  ended: false
};
let runUnlocked = [];
let runSkins = [];
let toasts = [];
let dailyKey = "",
  dailySeed = 0;
let rnd = Math.random;

let displayScore = 0;
let slowCur = 1;
let dustTimer = 0;
let frameAvg = 16.7;
let lowFx = false;

// [v1.7.0]
let feverMeter = 0,
  feverTimer = 0,
  feverFlash = 0;
let grazeChain = 0,
  grazeTimer = 0;
let calmTimer = 0;
let wavePlan = null;
let windState = "idle",
  windDir = 1,
  windT = 0,
  windTimer = 6,
  windCur = 0,
  windTarget = 0,
  gustIndex = 0;
let nightAmt = 0;
let hitStop = 0,
  punch = 0;
let shards = [],
  rings = [];
// [v1.8.3] feedback e HUD: solo presentazione, nessun effetto su simulazione, punteggio o semi
let hudWarned = {}; // bonus per cui è già suonato l'avviso di scadenza (uno per attivazione)
// [v1.9.1] Allenamento: sessione isolata (mode "practice"), non è una delle MODES
let practiceSeed = 0;
let perfectRun = 0; // [v1.9.1] Perfect Dodge della partita (solo per il riscontro, non salvato)
// [v1.9.2] Dash sperimentale: stato dello scatto (tempo di gioco, azzerato a ogni partita)
const dash = {
  t: 0, // secondi di scatto rimasti (> 0 = scatto in corso)
  cd: 0, // secondi di recupero rimasti
  dir: 1, // direzione dello scatto (-1 sinistra, 1 destra)
  face: 1, // ultima direzione di movimento (se si scatta da fermi)
  want: false, // richiesta arrivata dall'input, consumata al passo seguente
  moved: false, // lo scatto ha mosso il personaggio in questo passo
  count: 0 // scatti nella partita
};
let dashCooling = false;
const BIOMES = 5; // [v1.9.2] Grotta, Notte, Tempesta, Fuoco, Ghiaccio
const practice = {
  pattern: "wall", // ondata scelta (chiave di PATTERNS)
  stage: 2, // stage scelto (come lo vede il giocatore, da 1)
  variant: 1, // numero del seme: stesso numero = stessa ondata a ogni ripetizione
  clears: 0, // ripetizioni superate nella sessione
  perfect: 0, // Perfect Dodge nella sessione
  wave: 0, // ripetizioni iniziate
  live: false, // un'ondata è in corso
  next: 0, // secondi alla prossima ripetizione
  last: null // riepilogo dell'ultima sessione
};

// ---- IMPOSTAZIONI E STATISTICHE (salvate nel browser) ----
function detectLang() {
  return String(navigator.language || "en")
    .toLowerCase()
    .startsWith("it")
    ? "it"
    : "en";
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
  dash: false // [v1.9.2] Dash sperimentale (spento di default)
};
let settingsRevision = null;
try {
  settingsRevision = localStorage.getItem("ctcSettings");
  const saved = JSON.parse(settingsRevision);
  if (saved) {
    if (typeof saved.music === "number") settings.music = Math.min(1, Math.max(0, saved.music));
    if (typeof saved.sfx === "number") settings.sfx = Math.min(1, Math.max(0, saved.sfx));
    if (typeof saved.sound === "boolean") settings.sound = saved.sound;
    if (typeof saved.biomeFx === "boolean") settings.biomeFx = saved.biomeFx;
    if (MODES.includes(saved.mode)) settings.mode = saved.mode;
    if (saved.lang === "en" || saved.lang === "it") settings.lang = saved.lang;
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
    if (typeof saved.dash === "boolean") settings.dash = saved.dash; // [v1.9.2]
  }
} catch (e) {}
soundOn = settings.sound;
selectedMode = settings.mode;
mode = selectedMode;
let lang = settings.lang;
function saveSettings() {
  try {
    if (reloadingSave || localStorage.getItem("ctcSettings") !== settingsRevision) {
      showSaveWarning("conflict");
      return;
    }
    const next = JSON.stringify(settings);
    localStorage.setItem("ctcSettings", next);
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
    best: { classic: 0, time: 0, zen: 0 },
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
    codex: {} // [v1.7.2] schede del Codex scoperte (vedi welcome.js)
  };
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
  box.textContent = lang === "it"
    ? (conflict ? "Dati cambiati in un’altra scheda. Esporta i progressi locali e ricarica." :
      "Salvataggio non riuscito. Esporta i progressi prima di uscire.")
    : (conflict ? "Data changed in another tab. Export local progress and reload." :
      "Save failed. Export your progress before leaving.");
  box.classList.remove("hidden");
  clearTimeout(saveWarningTimer);
  saveWarningTimer = setTimeout(() => box.classList.add("hidden"), 7000);
}
function checkSaveRevision() {
  const current = localStorage.getItem("ctcStats") === statsRevision;
  if (!current) showSaveWarning("conflict");
  return current;
}
window.addEventListener("storage", (e) => {
  if (e.key !== "ctcStats" && e.key !== null) return;
  try {
    checkSaveRevision();
  } catch (err) {
    showSaveWarning("storage");
  }
});
// [v1.7.0] caricamento con versione dello schema, copia di sicurezza e migrazione
try {
  statsRevision = localStorage.getItem("ctcStats");
  const raw = statsRevision;
  if (raw) {
    let s = null;
    try {
      s = JSON.parse(raw);
      if (!s || typeof s !== "object" || Array.isArray(s)) throw new Error("Invalid save");
    } catch (e) {
      s = null;
      try {
        localStorage.setItem("ctcStatsCorrupt", raw);
        s = JSON.parse(localStorage.getItem("ctcStatsPrevious"));
        if (!s || typeof s !== "object" || Array.isArray(s)) s = null;
      } catch (e2) {}
    }
    if (s && typeof s === "object") {
      const from = Number(s.schema) || 1;
      if (from < SCHEMA) {
        try {
          if (!localStorage.getItem("ctcStatsBackup_v" + from))
            localStorage.setItem("ctcStatsBackup_v" + from, raw);
        } catch (e) {}
      }
      stats = Object.assign(defaultStats(), s);
      stats.best = Object.assign({ classic: 0, time: 0, zen: 0 }, s.best);
      stats.daily = s.daily || {};
      stats.ach = s.ach || {};
      stats.skinSeen = s.skinSeen || {};
      // [v1.7.2] Codex: solo un oggetto valido (le schede dedotte le aggiunge welcome.js)
      stats.codex =
        s.codex && typeof s.codex === "object" && !Array.isArray(s.codex) ? s.codex : {};
      // [v1.7.1] controlli sui dati nuovi e XP iniziali per chi giocava già
      stats.history = Array.isArray(s.history) ? s.history.slice(0, 20) : [];
      stats.xp = Math.max(0, Math.floor(Number(stats.xp) || 0));
      if (from < 3)
        stats.xp = Math.floor(
          (Number(stats.coins) || 0) +
            2 * (Number(stats.gold) || 0) +
            (Number(stats.grazes) || 0) / 2
        );
      stats.schema = SCHEMA;
    }
  }
  stats.best.classic = Math.max(stats.best.classic, Number(localStorage.getItem("highScore")) || 0);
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
          if (previous && typeof previous === "object" && !Array.isArray(previous))
            localStorage.setItem("ctcStatsPrevious", statsRevision);
        } catch (err) {}
      }
      if (!checkSaveRevision()) return false;
      localStorage.setItem("ctcStats", next);
      statsRevision = next;
    }
    localStorage.setItem("highScore", stats.best.classic);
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
  return "#f72585";
}
function powerColor(kind) {
  return kind === "shield" ? "#4cc9f0" : kind === "magnet" ? "#f72585" : "#9d4edd";
}

// ---- NUMERI CASUALI RIPRODUCIBILI (per la sfida giornaliera) ----
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function useRng(salt) {
  // [v1.9.1] anche l'Allenamento usa un seme proprio (separato da quello della Daily)
  const seed = mode === "daily" ? dailySeed : mode === "practice" ? practiceSeed : null;
  rnd = seed === null ? Math.random : mulberry32((seed ^ Math.imul(salt + 1, 2654435761)) >>> 0);
}

// ---- SPRITE (cartella Assets/) ----
function loadImage(src) {
  const img = new Image();
  img.loaded = false;
  img.onload = () => {
    img.loaded = true;
  };
  img.src = src;
  return img;
}
const IMG = {
  player: loadImage("Assets/player.png"),
  coin: loadImage("Assets/coin.png"),
  bat: loadImage("Assets/bat.png")
};
const SKIN_IMG = { default: IMG.player };
SKINS.forEach((s) => {
  if (!SKIN_IMG[s.id]) SKIN_IMG[s.id] = loadImage(s.file);
});
// [v1.9.3] la striscia Rainbow viene tagliata in fotogrammi separati appena è caricata
// (solo drawImage: nessuna lettura dei pixel, quindi funziona anche da file e in Electron)
const SKIN_FRAMES = {};
SKINS.forEach((s) => {
  if (!s.frames) return;
  const sheet = SKIN_IMG[s.id];
  const prev = sheet.onload;
  sheet.onload = () => {
    if (prev) prev();
    try {
      const fw = Math.floor(sheet.width / s.frames);
      const list = [];
      for (let i = 0; i < s.frames; i++) {
        const c = document.createElement("canvas");
        if (!c.getContext) return;
        c.width = fw;
        c.height = sheet.height;
        c.getContext("2d").drawImage(sheet, i * fw, 0, fw, sheet.height, 0, 0, fw, sheet.height);
        c.loaded = true;
        list.push(c);
      }
      SKIN_FRAMES[s.id] = list;
    } catch (e) {}
  };
});
// fotogramma del momento: segue il tempo della partita (runTime: parte dal rosso a ogni partita,
// si ferma in pausa, nel conto alla rovescia e nella caduta; non usa numeri casuali)
function rainbowIndex() {
  return Math.floor(Math.max(0, runTime) / RAINBOW_SEC) % RAINBOW.length;
}

function drawSprite(img, x, y, w, h, fallbackColor) {
  if (img.loaded) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(x, y, w, h);
  }
}
function drawSpriteFx(img, x, y, w, h, fallbackColor, sx = 1, sy = 1, rot = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.scale(sx, sy);
  drawSprite(img, -w / 2, -h / 2, w, h, fallbackColor);
  ctx.restore();
}
function setGlow(color, blur) {
  if (lowFx) return;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}
function drawGlint(x, y, r) {
  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

// ---- SKIN ----
function skinUnlocked(s) {
  return UNLOCK_ALL || stats.coins >= s.need;
}
function currentSkin() {
  const s = SKINS.find((k) => k.id === settings.skin);
  return s && skinUnlocked(s) ? s : SKINS[0];
}
function skinImg() {
  const id = currentSkin().id;
  const fr = SKIN_FRAMES[id]; // [v1.9.3] Rainbow
  if (fr && fr.length) return fr[rainbowIndex() % fr.length];
  return SKIN_IMG[id];
}
function selectSkin(id) {
  const s = SKINS.find((k) => k.id === id);
  if (!s || !skinUnlocked(s)) return;
  settings.skin = id;
  saveSettings();
  renderSkins();
}
function checkSkinUnlocks() {
  if (mode === "practice") return; // [v1.9.1]
  for (const s of SKINS) {
    if (s.need > 0 && stats.coins >= s.need && !stats.skinSeen[s.id]) {
      stats.skinSeen[s.id] = true;
      runSkins.push(s.id);
      toasts.push({ text: t("skin_unlocked") + ": " + t("skin_" + s.id), life: 3.2 });
      SFX.power();
      saveStats();
    }
  }
}
function renderSkins() {
  el.skinTotal.textContent = t("skins_total") + ": " + stats.coins;
  const box = el.skinList;
  box.textContent = "";
  const cur = currentSkin().id;
  for (const s of SKINS) {
    const open = skinUnlocked(s);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "skin-card" + (s.id === cur ? " selected" : "") + (open ? "" : " locked");

    let img;
    if (s.frames) {
      // [v1.9.3] Rainbow: anteprima animata con la striscia come sfondo (CSS, un colore al secondo)
      img = document.createElement("span");
      img.className = "skin-rainbow";
    } else {
      img = document.createElement("img");
      img.src = s.file;
      img.alt = "";
      img.onerror = () => {
        img.style.visibility = "hidden";
      };
    }

    const info = document.createElement("div");
    info.className = "skin-info";
    const name = document.createElement("span");
    name.className = "skin-name";
    name.textContent = t("skin_" + s.id);
    const st = document.createElement("span");
    st.className = "skin-state";
    st.textContent =
      s.id === cur
        ? t("skin_selected")
        : open
          ? t("skin_select")
          : t("skin_locked") + ": " + Math.min(stats.coins, s.need) + " / " + s.need;
    info.append(name, st);

    card.append(img, info);
    card.addEventListener("click", () => {
      unlockAudio();
      if (!open) return;
      SFX.click();
      selectSkin(s.id);
    });
    box.appendChild(card);
  }
}

// ---- EFFETTI SONORI (generati dal codice) ----
let audioCtx = null;
let audioUnlocked = false;
function unlockAudio() {
  audioUnlocked = true;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function beep(freq, duration, type = "square", volume = 0.08) {
  if (!soundOn || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume * settings.sfx, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}
// [v1.7.0] rumore filtrato (vento, frantumazione)
function noiseBurst(duration, volume, cutoff) {
  if (!soundOn || !audioCtx) return;
  const len = Math.floor(audioCtx.sampleRate * duration);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = audioCtx.createGain();
  gain.gain.value = volume * settings.sfx;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();
}
const SFX = {
  click: () => beep(520, 0.06),
  collect: (pitch = 1) => beep(880 * pitch, 0.1),
  hit: () => beep(140, 0.3, "sawtooth", 0.12),
  gameover: () => {
    beep(300, 0.2, "triangle");
    setTimeout(() => beep(150, 0.5, "triangle"), 200);
  },
  tick: () => beep(440, 0.08),
  go: () => beep(880, 0.25, "square", 0.1),
  record: () => {
    beep(660, 0.12);
    setTimeout(() => beep(880, 0.12), 120);
    setTimeout(() => beep(1320, 0.3), 240);
  },
  gold: () => {
    beep(1175, 0.08);
    setTimeout(() => beep(1568, 0.14), 70);
  },
  power: () => {
    beep(660, 0.1, "triangle");
    setTimeout(() => beep(990, 0.16, "triangle"), 90);
  },
  shieldBreak: () => beep(240, 0.2, "triangle", 0.12),
  warning: () => {
    beep(600, 0.15, "sawtooth", 0.06);
    setTimeout(() => beep(800, 0.15, "sawtooth", 0.06), 180);
  },
  // [v1.7.0]
  graze: (chain = 1) => beep(1200 + chain * 150, 0.07, "triangle", 0.09),
  // [v1.9.1] Perfect Dodge (solo Allenamento)
  perfect: () => {
    beep(1568, 0.06, "triangle", 0.1);
    setTimeout(() => beep(2093, 0.12, "triangle", 0.1), 60);
  },
  fever: () => {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => beep(f, 0.14, "square", 0.09), i * 70)
    );
  },
  feverEnd: () => beep(330, 0.25, "triangle", 0.08),
  expire: () => beep(520, 0.09, "triangle", 0.05), // [v1.8.3] bonus in scadenza
  dash: () => noiseBurst(0.12, 0.12, 2400), // [v1.9.2]
  wind: () => noiseBurst(1.1, 0.18, 600),
  shatter: () => {
    noiseBurst(0.35, 0.22, 2500);
    beep(180, 0.25, "sawtooth", 0.1);
  }
};

// ---- MUSICA DI SOTTOFONDO (file in Assets/) ----
function makeMusic(src, loop = true) {
  const a = new Audio(src);
  a.loop = loop;
  a.volume = CONFIG.musicVolume;
  a.failed = false;
  a.addEventListener("error", () => {
    a.failed = true;
    console.warn("Musica non caricata: " + src);
    if (GAME_TRACKS.includes(a)) nextGameTrack(a); // [v1.9.1] si passa all'altra traccia
  });
  if (!loop) a.addEventListener("ended", () => nextGameTrack(a)); // [v1.9.1]
  return a;
}
// [v1.9.1] due tracce di gioco in alternanza: prima, seconda, di nuovo prima e così via
const GAME_TRACKS = [
  makeMusic("Assets/music_game.mp3", false),
  makeMusic("Assets/music_game2.mp3", false)
];
let gameTrack = 0;
function nextGameTrack(from) {
  if (from !== GAME_TRACKS[gameTrack]) return; // evento di una traccia non più attiva
  const next = (gameTrack + 1) % GAME_TRACKS.length;
  if (!GAME_TRACKS[next].failed) gameTrack = next; // se l'altra manca, si ripete la stessa
  GAME_TRACKS[gameTrack].currentTime = 0;
}
function restartGameMusic() {
  for (const m of GAME_TRACKS) {
    if (!m.paused) m.pause();
    m.currentTime = 0;
  }
  gameTrack = GAME_TRACKS[0].failed && !GAME_TRACKS[1].failed ? 1 : 0;
}
const MUSIC = {
  menu: makeMusic("Assets/music_menu.mp3"),
  get game() {
    return GAME_TRACKS[gameTrack]; // traccia di gioco attuale
  }
};
function syncMusic() {
  let wanted = null;
  if (soundOn && audioUnlocked) {
    if (
      state === "menu" ||
      state === "skins" ||
      state === "howto" ||
      state === "stats" ||
      state === "settings" ||
      state === "progress" || // [audit] anche Progressi ha la musica del menu
      state === "welcome" || // [v1.7.2]
      state === "codex" ||
      state === "access" ||
      state === "data" ||
      state === "social" || // [v1.9.3]
      state === "practice" // [v1.9.1]
    )
      wanted = MUSIC.menu;
    else if (state === "countdown" || state === "playing") wanted = MUSIC.game;
  }
  for (const m of [MUSIC.menu, ...GAME_TRACKS]) {
    if (m === wanted) {
      if (m.paused && !m.failed) m.play().catch(() => {});
    } else if (!m.paused) {
      m.pause();
    }
  }
}
// [v1.7.0] la velocità della musica dipende dallo stage e dalla frenesia
function applyMusicRate() {
  const rate =
    Math.min(CONFIG.musicRateMax, 1 + stage * 0.04) + (feverActive() ? CONFIG.feverMusicRate : 0);
  for (const m of GAME_TRACKS) m.playbackRate = rate; // [v1.9.1] stessa velocità per le due tracce
}
function applyVolumes() {
  MUSIC.menu.volume = settings.music;
  for (const m of GAME_TRACKS) m.volume = settings.music; // [v1.9.1]
  volMusic.forEach((s) => {
    s.value = Math.round(settings.music * 100);
  });
  volSfx.forEach((s) => {
    s.value = Math.round(settings.sfx * 100);
  });
}
volMusic.forEach((s) => {
  s.addEventListener("input", () => {
    settings.music = s.value / 100;
    applyVolumes();
    saveSettings();
  });
});
volSfx.forEach((s) => {
  s.addEventListener("input", () => {
    settings.sfx = s.value / 100;
    applyVolumes();
    saveSettings();
  });
  s.addEventListener("change", () => {
    unlockAudio();
    SFX.click();
  });
});
applyVolumes();

// ---- SFONDI A TEMA ----
const STALACTITES = Array.from({ length: 9 }, (_, i) => ({
  x: i * 56 + Math.random() * 20,
  w: 24 + Math.random() * 22,
  h: 30 + Math.random() * 60
}));
const STARS = Array.from({ length: 40 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  r: 1 + Math.random() * 1.5,
  p: Math.random() * 6.28
}));
const RAIN = Array.from({ length: 45 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 500 + Math.random() * 300,
  l: 10 + Math.random() * 12
}));
// [v1.9.2] Fuoco: braci che salgono; Ghiaccio: neve che scende e ghiaccioli in alto
const EMBERS = Array.from({ length: 34 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 40 + Math.random() * 70,
  r: 1.5 + Math.random() * 2,
  p: Math.random() * 6.28
}));
const SNOW = Array.from({ length: 40 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 35 + Math.random() * 45,
  r: 1 + Math.random() * 2,
  p: Math.random() * 6.28
}));
const ICICLES = Array.from({ length: 12 }, (_, i) => ({
  x: i * 41 + Math.random() * 14,
  w: 12 + Math.random() * 14,
  h: 24 + Math.random() * 46
}));
let lavaGrad = null; // creato una volta sola

// [audit] i gradienti non cambiano mai: si creano una volta sola invece che a ogni frame
const THEME_GRADS = [];
function themeGradient(idx) {
  if (THEME_GRADS[idx]) return THEME_GRADS[idx];
  const g = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  if (idx === 0) {
    g.addColorStop(0, "#10002b");
    g.addColorStop(0.55, "#240046");
    g.addColorStop(1, "#3c096c");
  } else if (idx === 1) {
    g.addColorStop(0, "#03045e");
    g.addColorStop(0.6, "#10002b");
    g.addColorStop(1, "#240046");
  } else if (idx === 2) {
    g.addColorStop(0, "#1b1b2f");
    g.addColorStop(0.6, "#2d2a4a");
    g.addColorStop(1, "#3a3358");
  } else if (idx === 3) {
    // [v1.9.2] Fuoco: brace scura in alto, rosso-arancio verso il basso
    g.addColorStop(0, "#1a0005");
    g.addColorStop(0.55, "#3d0710");
    g.addColorStop(1, "#6a1a08");
  } else {
    // [v1.9.2] Ghiaccio: blu notte in alto, azzurro freddo verso il basso
    g.addColorStop(0, "#020b26");
    g.addColorStop(0.6, "#0b2a4a");
    g.addColorStop(1, "#1d4f6e");
  }
  THEME_GRADS[idx] = g;
  return g;
}

function drawTheme(idx, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = themeGradient(idx);
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  if (idx === 0) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    for (const s of STALACTITES) {
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x + s.w, 0);
      ctx.lineTo(s.x + s.w / 2, s.h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (idx === 1) {
    ctx.fillStyle = "#fff";
    for (const s of STARS) {
      ctx.globalAlpha = alpha * (0.4 + 0.6 * Math.abs(Math.sin(gameTime * 1.5 + s.p)));
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#f1e9c6";
    ctx.beginPath();
    ctx.arc(400, 90, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#03045e";
    ctx.beginPath();
    ctx.arc(412, 82, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (idx === 2) {
    ctx.strokeStyle = "rgba(180, 200, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const tilt = windCur * 0.04; // [v1.7.0] la pioggia si inclina con il vento
    for (const r of RAIN) {
      const y = (r.y + gameTime * r.s) % (FIELD_H + 20);
      ctx.moveTo(r.x, y);
      ctx.lineTo(r.x - 3 + tilt, y + r.l);
    }
    ctx.stroke();
    if (!REDUCED && Math.sin(gameTime * 0.9) * Math.sin(gameTime * 2.3) > 0.93) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    }
  } else if (idx === 3) {
    // [v1.9.2] Fuoco: bagliore di lava sul fondo e braci che salgono (solo scenario, nessuna regola)
    if (!lavaGrad) {
      lavaGrad = ctx.createLinearGradient(0, FIELD_H * 0.7, 0, FIELD_H);
      lavaGrad.addColorStop(0, "rgba(255, 90, 20, 0)");
      lavaGrad.addColorStop(1, "rgba(255, 110, 30, 0.28)");
    }
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(0, FIELD_H * 0.7, FIELD_W, FIELD_H * 0.3);
    for (const e of EMBERS) {
      const y = FIELD_H - ((FIELD_H - e.y + gameTime * e.s) % (FIELD_H + 20));
      const x = e.x + (REDUCED ? 0 : Math.sin(gameTime * 1.3 + e.p) * 8);
      ctx.globalAlpha = alpha * (0.35 + 0.45 * Math.abs(Math.sin(gameTime * 2 + e.p)));
      ctx.fillStyle = e.r > 2.6 ? "#ffd166" : "#ff6b35";
      ctx.fillRect(x, y, e.r, e.r);
    }
    ctx.globalAlpha = alpha;
  } else {
    // [v1.9.2] Ghiaccio: ghiaccioli in alto, neve che scende piano, brina sul fondo (solo scenario)
    ctx.fillStyle = "rgba(200, 235, 255, 0.14)";
    for (const s of ICICLES) {
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x + s.w, 0);
      ctx.lineTo(s.x + s.w / 2, s.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#e8f7ff";
    for (const f of SNOW) {
      const y = (f.y + gameTime * f.s) % (FIELD_H + 10);
      const x = f.x + (REDUCED ? 0 : Math.sin(gameTime * 0.8 + f.p) * 12);
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillRect(x, y, f.r, f.r);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(220, 245, 255, 0.07)";
    ctx.fillRect(0, FIELD_H - 26, FIELD_W, 26);
  }
  if (neonOn()) drawNeonFloor(idx, alpha); // [v1.9.0]
  ctx.restore();
}
// [v1.9.0] pavimento al neon: griglia in prospettiva, ferma e molto tenue, nel quinto basso del campo.
// Un colore per ambiente. Non si muove e resta sotto oggetti, segni a terra e personaggio.
const NEON_FLOOR = [
  "rgba(247, 37, 133, ",
  "rgba(76, 201, 240, ",
  "rgba(157, 78, 221, ",
  "rgba(255, 120, 40, ", // [v1.9.2] Fuoco
  "rgba(160, 230, 255, " // [v1.9.2] Ghiaccio
];
function drawNeonFloor(idx, alpha) {
  const top = FIELD_H * 0.8;
  const col = NEON_FLOOR[idx] || NEON_FLOOR[0];
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = col + "0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -6; i <= 6; i++) {
    ctx.moveTo(FIELD_W / 2 + i * 22, top);
    ctx.lineTo(FIELD_W / 2 + i * 90, FIELD_H);
  }
  for (let k = 1; k <= 5; k++) {
    const y = top + (FIELD_H - top) * Math.pow(k / 5, 1.8);
    ctx.moveTo(0, y);
    ctx.lineTo(FIELD_W, y);
  }
  ctx.stroke();
  ctx.strokeStyle = col + "0.35)"; // orizzonte
  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.lineTo(FIELD_W, top);
  ctx.stroke();
}
function drawBackground() {
  if (themeFade < 1) drawTheme(prevTheme, 1);
  drawTheme(theme, themeFade);
}

// ---- FRENESIA, AMBIENTI E DIFFICOLTÀ ----
function feverActive() {
  return feverTimer > 0;
}
function fxEnabled() {
  return settings.biomeFx || mode === "daily";
}
function biomeActive() {
  return fxEnabled() && mode !== "zen";
}

function progress() {
  return coinsCaught * (mode === "zen" ? CONFIG.zenRamp : 1);
}
// [v1.8.2] stage parte da zero. Le soglie della curva sono i numeri visibili.
function fairPlayMode() {
  return mode === "classic" || mode === "daily" || mode === "practice"; // [v1.9.1] l'Allenamento segue la curva Classic
}
function stageRamp(first, last) {
  return Math.max(0, Math.min(1, (stage + 1 - first) / (last - first)));
}
function batHitboxNow() {
  if (!fairPlayMode())
    return stage < CONFIG.batHitboxEarlyStages ? CONFIG.batHitboxEarly : CONFIG.batHitbox;
  const t = stageRamp(CONFIG.batHitboxEarlyStages, CONFIG.fullPressureStage);
  return CONFIG.batHitboxEarly + (CONFIG.batHitbox - CONFIG.batHitboxEarly) * t;
}
function currentPlayerSpeed() {
  return Math.min(CONFIG.playerSpeed + progress() * CONFIG.playerSpeedGain, CONFIG.playerSpeedMax);
}
// [v1.7.0] la caduta accelera meno dopo le prime 60 monete
function currentFall() {
  const p = progress();
  return (
    CONFIG.itemSpeed +
    Math.min(p, CONFIG.fallGainFrom) * CONFIG.itemSpeedGain +
    Math.max(0, p - CONFIG.fallGainFrom) * CONFIG.fallGainLate
  );
}
// [v1.7.0] gli oggetti arrivano sempre più spesso (e più spesso in Frenesia)
function currentSpawnInterval() {
  let i = Math.max(CONFIG.spawnMin, CONFIG.spawnInterval - progress() * CONFIG.spawnRamp);
  if (feverActive()) i *= CONFIG.feverSpawnMul;
  if (fairPlayMode()) i += CONFIG.openingDelay * Math.max(0, 1 - progress() / 40);
  return i;
}
// [v1.7.0] partenza morbida: pochi pipistrelli all'inizio, poi la pressione sale
function effBadChance() {
  if (mode === "zen" || calmTimer > 0) return 0;
  let b = Math.min(CONFIG.badMax, CONFIG.badStart + progress() * CONFIG.badRamp);
  if (stage >= 5) {
    const t = fairPlayMode() ? stageRamp(6, CONFIG.fullPressureStage) : 1;
    b = CONFIG.badTransition + (CONFIG.badLate - CONFIG.badTransition) * t;
  }
  if (feverActive()) b += CONFIG.feverBadAdd;
  return b;
}
function effGoldChance() {
  let g = mode === "zen" ? CONFIG.zenGoldChance : CONFIG.goldChance;
  if (feverActive()) g = Math.min(0.5, g * CONFIG.feverGoldMul);
  return g;
}
function comboMultiplier() {
  return Math.min(CONFIG.comboMax, 1 + Math.floor(streak / CONFIG.comboStep));
}
function scoreMult() {
  return comboMultiplier() * (feverActive() ? CONFIG.feverMult : 1);
}

function addFever(amount) {
  if (feverActive() || mode === "practice") return; // [v1.9.1] niente Frenesia in Allenamento
  feverMeter = Math.min(1, feverMeter + amount);
  if (feverMeter >= 1) startFever();
}
function startFever() {
  feverTimer = CONFIG.feverTime;
  feverMeter = 1;
  hudWarned.fever = false; // [v1.8.3]
  feverFlash = 0.7; // [v1.8.0] era 1 s: la scritta copre il campo per meno tempo
  punch = Math.max(punch, 0.6);
  hitStop = Math.max(hitStop, CONFIG.hitStopFever);
  stats.fevers++;
  run.fevers++;
  SFX.fever();
  applyMusicRate();
  vibrate([40, 40, 40]); // [v1.7.2]
  codexSeen("fever");
  checkAch();
}

// [v1.7.0] near-miss: un pipistrello è passato vicinissimo senza toccarti
// [v1.9.1] perfect: lo sfioro è anche un Perfect Dodge (stessi punti, cambiano solo scritta e suono)
function registerGraze(perfect) {
  grazeChain = grazeTimer > 0 ? grazeChain + 1 : 1;
  grazeTimer = CONFIG.grazeChainTime;
  const pts =
    (CONFIG.grazePoints + Math.min(grazeChain - 1, CONFIG.grazeChainMax)) *
    (feverActive() ? CONFIG.feverMult : 1);
  score += pts;
  run.grazes++;
  if (mode !== "practice") {
    // [v1.9.1] l'Allenamento non tocca le statistiche
    stats.grazes++;
    stats.bestRunGrazes = Math.max(stats.bestRunGrazes, run.grazes);
  }
  addFever(CONFIG.grazeFever);
  if (mode === "time") timeLeft = Math.min(CONFIG.timeCap, timeLeft + CONFIG.grazeTimeBonus);
  const cx = player.x + player.w / 2;
  if (perfect) {
    perfectRun++;
    popup(cx, player.y - 8, t("perfect") + " +" + pts, "#ffffff");
    rings.push({ x: cx, y: player.y + player.h / 2, r: 18, life: 0.45, max: 0.45 });
    SFX.perfect();
  } else {
    popup(cx, player.y - 8, t("close") + " +" + pts, "#7df9ff");
    rings.push({ x: cx, y: player.y + player.h / 2, r: 14, life: 0.35, max: 0.35 });
    SFX.graze(Math.min(grazeChain, 4));
  }
  codexSeen("graze"); // [v1.7.2]
  checkAch();
}

// [v1.7.0] vento nella Tempesta
function windStrength() {
  return CONFIG.windBase + Math.min(stage, 8) * CONFIG.windPerStage;
}
function updateWind(dt) {
  const active = biomeActive() && theme === 2 && themeFade > 0.5;
  if (!active) {
    windState = "idle";
    windTarget = 0;
    windTimer = Math.max(windTimer, 3);
  } else if (windState === "idle") {
    if (wavePending || calmTimer > 0) windTimer = Math.max(windTimer, 1);
    windTimer -= dt;
    if (windTimer <= 0) {
      useRng(300000 + gustIndex);
      windDir = rnd() < 0.5 ? -1 : 1;
      windState = "warn";
      windT = CONFIG.windWarn;
      SFX.wind();
    }
  } else if (windState === "warn") {
    windT -= dt;
    if (windT <= 0) {
      windState = "gust";
      windT = CONFIG.windTime;
      windTarget = windDir * windStrength();
      codexSeen("wind"); // [v1.7.2]
    }
  } else if (windState === "gust") {
    windT -= dt;
    if (windT <= 0) {
      windState = "idle";
      windTarget = 0;
      useRng(310000 + gustIndex);
      windTimer = CONFIG.windEveryMin + rnd() * (CONFIG.windEveryMax - CONFIG.windEveryMin);
      gustIndex++;
    }
  }
  windCur += (windTarget - windCur) * (1 - Math.exp(-6 * dt));
}

// ---- AZIONI ----
function resetGame() {
  score = 0;
  lives = CONFIG.lives;
  player = {
    x: FIELD_W / 2 - CONFIG.playerW / 2,
    y: FIELD_H - CONFIG.playerH - 10,
    w: CONFIG.playerW,
    h: CONFIG.playerH,
    lean: 0,
    vx: 0,
    pop: 0
  };
  items = [];
  spawnTimer = 0;
  targetX = null;
  newRecord = false;
  particles = [];
  popups = [];
  toasts = [];
  shake = 0;
  flash = 0;
  streak = 0;
  goFlash = 0;
  coinsCaught = 0;
  stage = 0;
  shield = false;
  magnetTimer = 0;
  slowTimer = 0;
  wavePending = false;
  waveTimer = 0;
  bannerTimer = 0;
  theme = 0;
  prevTheme = 0;
  themeFade = 1;
  timeLeft = mode === "time" ? CONFIG.timeAttackTime : mode === "zen" ? CONFIG.zenTime : 0;
  invuln = 0;
  runTime = 0;
  spawnIndex = 0;
  playerHidden = false;
  run = {
    coins: 0,
    gold: 0,
    powerups: 0,
    shieldSaves: 0,
    grazes: 0,
    fevers: 0,
    bestStreak: 0, // [v1.7.1] combo massima della partita
    ended: false
  };
  runUnlocked = [];
  runSkins = [];
  displayScore = 0;
  slowCur = 1;
  dustTimer = 0;
  // [v1.7.0]
  feverMeter = 0;
  feverTimer = 0;
  feverFlash = 0;
  grazeChain = 0;
  grazeTimer = 0;
  calmTimer = 0;
  wavePlan = null;
  windState = "idle";
  windDir = 1;
  windT = 0;
  windTimer = 6;
  windCur = 0;
  windTarget = 0;
  gustIndex = 0;
  nightAmt = 0;
  hitStop = 0;
  punch = 0;
  shards = [];
  rings = [];
  hudWarned = {}; // [v1.8.3]
  perfectRun = 0; // [v1.9.1]
  resetDash(); // [v1.9.2]
}
function startGame() {
  mode = selectedMode;
  dailyKey = todayKey();
  dailySeed = hashString("ctc-" + dailyKey);
  resetGame();
  restartGameMusic(); // [v1.9.1] ogni partita riparte dalla prima traccia
  applyMusicRate();
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
  codexSeen("biome_0"); // [v1.7.2] la prima zona è sempre la Grotta
}
// [v1.7.0] il personaggio si frantuma in 9 pezzi
function makeShards() {
  const img = skinImg();
  const cols = 3,
    rows = 3;
  const w = player.w / cols,
    h = player.h / rows;
  shards = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = (Math.random() - 0.5) * 2.2 - Math.PI / 2;
      const s = 120 + Math.random() * 260;
      shards.push({
        x: player.x + c * w,
        y: player.y + r * h,
        w,
        h,
        sx: img.loaded ? (c * img.width) / cols : 0,
        sy: img.loaded ? (r * img.height) / rows : 0,
        sw: img.loaded ? img.width / cols : 0,
        sh: img.loaded ? img.height / rows : 0,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        rot: 0,
        vr: (Math.random() - 0.5) * 10,
        img
      });
    }
  }
}
function updateShards(dt) {
  for (const s of shards) {
    s.vy += 700 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.vr * dt;
  }
}
function drawShards() {
  for (const s of shards) {
    ctx.save();
    ctx.translate(s.x + s.w / 2, s.y + s.h / 2);
    ctx.rotate(s.rot);
    if (s.img.loaded) ctx.drawImage(s.img, s.sx, s.sy, s.sw, s.sh, -s.w / 2, -s.h / 2, s.w, s.h);
    else {
      ctx.fillStyle = "#4cc9f0";
      ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
    }
    ctx.restore();
  }
}

function endRun(reason) {
  state = "dying";
  if (reason === "time") {
    dyingTimer = 0.9;
    playerHidden = false;
    wavePending = false;
    bannerText = t("times_up");
    bannerTimer = 1.1;
    SFX.warning();
  } else {
    dyingTimer = CONFIG.dyingTime;
    playerHidden = true;
    shake = 14;
    flash = 1;
    punch = 1;
    hitStop = CONFIG.hitStopDeath;
    vibrate(200); // [v1.7.2]
    makeShards();
    burst(player.x + player.w / 2, player.y + player.h / 2, "#4cc9f0", 30, 220);
    SFX.shatter();
  }
}
function finishGame() {
  if (mode === "practice") return finishPractice(); // [v1.9.1] niente record, XP, missioni
  state = "gameover";
  run.ended = true;
  stats.games++;
  stats.playTime += runTime;
  stats.bestStage = Math.max(stats.bestStage, stage + 1);
  const prev = mode === "daily" ? stats.daily[dailyKey] || 0 : stats.best[mode] || 0;
  newRecord = score > prev;
  if (newRecord) {
    if (mode === "daily") stats.daily[dailyKey] = score;
    else stats.best[mode] = score;
  }
  const prog = progressHook("finish") || {}; // [v1.7.1] XP, missioni, storico
  checkAch();
  saveStats();
  if (newRecord || prog.levelUp) SFX.record();
  else SFX.gameover();
}
function goTo(s) {
  state = s;
}
function goToMenu() {
  state = "menu";
}
function refreshSoundButton() {
  el.soundBtn.textContent = t(soundOn ? "sound_on" : "sound_off");
}
function refreshFxButton() {
  el.fxBtn.textContent = t(settings.biomeFx ? "fx_on" : "fx_off");
}
function toggleSound() {
  soundOn = !soundOn;
  settings.sound = soundOn;
  saveSettings();
  refreshSoundButton();
}
function clearMovement() {
  for (const key of Object.keys(keys)) delete keys[key];
  dash.want = false; // [v1.9.2] una richiesta di scatto non sopravvive a pausa o perdita di focus
  targetX = null;
  player.vx = 0;
}
const RANGE_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"];
function togglePause() {
  clearMovement();
  if (state === "playing" || state === "countdown") state = "paused";
  else if (state === "paused") {
    state = countdown > 0 ? "countdown" : "playing";
    // [v1.8.1] alla ripresa il focus lascia i comandi della pausa (es. il volume)
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "BUTTON")) active.blur?.();
  }
}
function pauseOnFocusLoss() {
  if (state === "playing" || state === "countdown") togglePause();
  else clearMovement();
}
// [v1.8.0] schermo intero: browser su PC e Android, exe. iPhone non lo permette alle pagine
// (lì il pulsante non compare); dentro un iframe solo se la pagina lo consente (Itch.io).
const FS_OK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
function lockPortrait() {
  try {
    if (IS_TOUCH && screen.orientation && screen.orientation.lock)
      screen.orientation.lock("portrait").catch(() => {});
  } catch (e) {}
}
function enterFullscreen() {
  const root = document.documentElement;
  const req = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!FS_OK || !req || isFullscreen()) return;
  try {
    const p = req.call(root, { navigationUI: "hide" });
    if (p && p.then) p.then(lockPortrait).catch(() => {});
  } catch (e) {}
}
function toggleFullscreen() {
  if (!isFullscreen()) {
    enterFullscreen();
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) {
      try {
        const p = exit.call(document);
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    }
  }
}
function activatePowerup(kind) {
  if (kind === "shield") shield = true;
  if (kind === "magnet") magnetTimer = CONFIG.magnetTime;
  if (kind === "slow") slowTimer = CONFIG.slowTime;
  hudWarned[kind] = false; // [v1.8.3] nuova durata: l'avviso di scadenza può suonare di nuovo
  SFX.power();
  codexSeen(kind); // [v1.7.2]
}

// ---- [v1.7.0] ONDATE DISEGNATE A MANO ----
// Ogni schema è una lista di righe; ogni riga elenca le colonne (0-5) occupate da pipistrelli.
function buildWall() {
  const gap = Math.floor(rnd() * 6);
  return { rows: [{ bats: [0, 1, 2, 3, 4, 5].filter((c) => c !== gap) }] };
}
function corridorRow(s, w) {
  const bats = [];
  for (let c = 0; c < 6; c++) if (Math.abs(c - s) > w) bats.push(c);
  return { bats };
}
function buildStairs(tier) {
  const narrow = tier >= 2 && (!fairPlayMode() || stage + 1 >= CONFIG.narrowStairsStage);
  const w = narrow ? 0 : 1; // corridoio largo 3 celle, poi stretto 1
  const dir = rnd() < 0.5 ? 1 : -1;
  let s = dir === 1 ? 0 : 5;
  const rows = [];
  for (let r = 0; r < 5; r++) {
    rows.push(corridorRow(s, w));
    s += dir;
  }
  return { rows };
}
function buildArrow() {
  return {
    rows: [{ bats: [2, 3] }, { bats: [1, 4] }, { bats: [0, 5] }],
    bonus: [
      { row: 1, col: 2 },
      { row: 1, col: 3 },
      { row: 2, col: 2 },
      { row: 2, col: 3 }
    ]
  };
}
function buildSnake() {
  const phase = rnd() * Math.PI * 2;
  const rows = [];
  for (let r = 0; r < 7; r++) {
    const head = Math.max(0, Math.min(4, Math.round(2 + 2 * Math.sin(phase + r * 0.9))));
    rows.push({ bats: [head, head + 1] });
  }
  return { rows };
}
function buildPincer() {
  const right = rnd() < 0.5;
  const wins = right
    ? [
        [1, 4],
        [2, 4],
        [3, 4],
        [4, 4]
      ]
    : [
        [1, 4],
        [1, 3],
        [1, 2],
        [1, 1]
      ];
  return {
    rows: wins.map(([l, r]) => ({ bats: [0, 1, 2, 3, 4, 5].filter((c) => c < l || c > r) }))
  };
}
function buildChecker() {
  const flip = rnd() < 0.5 ? 1 : 0;
  const rows = [];
  for (let r = 0; r < 4; r++) {
    const bats = [];
    for (let c = 0; c < 6; c++) if ((c + r + flip) % 2 === 0) bats.push(c);
    rows.push({ bats });
  }
  return { rows };
}
const PATTERNS = {
  wall: { from: 1, build: buildWall },
  stairs: { from: 1, build: buildStairs },
  arrow: { from: 1, build: buildArrow },
  snake: { from: 3, build: buildSnake }, // [v1.8.0] dallo stage 4 (prima dal 3)
  pincer: { from: 3, build: buildPincer },
  checker: { from: 5, fairFrom: 7, build: buildChecker } // stage 6 in Time Attack, 8 in Classic e Daily
};

// Trova un percorso sicuro: una colonna libera per riga, con salti di al massimo una colonna
function choosePath(rows) {
  const layers = [];
  for (let r = 0; r < rows.length; r++) {
    const layer = [];
    for (let c = 0; c < 6; c++) {
      if (rows[r].bats.includes(c)) continue;
      if (r === 0) {
        layer.push({ col: c, from: -1 });
      } else {
        const preds = [];
        layers[r - 1].forEach((n, i) => {
          if (Math.abs(n.col - c) <= 1) preds.push(i);
        });
        if (preds.length) layer.push({ col: c, from: preds[Math.floor(rnd() * preds.length)] });
      }
    }
    if (!layer.length) return null;
    layers.push(layer);
  }
  let idx = Math.floor(rnd() * layers[layers.length - 1].length);
  const path = [];
  for (let r = layers.length - 1; r >= 0; r--) {
    path[r] = layers[r][idx].col;
    idx = layers[r][idx].from;
  }
  return path;
}
function buildWavePlan() {
  const tier = stage >= 4 ? 2 : stage >= 2 ? 1 : 0;
  let pool = Object.keys(PATTERNS).filter((id) => {
    const pattern = PATTERNS[id];
    return stage >= (fairPlayMode() ? pattern.fairFrom ?? pattern.from : pattern.from);
  });
  if (!pool.length) pool = ["wall"];
  let id = pool[Math.floor(rnd() * pool.length)];
  if (FORCE_PATTERN && PATTERNS[FORCE_PATTERN]) id = FORCE_PATTERN;
  if (mode === "practice") id = practice.pattern; // [v1.9.1] ondata scelta in Allenamento

  let built = PATTERNS[id].build(tier);
  const mirror = rnd() < 0.5;
  let rows = mirror ? built.rows.map((r) => ({ bats: r.bats.map((c) => 5 - c) })) : built.rows;
  let bonus = (built.bonus || []).map((b) => ({ row: b.row, col: mirror ? 5 - b.col : b.col }));
  let path = choosePath(rows);
  if (!path) {
    // non dovrebbe succedere: si ripiega sul muro
    if (DEBUG) console.warn("wave fallback: pattern", id, "senza percorso sicuro"); // [audit]
    id = "wall";
    built = buildWall();
    rows = built.rows;
    bonus = [];
    path = choosePath(rows);
  }
  return { id, rows, path, bonus, tier };
}
function waveRowSeconds(plan) {
  const normal = CONFIG.waveRowTime[plan.tier];
  if (!fairPlayMode() || plan.id !== "checker" || plan.tier !== 2) return normal;
  const t = stageRamp(CONFIG.fullPressureStage, CONFIG.checkerFullStage);
  return CONFIG.checkerRowTime + (normal - CONFIG.checkerRowTime) * t;
}
function spawnWave() {
  useRng(200000 + stage);
  const cols = 6;
  const colW = FIELD_W / cols;
  if (mode === "zen") {
    for (let c = 0; c < cols; c++) {
      const kind = rnd() < 0.15 ? "gold" : "coin";
      const size = kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize;
      items.push(makeItem(c * colW + colW / 2 - size / 2, kind));
    }
    return;
  }
  const plan = wavePlan;
  if (!plan) return;
  codexSeen("wave_" + plan.id); // [v1.7.2]
  const rowTime = waveRowSeconds(plan);
  const rowGap = currentFall() * rowTime;

  plan.rows.forEach((row, r) => {
    for (const c of row.bats) {
      const it = makeItem(c * colW + colW / 2 - CONFIG.itemSize / 2, "bat");
      it.y = -CONFIG.itemSize - r * rowGap;
      items.push(it);
    }
  });
  // scia di monete lungo il percorso sicuro: l'ultima è d'oro
  plan.path.forEach((c, r) => {
    const kind = plan.rows.length > 1 && r === plan.path.length - 1 ? "gold" : "coin";
    const size = kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize;
    const it = makeItem(c * colW + colW / 2 - size / 2, kind);
    it.y = -size - r * rowGap;
    items.push(it);
  });
  // monete "da rischio" in zone raggiungibili solo con abilità
  for (const b of plan.bonus) {
    if (plan.path[b.row] === b.col) continue;
    const it = makeItem(b.col * colW + colW / 2 - CONFIG.itemSize / 2, "coin");
    it.y = -CONFIG.itemSize - b.row * rowGap;
    items.push(it);
  }
  calmTimer = CONFIG.calmTime + plan.rows.length * rowTime;
}
function startStage() {
  useRng(100000 + stage);
  prevTheme = theme;
  theme = stage % BIOMES; // [v1.9.2] 5 ambienti: Grotta, Notte, Tempesta, Fuoco, Ghiaccio, poi da capo
  themeFade = 0;
  codexSeen("biome_" + theme); // [v1.7.2]
  if (mode === "zen") {
    wavePlan = null;
    waveGap = Math.floor(rnd() * CONFIG.waveColumns);
  } else {
    wavePlan = buildWavePlan();
    waveGap = wavePlan.path[0];
  }
  waveTimer = fairPlayMode() && stage < 5 ? CONFIG.waveWarningEarly : CONFIG.waveWarning;
  wavePending = true;
  bannerText = t("stage") + " " + (stage + 1);
  bannerTimer = waveTimer + 0.4;
  windTimer = Math.max(windTimer, 4);
  SFX.warning();
  applyMusicRate();
}

// ---- [v1.9.1] ALLENAMENTO ----
// Sessione isolata: un'ondata esistente a uno stage scelto, ripetuta con lo stesso seme.
// Nessuna scrittura su record, XP, missioni, obiettivi, skin, Codex, statistiche o Daily.
function practiceMinStage(id) {
  const p = PATTERNS[id];
  return (p.fairFrom ?? p.from) + 1; // primo stage in cui l'ondata compare in Classic
}
function setPractice(pattern, stageNum, variant) {
  if (PATTERNS[pattern]) practice.pattern = pattern;
  const min = practiceMinStage(practice.pattern);
  const s = Number.isFinite(stageNum) ? Math.round(stageNum) : practice.stage;
  practice.stage = Math.max(min, Math.min(CONFIG.practiceStageMax, s));
  if (Number.isFinite(variant)) practice.variant = Math.max(1, Math.round(variant));
  renderPractice();
}
function startPractice() {
  mode = "practice";
  practiceSeed = hashString(
    "ctc-practice-" + practice.pattern + "-" + practice.stage + "-" + practice.variant
  );
  resetGame();
  stage = practice.stage - 1;
  coinsCaught = stage * CONFIG.stageSize; // stessa velocità e caduta dello stage in Classic
  theme = prevTheme = stage % BIOMES;
  practice.clears = 0;
  practice.perfect = 0;
  practice.wave = 0;
  practice.live = false;
  practice.next = 0;
  restartGameMusic();
  applyMusicRate();
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
}
function practiceWave() {
  practice.wave++;
  practice.live = true;
  startStage(); // stesso seme per ogni ripetizione: stessa ondata
}
function updatePractice(dt) {
  if (practice.live) {
    if (!wavePending && !items.some((it) => it.bad)) {
      practice.live = false;
      practice.clears++;
      practice.next = CONFIG.practiceGap;
      popup(FIELD_W / 2, 250, t("pr_clear"), NEON.gold);
      SFX.gold();
    }
  } else if (practice.next > 0) {
    practice.next -= dt;
    if (practice.next <= 0) practiceWave();
  }
}
function registerPerfectDodge() {
  perfectRun++;
  if (mode === "practice") practice.perfect++;
  const cx = player.x + player.w / 2;
  // due pipistrelli insieme: una sola scritta "x2"
  const last = popups.find((p) => p.group === "perfect" && p.max - p.life < HUD.groupWindow);
  if (last) {
    last.hits++;
    last.text = t("perfect") + " x" + last.hits;
    last.life = last.max;
  } else {
    popups.push({
      x: cx,
      y: player.y - 26,
      text: t("perfect"),
      color: "#ffffff",
      life: 0.9,
      max: 0.9,
      group: "perfect",
      hits: 1
    });
  }
  rings.push({ x: cx, y: player.y + player.h / 2, r: 18, life: 0.45, max: 0.45 });
  SFX.perfect();
}
// fine della sessione (colpito o uscita dalla pausa): si torna alla scelta dell'ondata
function finishPractice(quit) {
  practice.last = { clears: practice.clears, perfect: practice.perfect, waves: practice.wave };
  practice.live = false;
  state = "practice";
  if (!quit) SFX.gameover();
}
function leavePractice() {
  mode = selectedMode;
  goToMenu();
}
function renderPractice() {
  document
    .querySelectorAll(".pr-wave")
    .forEach((b) => b.classList.toggle("selected", b.dataset.pattern === practice.pattern));
  $("pr-stage").textContent = practice.stage;
  $("pr-seed").textContent = "#" + practice.variant;
  const l = practice.last;
  $("pr-last").textContent = l
    ? t("pr_last").replace("{c}", l.clears).replace("{p}", l.perfect)
    : t("pr_none");
  $("btn-pause-menu").textContent = t(mode === "practice" ? "pr_exit" : "menu");
}

// ---- LINGUA E MENU ----
function refreshModeUI() {
  modeBtns.forEach((b) => b.classList.toggle("selected", b.dataset.mode === selectedMode));
  let d = t("desc_" + selectedMode);
  if (selectedMode === "daily") d += " (" + todayKey() + ")";
  el.modeDesc.textContent = d;
  el.menuRecord.textContent = bestFor(selectedMode);
  progressHook("menu"); // [v1.7.1]
}
function selectMode(m) {
  if (!MODES.includes(m)) return;
  selectedMode = m;
  settings.mode = m;
  saveSettings();
  refreshModeUI();
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((n) => {
    n.textContent = t(n.dataset.i18n);
  });
  langBtns.forEach((b) => b.classList.toggle("selected", b.dataset.lang === lang));
  refreshSoundButton();
  refreshFxButton();
  refreshModeUI();
  if (state === "stats") renderStats();
  if (state === "skins") renderSkins();
  if (state === "progress") progressHook("render"); // [v1.7.1]
}
function setLang(l) {
  lang = l;
  settings.lang = l;
  saveSettings();
  applyLang();
}

// ---- STATISTICHE E OBIETTIVI ----
const ACH = [
  { id: "first_coin", test: () => stats.coins >= 1 },
  { id: "coins_100", test: () => stats.coins >= 100 },
  { id: "coins_500", test: () => stats.coins >= 500 },
  { id: "combo_10", test: () => stats.bestStreak >= 10 },
  { id: "combo_20", test: () => stats.bestStreak >= 20 },
  { id: "gold_3", test: () => run.gold >= 3 },
  { id: "stage_3", test: () => mode !== "zen" && stage >= 2 },
  { id: "shield_save", test: () => run.shieldSaves >= 1 },
  { id: "daily_done", test: () => run.ended && mode === "daily" },
  { id: "time_40", test: () => run.ended && mode === "time" && score >= 40 },
  { id: "all_skins", test: () => SKINS.every((s) => stats.coins >= s.need) },
  // [v1.7.0]
  { id: "graze_25", test: () => stats.grazes >= 25 },
  { id: "graze_run", test: () => run.grazes >= 10 },
  { id: "fever_1", test: () => stats.fevers >= 1 },
  { id: "fever_10", test: () => stats.fevers >= 10 }
];
function unlock(id) {
  if (stats.ach[id]) return;
  stats.ach[id] = true;
  runUnlocked.push(id);
  toasts.push({ text: t("ach_unlocked") + ": " + t("ach_" + id), life: 3.2 });
  SFX.power();
  saveStats();
}
function checkAch() {
  if (mode === "practice") return; // [v1.9.1] nessun obiettivo in Allenamento
  for (const a of ACH) {
    if (!stats.ach[a.id] && a.test()) unlock(a.id);
  }
}
function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? h + "h " + m + "m" : m + "m " + (sec % 60) + "s";
}
function addRow(box, label, value, cls) {
  const r = document.createElement("div");
  r.className = "row" + (cls ? " " + cls : "");
  r.style.setProperty("--i", box.children.length);
  const a = document.createElement("span");
  a.textContent = label;
  r.appendChild(a);
  if (value !== undefined) {
    const b = document.createElement("strong");
    b.textContent = value;
    r.appendChild(b);
  }
  box.appendChild(r);
}
function renderStats() {
  const box = el.statsList;
  box.textContent = "";
  addRow(box, t("st_games"), stats.games);
  addRow(box, t("st_time"), fmtTime(stats.playTime));
  addRow(box, t("st_coins"), stats.coins);
  addRow(box, t("st_gold"), stats.gold);
  addRow(box, t("st_powerups"), stats.powerups);
  addRow(box, t("st_combo"), stats.bestStreak);
  addRow(box, t("st_stage"), stats.bestStage);
  addRow(box, t("st_grazes"), stats.grazes);
  addRow(box, t("st_best_graze"), stats.bestRunGrazes);
  addRow(box, t("st_fevers"), stats.fevers);
  addRow(box, t("st_skins"), SKINS.filter(skinUnlocked).length + "/" + SKINS.length);
  addRow(box, t("st_best_classic"), stats.best.classic);
  addRow(box, t("st_best_daily"), stats.daily[todayKey()] || 0);
  addRow(box, t("st_best_time"), stats.best.time);
  addRow(box, t("st_best_zen"), stats.best.zen);
  const done = ACH.filter((a) => stats.ach[a.id]).length;
  addRow(box, t("st_ach") + " " + done + "/" + ACH.length, undefined, "section");
  for (const a of ACH) {
    const got = !!stats.ach[a.id];
    addRow(
      box,
      (got ? "✓ " : "· ") + t("ach_" + a.id) + " - " + t("achd_" + a.id),
      undefined,
      got ? "" : "locked"
    );
  }
}
function fillGameOver() {
  el.overMode.textContent = t("mode_" + mode) + (mode === "daily" ? " · " + dailyKey : "");
  el.finalScore.textContent = score;
  el.finalRecord.textContent =
    mode === "daily" ? stats.daily[dailyKey] || 0 : stats.best[mode] || 0;
  el.newRecord.classList.toggle("hidden", !newRecord);
  const lines = [];
  if (runUnlocked.length)
    lines.push(t("ach_unlocked") + ": " + runUnlocked.map((id) => t("ach_" + id)).join(", "));
  if (runSkins.length)
    lines.push(t("skin_unlocked") + ": " + runSkins.map((id) => t("skin_" + id)).join(", "));
  progressHook("gameOverLines", lines); // [v1.7.1] XP, livello, missioni
  el.overAch.textContent = lines.join("\n");
  el.overAch.classList.toggle("hidden", lines.length === 0);
}
let resetArmed = false;
let resetTimer = null;
function disarmReset() {
  resetArmed = false;
  clearTimeout(resetTimer);
  el.resetBtn.textContent = t("reset");
}
function resetData() {
  const fresh = defaultStats();
  if (typeof replaceProgress !== "function" || !replaceProgress(fresh)) return;
  stats = fresh;
  refreshModeUI();
}

// ---- EFFETTI VISIVI ----
function burst(x, y, color, n, power = 160) {
  const count = lowFx ? Math.ceil(n / 2) : n;
  const cap = lowFx ? CONFIG.maxParticles / 2 : CONFIG.maxParticles;
  for (let i = 0; i < count && particles.length < cap; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = power * (0.3 + Math.random() * 0.7);
    const life = 0.4 + Math.random() * 0.4;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      life,
      max: life,
      size: 2 + Math.random() * 3,
      color
    });
  }
}
function popup(x, y, text, color) {
  popups.push({ x, y, text, color, life: 0.7, max: 0.7 });
}
// [v1.8.3] raccolte ravvicinate: un solo "+N" che si somma invece di tante scritte sovrapposte.
// Usa solo i dati già calcolati dalla raccolta (valore e posizione): nessun numero casuale.
function collectPopup(x, y, value, gold) {
  const last = popups.find((p) => p.group === "collect" && p.max - p.life < HUD.groupWindow);
  if (last) {
    last.value += value;
    last.hits++;
    last.text = "+" + last.value + " (x" + last.hits + ")";
    if (gold) last.color = "#fff6a8";
    last.x = x;
    last.life = last.max; // resta visibile finché arrivano raccolte
    return last;
  }
  const p = {
    x,
    y,
    text: "+" + value,
    color: gold ? "#fff6a8" : "#ffd60a",
    life: 0.7,
    max: 0.7,
    group: "collect",
    value,
    hits: 1
  };
  popups.push(p);
  return p;
}
// [v1.8.3] fine di un bonus a tempo: scritta breve sopra il personaggio (colore del bonus)
function bonusOver(kind) {
  const color = kind === "fever" ? "#ffb703" : powerColor(kind);
  popup(player.x + player.w / 2, player.y - 30, t(kind) + " " + t("power_over"), color);
}
// [v1.8.3] la scritta (circa 90x20 px attorno a x, y) si sovrappone a un pipistrello in campo?
function popupOverBat(p) {
  for (const it of items) {
    if (!it.bad || it.delay > 0) continue;
    if (it.x < p.x + 45 && it.x + it.size > p.x - 45 && it.y < p.y + 6 && it.y + it.size > p.y - 18)
      return true;
  }
  return false;
}
// [v1.8.3] un bonus a tempo sta per finire (ultimi HUD.expireSec secondi)
function bonusExpiring(kind) {
  const left =
    kind === "magnet" ? magnetTimer : kind === "slow" ? slowTimer : kind === "fever" ? feverTimer : 0;
  return left > 0 && left <= HUD.expireSec;
}
// [v1.8.3] avviso vitale in corso (ondata in arrivo o vento che sta per soffiare):
// ha la precedenza sui messaggi informativi (obiettivi, skin, suggerimenti)
function dangerAlert() {
  if (state !== "playing" && state !== "countdown") return null;
  if (wavePending && mode !== "zen") return "wave";
  if (windState === "warn") return "wind";
  return null;
}
// [v1.8.3] avvisi di scadenza e fine dei bonus: un solo suono per attivazione, rispetta il muto
function updateBonusAlerts() {
  for (const kind of ["magnet", "slow", "fever"]) {
    if (bonusExpiring(kind) && !hudWarned[kind]) {
      hudWarned[kind] = true;
      SFX.expire();
    }
  }
}
// [audit] toglie gli elementi esauriti senza creare un nuovo array (stesso ordine di .filter)
function pruneDead(arr) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i].life > 0) arr[n++] = arr[i];
  arr.length = n;
  return arr;
}
function updateEffects(dt) {
  for (const p of particles) {
    p.vy += (p.g === undefined ? 500 : p.g) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  pruneDead(particles);
  for (const tx of popups) {
    if (!REDUCED) tx.y -= 50 * dt; // [v1.8.3] con "movimento ridotto" la scritta non sale
    tx.life -= dt;
  }
  pruneDead(popups);
  // [v1.8.3] durante un avviso vitale i messaggi informativi aspettano (non scadono e non si vedono)
  if (!dangerAlert()) for (const ts of toasts) ts.life -= dt;
  pruneDead(toasts);
  for (const r of rings) {
    r.life -= dt;
    r.r += 140 * dt;
  }
  pruneDead(rings);
  shake = Math.max(0, shake - 25 * dt);
  flash = Math.max(0, flash - 2.5 * dt);
  goFlash = Math.max(0, goFlash - dt);
  feverFlash = Math.max(0, feverFlash - dt);
  bannerTimer = Math.max(0, bannerTimer - dt);
  themeFade = Math.min(1, themeFade + dt / 1.5);
  punch = Math.max(0, punch - dt * 3);
  nightAmt += ((theme === 1 && biomeActive() ? 1 : 0) - nightAmt) * (1 - Math.exp(-2.5 * dt));
  player.pop = Math.max(0, player.pop - dt * 5);
  displayScore += (score - displayScore) * (1 - Math.exp(-CONFIG.scoreEase * dt));
  if (Math.abs(score - displayScore) < 0.5) displayScore = score;
}
function trackFrame(ms) {
  if (ms > 250) return;
  frameAvg += (ms - frameAvg) * 0.03;
  if (!lowFx && frameAvg > CONFIG.lowFpsMs) lowFx = true;
  else if (lowFx && frameAvg < CONFIG.lowFpsMs * 0.75) lowFx = false;
  // [v1.7.2] impostazione "Qualità": Alta e Bassa scavalcano la scelta automatica
  if (settings.quality === "high") lowFx = false;
  else if (settings.quality === "low") lowFx = true;
  // [v1.9.0] con qualità bassa anche i menu spengono i bagliori (classe fx-low sul body)
  if (lowFx !== lowFxBody && document.body) {
    lowFxBody = lowFx;
    document.body.classList.toggle("fx-low", lowFx);
  }
}
let lowFxBody = false;

// ---- COLLISIONI CON HITBOX RIDOTTE ----
function box(x, y, w, h, scale) {
  const dx = (w * (1 - scale)) / 2;
  const dy = (h * (1 - scale)) / 2;
  return { x: x + dx, y: y + dy, w: w * scale, h: h * scale };
}
function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---- SPAWN EQUO E "CORSIA SICURA" ----
function batBlock(it) {
  const pad = CONFIG.laneMargin + it.amp;
  return [it.baseX - CONFIG.playerW - pad, it.baseX + it.size + pad];
}
function hasSafeLane(cand) {
  const maxX = FIELD_W - CONFIG.playerW;
  const range = currentFall() * CONFIG.laneWindow;
  const blocked = [batBlock(cand)];
  for (const it of items) {
    if (it.bad && Math.abs(it.y + CONFIG.itemSize) <= range) blocked.push(batBlock(it));
  }
  blocked.sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  for (const [start, end] of blocked) {
    if (start - cursor >= CONFIG.safeLaneWidth) return true;
    cursor = Math.max(cursor, end);
  }
  return maxX - cursor >= CONFIG.safeLaneWidth;
}
function freeX(size = CONFIG.itemSize) {
  for (let i = 0; i < 12; i++) {
    const x = rnd() * (FIELD_W - size);
    if (
      items.every((o) => o.y > CONFIG.itemSize * 1.5 || Math.abs(o.x - x) > CONFIG.itemSize * 1.3)
    )
      return x;
  }
  return rnd() * (FIELD_W - size);
}
function makeItem(x, kind) {
  const bad = kind === "bat" || kind === "zig" || kind === "fast";
  const size = kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize;
  const it = {
    kind,
    bad,
    power: kind === "shield" || kind === "magnet" || kind === "slow",
    size,
    x,
    y: -size,
    phase: rnd() * Math.PI * 2,
    age: 0,
    delay: 0,
    baseX: x,
    amp: 0,
    speedMul: 1,
    minGap: Infinity,
    grazed: false // [v1.7.0] per il near-miss
  };
  if (kind === "zig") {
    it.amp = CONFIG.zigAmp;
    it.baseX = Math.min(FIELD_W - size - it.amp, Math.max(it.amp, x));
    it.x = it.baseX;
  }
  if (kind === "fast") {
    it.speedMul = CONFIG.fastMul;
    // [v1.8.0] quando la caduta è rapida l'avviso dura di più: avviso + discesa >= fastWarnTotal
    const travel = (FIELD_H - 20) / (currentFall() * CONFIG.fastMul);
    it.delay = Math.max(CONFIG.fastWarning, CONFIG.fastWarnTotal - travel);
  }
  return it;
}
function pickBatKind() {
  if (stage >= CONFIG.fastFrom && rnd() < CONFIG.fastChance) return "fast";
  if (stage >= CONFIG.zigFrom && rnd() < CONFIG.zigChance) return "zig";
  return "bat";
}
// Il timer di generazione continua a scorrere: niente raffica alla ripresa.
// Le monete del percorso e i pipistrelli dell'ondata vengono creati da spawnWave.
function randomSpawnAllowed() {
  if (!fairPlayMode()) return true;
  if (wavePlan?.id === "checker" && stage + 1 < CONFIG.checkerFullStage) {
    // Nelle prime Scacchiere distingui la scia di monete fino all'ultima fila.
    return !wavePending && calmTimer <= CONFIG.calmTime;
  }
  return !wavePending || stage + 1 >= CONFIG.fullPressureStage;
}
function spawnItem() {
  if (!randomSpawnAllowed()) return;
  useRng(spawnIndex++);
  const rPower = rnd(),
    rBad = rnd(),
    rGold = rnd(),
    rKind = rnd();

  if (
    coinsCaught >= CONFIG.powerupFrom &&
    !items.some((o) => o.power) &&
    rPower < CONFIG.powerupChance
  ) {
    const kinds = mode === "zen" ? ["magnet", "slow"] : ["shield", "magnet", "slow"];
    items.push(makeItem(freeX(CONFIG.itemSize), kinds[Math.floor(rKind * kinds.length)]));
    return;
  }
  if (rBad < effBadChance()) {
    for (let i = 0; i < 12; i++) {
      const cand = makeItem(freeX(CONFIG.itemSize), pickBatKind());
      if (hasSafeLane(cand)) {
        items.push(cand);
        return;
      }
    }
  }
  const kind = rGold < effGoldChance() ? "gold" : "coin";
  items.push(makeItem(freeX(kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize), kind));
}

// ---- PULSANTI HTML ----
function onClick(id, action) {
  const b = $(id);
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    action();
    b.blur();
  });
}
onClick("btn-start", () => {
  if (settings.autoFullscreen && IS_TOUCH) enterFullscreen(); // [v1.8.0] solo dopo un tocco
  startGame();
});
onClick("btn-fullscreen", toggleFullscreen); // [v1.8.0]
onClick("btn-skins", () => goTo("skins"));
onClick("btn-howto", () => goTo("howto"));
onClick("btn-stats", () => goTo("stats"));
onClick("btn-settings", () => goTo("settings"));
onClick("btn-progress", () => goTo("progress")); // [v1.7.1]
onClick("btn-progress-back", goToMenu);
// [v1.7.2] schermate aperte da Impostazioni (il contenuto è in options.js)
onClick("btn-access", () => goTo("access"));
onClick("btn-data", () => goTo("data"));
onClick("btn-access-back", () => goTo("settings"));
onClick("btn-data-back", () => goTo("settings"));
onClick("btn-social", () => goTo("social")); // [v1.9.3]
onClick("btn-social-back", () => goTo("settings"));
onClick("btn-skins-back", goToMenu);
onClick("btn-howto-back", goToMenu);
onClick("btn-stats-back", goToMenu);
onClick("btn-settings-back", goToMenu);
onClick("btn-sound", toggleSound);
onClick("btn-biomefx", () => {
  settings.biomeFx = !settings.biomeFx;
  saveSettings();
  refreshFxButton();
});
onClick("btn-resume", togglePause);
onClick("btn-pause-menu", () => (mode === "practice" ? finishPractice(true) : goToMenu())); // [v1.9.1]
onClick("btn-retry", startGame);
onClick("btn-over-menu", goToMenu);
onClick("btn-pause", togglePause);
// [v1.9.1] Allenamento
onClick("btn-practice", () => goTo("practice"));
onClick("btn-practice-start", startPractice);
onClick("btn-practice-back", leavePractice);
onClick("btn-pr-minus", () => setPractice(practice.pattern, practice.stage - 1));
onClick("btn-pr-plus", () => setPractice(practice.pattern, practice.stage + 1));
onClick("btn-pr-seed", () => setPractice(practice.pattern, practice.stage, practice.variant + 1));
document.querySelectorAll(".pr-wave").forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    setPractice(b.dataset.pattern, practice.stage);
    b.blur();
  })
);

modeBtns.forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    selectMode(b.dataset.mode);
    b.blur();
  })
);
langBtns.forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    setLang(b.dataset.lang);
    b.blur();
  })
);
el.resetBtn.addEventListener("click", () => {
  unlockAudio();
  SFX.click();
  if (!resetArmed) {
    resetArmed = true;
    el.resetBtn.textContent = t("reset_confirm");
    resetTimer = setTimeout(disarmReset, 3000);
  } else {
    disarmReset();
    resetData();
  }
  el.resetBtn.blur();
});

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
  if (location.search.includes("nopwa")) {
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
    (!IS_LOCAL || location.search.includes("pwa"))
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
      !["menu", "paused", "gameover", "settings", "access", "social", "practice"].includes(state)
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
  if (state !== "data") disarmReset(); // [v1.7.2] RESET DATA ora è in Salvataggi
}

// ---- INPUT ----
function setTargetFromPointer(e) {
  // [v1.8.0] dallo schermo alle coordinate del campo (il canvas copre tutto lo schermo)
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left - view.ox) / view.s;
  targetX = x - player.w / 2;
}

window.addEventListener("keydown", (e) => {
  // [v1.7.2] mentre si scrive nel riquadro dei salvataggi i tasti del gioco non valgono (tranne Esc)
  let tag = e.target && e.target.tagName;
  // [v1.8.1] un cursore (volume, sensibilità) tiene le sue frecce solo se è visibile e la
  // partita è ferma; in gioco o su una schermata nascosta i tasti tornano al gioco
  if (tag === "INPUT" && e.target.type === "range") {
    if (state === "playing" || state === "countdown" || e.target.offsetParent === null) {
      e.target.blur?.();
      tag = "BODY";
    } else if (RANGE_KEYS.includes(e.key)) return;
  } else if ((tag === "TEXTAREA" || tag === "INPUT" || e.target?.isContentEditable) && e.key !== "Escape")
    return;
  // [v1.9.3] anche i link (Instagram in Social): Invio apre il link e basta
  if ((tag === "BUTTON" || tag === "A") && (e.key === " " || e.key === "Enter")) return;
  if ([" ", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
  unlockAudio();
  if (e.key === "ArrowUp" && state === "playing") e.preventDefault(); // [v1.9.2]
  keys[e.key] = true;
  if (e.repeat) return;
  // [v1.9.2] Dash: W, freccia su o X (solo pressione nuova, non il tasto tenuto)
  if (["w", "W", "ArrowUp", "x", "X"].includes(e.key)) requestDash();
  if ((e.key === " " || e.key === "Enter") && (state === "menu" || state === "gameover")) {
    SFX.click();
    startGame();
  } else if ((e.key === " " || e.key === "Enter") && state === "practice") {
    SFX.click(); // [v1.9.1] Invio o Spazio: riparte la stessa sessione
    startPractice();
  }
  if (
    (e.key === "p" || e.key === "P" || e.key === "Escape") &&
    (state === "playing" || state === "countdown" || state === "paused")
  ) {
    togglePause();
  }
  if (
    e.key === "Escape" &&
    (state === "skins" ||
      state === "howto" ||
      state === "stats" ||
      state === "settings" ||
      state === "progress")
  )
    goToMenu();
  // [v1.7.2] Esc nelle schermate nuove
  else if (e.key === "Escape" && (state === "access" || state === "data" || state === "social"))
    goTo("settings"); // [v1.9.3] anche Social
  else if (e.key === "Escape" && state === "practice") leavePractice(); // [v1.9.1]
  else if (e.key === "Escape" && (state === "welcome" || state === "codex"))
    extHook("welcome", "escape");
  if (state === "menu" && e.key >= "1" && e.key <= "4") selectMode(MODES[Number(e.key) - 1]);
  if (e.key === "m" || e.key === "M") toggleSound();
  if (e.key === "f" || e.key === "F") toggleFullscreen();
});
window.addEventListener("keyup", (e) => {
  keys[e.key] = false;
});

canvas.addEventListener("pointermove", (e) => {
  if (state === "playing" || state === "countdown") setTargetFromPointer(e);
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (state === "playing" || state === "countdown") setTargetFromPointer(e);
});

// [v1.9.2] pulsante DASH sui touch: reagisce al tocco (non al clic) e non sposta il personaggio
el.dashBtn?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  unlockAudio();
  requestDash();
});
window.addEventListener("blur", pauseOnFocusLoss);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseOnFocusLoss();
});

// ---- [v1.9.2] DASH SPERIMENTALE ----
// Scatto orizzontale controllabile. Opzione spenta di default; vale solo in Classic, Daily e
// Allenamento. Nessuna invulnerabilità e nessun salto: il personaggio percorre la distanza a passi
// di logica (240/s) e le collisioni sono controllate a ogni passo. Durata e recupero sono in tempo
// di gioco (fermi in pausa). Un solo scatto per pressione: il tasto tenuto non ne genera altri.
function dashMode() {
  return mode === "classic" || mode === "daily" || mode === "practice";
}
function dashOn() {
  return settings.dash && dashMode();
}
function dashReady() {
  return dashOn() && dash.t <= 0 && dash.cd <= 0;
}
function requestDash() {
  if (state === "playing" && dashOn()) dash.want = true;
}
function resetDash() {
  dash.t = 0;
  dash.cd = 0;
  dash.dir = 1;
  dash.face = 1;
  dash.want = false;
  dash.moved = false;
  dash.count = 0;
}
// direzione dello scatto: tasti premuti, poi il dito/mouse, poi l'ultima direzione di movimento
function dashDirection(keyDir) {
  if (keyDir !== 0) return keyDir;
  if (targetX !== null && Math.abs(targetX - player.x) > 4) return Math.sign(targetX - player.x);
  return dash.face;
}
// un passo di scatto; restituisce true se lo scatto ha mosso il personaggio
function updateDash(dt, keyDir) {
  dash.moved = false;
  if (dash.cd > 0) dash.cd = Math.max(0, dash.cd - dt);
  if (dash.want) {
    dash.want = false;
    if (state === "playing" && dashReady()) {
      dash.dir = dashDirection(keyDir);
      dash.t = CONFIG.dashTime;
      dash.count++;
      SFX.dash();
      vibrate(15);
    }
  }
  if (dash.t <= 0) return false;
  const used = Math.min(dt, dash.t);
  dash.t -= dt;
  player.x += dash.dir * (CONFIG.dashDist / CONFIG.dashTime) * used + windCur * dt;
  let hitEdge = false;
  if (player.x < 0) {
    player.x = 0;
    hitEdge = true;
  } else if (player.x > FIELD_W - player.w) {
    player.x = FIELD_W - player.w;
    hitEdge = true;
  }
  if (hitEdge) dash.t = 0; // contro il bordo lo scatto finisce (il recupero parte comunque)
  if (dash.t <= 0) {
    dash.t = 0;
    dash.cd = CONFIG.dashCooldown;
    player.vx = hitEdge ? 0 : dash.dir * currentPlayerSpeed() * 0.5;
    if (targetX !== null) targetX = player.x; // il dito fermo non riporta indietro il personaggio
  }
  dash.moved = true;
  player.lean += (dash.dir * 0.3 - player.lean) * Math.min(1, dt * 20);
  if (!lowFx && !REDUCED && Math.random() < dt * 90)
    particles.push({
      x: player.x + player.w / 2 - dash.dir * player.w * 0.4,
      y: player.y + 6 + Math.random() * (player.h - 12),
      vx: -dash.dir * 60,
      vy: 0,
      g: 0,
      life: 0.22,
      max: 0.22,
      size: 3,
      color: NEON.cyan
    });
  return true;
}

// ---- LOGICA ----
function movePlayer(dt) {
  const maxSpeed = currentPlayerSpeed();
  let dir = 0;
  if (keys["ArrowLeft"] || keys["a"] || keys["A"]) dir -= 1;
  if (keys["ArrowRight"] || keys["d"] || keys["D"]) dir += 1;
  if (dir !== 0) dash.face = dir; // [v1.9.2]
  else if (Math.abs(player.vx) > 20) dash.face = Math.sign(player.vx);
  if (updateDash(dt, dir)) return; // [v1.9.2] durante lo scatto il movimento normale è sospeso

  let desired = 0;
  if (dir !== 0) {
    desired = dir * maxSpeed;
    targetX = null;
  } else if (targetX !== null) {
    const diff = targetX - player.x;
    desired =
      Math.abs(diff) < 0.5
        ? 0
        : Math.max(-maxSpeed, Math.min(maxSpeed, diff * CONFIG.followGain * settings.sensitivity)); // [v1.7.2]
  }

  player.vx += (desired - player.vx) * (1 - Math.exp(-CONFIG.accel * dt));
  if (desired === 0 && Math.abs(player.vx) < 1) player.vx = 0;
  player.x += (player.vx + windCur) * dt; // [v1.7.0] il vento spinge il personaggio

  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  } else if (player.x > FIELD_W - player.w) {
    player.x = FIELD_W - player.w;
    player.vx = 0;
  }

  const targetLean = Math.max(-1, Math.min(1, player.vx / maxSpeed)) * 0.2;
  player.lean += (targetLean - player.lean) * Math.min(1, dt * 12);

  dustTimer -= dt;
  if (!lowFx && Math.abs(player.vx) > 260 && dustTimer <= 0) {
    dustTimer = 0.045;
    particles.push({
      x: player.x + player.w / 2 - Math.sign(player.vx) * player.w * 0.3,
      y: player.y + player.h - 2,
      vx: -player.vx * 0.12,
      vy: -15 - Math.random() * 25,
      g: 0,
      life: 0.28,
      max: 0.28,
      size: 2 + Math.random() * 2,
      color: "#cbb8ff"
    });
  }
}

function update(dt) {
  // [v1.7.0] fermo immagine: la logica si ferma per un istante
  if (hitStop > 0 && (state === "playing" || state === "dying")) {
    hitStop -= dt;
    return;
  }
  if (state === "countdown") {
    movePlayer(dt);
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n > 0 && n !== lastCount) {
      lastCount = n;
      SFX.tick();
    }
    if (countdown <= 0) {
      state = "playing";
      goFlash = 0.6;
      SFX.go();
      if (mode === "practice") practiceWave(); // [v1.9.1] la prima ondata parte al VIA
    }
    updateEffects(dt);
    return;
  }
  if (state === "dying") {
    dyingTimer -= dt;
    const sdt = dt * CONFIG.deathSlow; // morte al rallentatore
    updateEffects(sdt);
    updateShards(sdt);
    if (dyingTimer <= 0) finishGame();
    return;
  }
  if (state !== "playing") return;

  updateEffects(dt);
  movePlayer(dt);
  runTime += dt;
  if (mode !== "practice") extHook("welcome", "tick", dt); // [v1.7.2] suggerimenti della prima volta
  invuln = Math.max(0, invuln - dt);
  const hadMagnet = magnetTimer > 0, // [v1.8.3]
    hadSlow = slowTimer > 0;
  magnetTimer = Math.max(0, magnetTimer - dt);
  slowTimer = Math.max(0, slowTimer - dt);
  if (hadMagnet && magnetTimer === 0) bonusOver("magnet");
  if (hadSlow && slowTimer === 0) bonusOver("slow");
  slowCur +=
    ((slowTimer > 0 ? CONFIG.slowFactor : 1) - slowCur) * (1 - Math.exp(-CONFIG.slowEase * dt));
  calmTimer = Math.max(0, calmTimer - dt);
  grazeTimer = Math.max(0, grazeTimer - dt);
  if (grazeTimer === 0) grazeChain = 0;

  // frenesia in corso
  if (feverTimer > 0) {
    feverTimer -= dt;
    feverMeter = Math.max(0, feverTimer / CONFIG.feverTime);
    if (feverTimer <= 0) {
      feverTimer = 0;
      feverMeter = 0;
      bonusOver("fever"); // [v1.8.3]
      SFX.feverEnd();
      applyMusicRate();
    }
  }

  updateWind(dt);
  updateBonusAlerts(); // [v1.8.3]

  if (mode === "time" || mode === "zen") {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      endRun("time");
      return;
    }
  }

  if (wavePending) {
    waveTimer -= dt;
    if (waveTimer <= 0) {
      wavePending = false;
      spawnWave();
    }
  }

  // [v1.9.1] in Allenamento arrivano solo gli oggetti dell'ondata scelta
  if (mode !== "practice") {
    spawnTimer += dt;
    if (spawnTimer >= currentSpawnInterval()) {
      spawnTimer = 0;
      const count = Math.random() < CONFIG.burstChance ? 2 + Math.floor(Math.random() * 2) : 1;
      for (let i = 0; i < count; i++) spawnItem();
    }
  }

  const fall = currentFall() * slowCur;
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const magR = CONFIG.magnetRadius * (feverActive() ? CONFIG.feverMagnetMul : 1);
  const magP = CONFIG.magnetPull * (feverActive() ? 1.3 : 1);
  const magnetOn = magnetTimer > 0 || feverActive();
  for (const it of items) {
    if (it.delay > 0) {
      it.delay -= dt;
      continue;
    }
    it.age += dt;
    if (it.bad && !it.seen) {
      it.seen = true; // [v1.7.2] il pipistrello è comparso: scheda del Codex
      codexSeen(it.kind);
    }
    it.y += fall * it.speedMul * dt;
    if (it.kind === "zig") it.x = it.baseX + Math.sin(it.age * 3.2 + it.phase) * it.amp;
    if (magnetOn && (it.kind === "coin" || it.kind === "gold")) {
      const dx = pcx - (it.x + it.size / 2);
      const dy = pcy - (it.y + it.size / 2);
      const dist = Math.hypot(dx, dy);
      if (dist < magR && dist > 1) {
        it.x += (dx / dist) * magP * dt;
        it.y += (dy / dist) * magP * dt;
      }
    }
  }

  let dead = false;
  const pBox = box(player.x, player.y, player.w, player.h, CONFIG.playerHitbox);
  items = items.filter((it) => {
    if (it.delay > 0) return true;
    const iBox = box(it.x, it.y, it.size, it.size, it.bad ? batHitboxNow() : CONFIG.coinHitbox);
    if (overlaps(pBox, iBox)) {
      const cx = it.x + it.size / 2;
      const cy = it.y + it.size / 2;
      if (it.bad) {
        if (shield) {
          shield = false;
          run.shieldSaves++;
          SFX.shieldBreak();
          burst(cx, cy, "#4cc9f0", 20);
          popup(cx, cy, t("shield") + "!", "#4cc9f0");
          shake = 6;
          hitStop = Math.max(hitStop, CONFIG.hitStopShield);
          vibrate(80); // [v1.7.2]
          checkAch();
        } else if (invuln > 0) {
          return true;
        } else if (mode === "time") {
          timeLeft = Math.max(0, timeLeft - CONFIG.timePenalty);
          invuln = CONFIG.invulnTime;
          if (!feverActive()) feverMeter *= 0.5;
          SFX.hit();
          burst(cx, cy, "#f72585", 18);
          popup(pcx, player.y, "-" + CONFIG.timePenalty + "s", "#ff4d6d");
          shake = 8;
          flash = 0.5;
          streak = 0;
          vibrate(120); // [v1.7.2]
        } else {
          lives--;
          SFX.hit();
          burst(cx, cy, "#f72585", 18);
          shake = 10;
          flash = 0.8;
          streak = 0;
          if (lives <= 0) dead = true;
        }
      } else if (it.power) {
        activatePowerup(it.kind);
        if (mode !== "practice") stats.powerups++; // [v1.9.1]
        run.powerups++;
        player.pop = 1.2;
        burst(cx, cy, "#ffffff", 14);
        popup(cx, cy, t(it.kind), "#ffffff");
      } else {
        // [v1.9.1] in Allenamento la difficoltà resta quella scelta e le statistiche non cambiano
        const practicing = mode === "practice";
        if (!practicing) coinsCaught++;
        streak++;
        run.coins++;
        if (!practicing) {
          stats.coins++;
          stats.bestStreak = Math.max(stats.bestStreak, streak);
        }
        run.bestStreak = Math.max(run.bestStreak, streak); // [v1.7.1]
        codexSeen(it.kind); // [v1.7.2] moneta o moneta d'oro
        if (streak === CONFIG.comboStep) codexSeen("combo");
        const value = (it.kind === "gold" ? CONFIG.goldValue : 1) * scoreMult();
        score += value;
        player.pop = it.kind === "gold" ? 1.3 : 1;
        if (it.kind === "gold") {
          if (!practicing) stats.gold++;
          run.gold++;
          SFX.gold();
          hitStop = Math.max(hitStop, CONFIG.hitStopGold);
          vibrate(20); // [v1.7.2]
          burst(cx, cy, "#fff6a8", 18);
          collectPopup(cx, cy, value, true); // [v1.8.3] raccolte ravvicinate raggruppate
        } else {
          SFX.collect(Math.pow(2, Math.min(streak, 12) / 12));
          burst(cx, cy, "#ffd60a", 10);
          collectPopup(cx, cy, value, false); // [v1.8.3]
        }
        addFever(it.kind === "gold" ? CONFIG.feverGold : CONFIG.feverCoin);
        if (Math.floor(coinsCaught / CONFIG.stageSize) > stage) {
          stage = Math.floor(coinsCaught / CONFIG.stageSize);
          startStage();
        }
        checkSkinUnlocks();
        checkAch();
      }
      return false;
    }

    // [v1.9.1] un passaggio durante l'invulnerabilità non conta come Perfect Dodge
    if (it.bad && invuln > 0) it.noPerfect = true;
    // [v1.9.2] nemmeno un passaggio durante lo scatto (pipistrello all'altezza del personaggio)
    if (it.bad && dash.moved && iBox.y < pBox.y + pBox.h && iBox.y + iBox.h > pBox.y)
      it.noPerfect = true;
    // [v1.7.0] near-miss: misura la distanza minima mentre il pipistrello ti passa accanto
    if (it.bad && !it.grazed && invuln <= 0) {
      if (iBox.y < pBox.y + pBox.h && iBox.y + iBox.h > pBox.y) {
        const gapX = Math.max(pBox.x - (iBox.x + iBox.w), iBox.x - (pBox.x + pBox.w), 0);
        if (gapX < it.minGap) it.minGap = gapX;
      } else if (iBox.y >= pBox.y + pBox.h) {
        it.grazed = true; // controllato una volta sola
        // [v1.9.1] Perfect Dodge: il pipistrello è passato del tutto, senza impatto, a non più di
        // perfectDodgeDist px dal bordo della hitbox. Uno per pipistrello. Solo scritta e suono:
        // nelle modalità lo sfioro dà gli stessi punti di prima; in Allenamento nessun punto.
        const perfect = !it.noPerfect && it.minGap <= CONFIG.perfectDodgeDist;
        const graze = it.minGap > 0 && it.minGap <= CONFIG.grazeDist;
        if (mode === "practice" ? perfect : perfect && !graze) registerPerfectDodge();
        else if (graze) registerGraze(perfect);
      }
    }

    if (it.y > FIELD_H) {
      if (it.kind === "coin" || it.kind === "gold") {
        streak = 0;
        if (!feverActive()) feverMeter = Math.max(0, feverMeter - CONFIG.feverMissLoss);
      }
      return false;
    }
    return true;
  });

  if (dead) endRun("bat");
  else if (mode === "practice") updatePractice(dt); // [v1.9.1]
}

// ---- DISEGNO ----
function drawWarningMark(cx) {
  if (Math.sin(gameTime * 20) < 0) return;
  ctx.save();
  ctx.fillStyle = batTint("fast"); // [v1.7.2] arancione con "Daltonici"
  ctx.beginPath();
  ctx.moveTo(cx, 6);
  ctx.lineTo(cx + 14, 32);
  ctx.lineTo(cx - 14, 32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = uiFont(18);
  ctx.textAlign = "center";
  ctx.fillText("!", cx, 29);
  ctx.restore();
}

function drawPowerup(it) {
  const cx = it.x + it.size / 2;
  const cy = it.y + it.size / 2 + Math.sin(gameTime * 4 + it.phase) * 3;
  const r = it.size / 2;
  const color = powerColor(it.kind);
  ctx.save();
  setGlow(color, 12 + 6 * Math.sin(gameTime * 6 + it.phase));
  ctx.fillStyle = "rgba(16, 0, 43, 0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -gameTime * 24;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawPowerIcon(ctx, it.kind, cx, cy, r);
  ctx.restore();
}
// [v1.7.2] disegno del simbolo del power-up, usato anche dall'HUD e dal Codex (c = contesto)
function drawPowerIcon(c, kind, cx, cy, r) {
  const color = powerColor(kind);
  c.lineWidth = 2;
  c.strokeStyle = "#fff";
  c.fillStyle = color;
  if (kind === "shield") {
    c.beginPath();
    c.moveTo(cx, cy - r * 0.55);
    c.lineTo(cx + r * 0.5, cy - r * 0.3);
    c.lineTo(cx + r * 0.5, cy + r * 0.05);
    c.quadraticCurveTo(cx + r * 0.45, cy + r * 0.5, cx, cy + r * 0.65);
    c.quadraticCurveTo(cx - r * 0.45, cy + r * 0.5, cx - r * 0.5, cy + r * 0.05);
    c.lineTo(cx - r * 0.5, cy - r * 0.3);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (kind === "magnet") {
    c.lineWidth = 4;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(cx, cy - r * 0.05, r * 0.42, Math.PI, 0);
    c.lineTo(cx + r * 0.42, cy + r * 0.5);
    c.moveTo(cx - r * 0.42, cy - r * 0.05);
    c.lineTo(cx - r * 0.42, cy + r * 0.5);
    c.stroke();
    c.strokeStyle = "#fff";
    c.beginPath();
    c.moveTo(cx - r * 0.42, cy + r * 0.3);
    c.lineTo(cx - r * 0.42, cy + r * 0.5);
    c.moveTo(cx + r * 0.42, cy + r * 0.3);
    c.lineTo(cx + r * 0.42, cy + r * 0.5);
    c.stroke();
  } else {
    c.beginPath();
    c.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx, cy - r * 0.38);
    c.moveTo(cx, cy);
    c.lineTo(cx + r * 0.28, cy + r * 0.12);
    c.stroke();
  }
}

function drawItem(it) {
  if (it.delay > 0) {
    drawWarningMark(it.x + it.size / 2);
    return;
  }
  if (it.power) {
    drawPowerup(it);
    return;
  }

  if (it.kind === "gold") {
    const cx = it.x + it.size / 2;
    const cy = it.y + it.size / 2;
    ctx.save();
    setGlow("#ffd60a", 12 + 6 * Math.sin(gameTime * 6 + it.phase));
    const spin = 0.4 + 0.6 * Math.abs(Math.cos(gameTime * 4 + it.phase));
    drawSpriteFx(IMG.coin, it.x, it.y, it.size, it.size, "#ffd60a", spin, 1);
    ctx.restore();
    if (!lowFx) {
      ctx.fillStyle = "#fff6a8";
      for (let k = 0; k < 2; k++) {
        const a = gameTime * 3 + k * Math.PI + it.phase;
        ctx.fillRect(
          cx + Math.cos(a) * it.size * 0.7 - 1.5,
          cy + Math.sin(a) * it.size * 0.55 - 1.5,
          3,
          3
        );
      }
    }
    return;
  }

  if (it.kind === "coin") {
    const spin = 0.35 + 0.65 * Math.abs(Math.cos(gameTime * 6 + it.phase));
    drawSpriteFx(IMG.coin, it.x, it.y, it.size, it.size, "#ffd60a", spin, 1);
    const gl = Math.sin(gameTime * 5 + it.phase * 3);
    if (!lowFx && gl > 0.94)
      drawGlint(it.x + it.size * 0.72, it.y + it.size * 0.25, 2 + (gl - 0.94) * 80);
    return;
  }

  const flap = 1 + 0.15 * Math.sin(gameTime * (it.kind === "fast" ? 24 : 16) + it.phase);
  let rot = Math.sin(it.age * 6 + it.phase) * 0.12;
  if (it.kind === "zig") rot += Math.cos(it.age * 3.2 + it.phase) * 0.35;

  ctx.save();
  if (it.kind === "fast" && !lowFx) {
    for (let i = 3; i >= 1; i--) {
      ctx.globalAlpha = 0.28 / i;
      drawSpriteFx(IMG.bat, it.x, it.y - 9 * i, it.size, it.size, batTint("fast"), 1, flap, rot);
    }
    ctx.globalAlpha = 1;
  }
  if (it.kind === "zig") setGlow(batTint("zig"), 10);
  if (it.kind === "fast") setGlow(batTint("fast"), 12);
  drawSpriteFx(IMG.bat, it.x, it.y, it.size, it.size, "#f72585", 1, flap, rot);
  // [v1.7.2] "Daltonici": un'onda sotto lo zig-zag (il veloce ha già scia e segnale "!")
  if (settings.colorblind && it.kind === "zig") {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = batTint("zig");
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const wx = it.x + (it.size * k) / 8;
      const wy = it.y + it.size + 4 + Math.sin(k * 1.6 + gameTime * 8) * 2.5;
      if (k === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  // [v1.7.2] "Alto contrasto": anello chiaro intorno ai pipistrelli (sotto il buio della Notte)
  if (settings.contrast) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(it.x + it.size / 2, it.y + it.size / 2, it.size * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// [v1.7.0] vento: frecce di avviso e strisce durante la raffica
function drawWind() {
  if (windState === "idle") return;
  const strong = windState === "gust";
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#cfe3ff";
  ctx.lineWidth = 4;
  ctx.globalAlpha = strong ? 0.5 : 0.45 + 0.3 * Math.sin(gameTime * 14);
  const baseX = windDir > 0 ? 36 : FIELD_W - 36;
  for (const y of [250, 330]) {
    for (let i = 0; i < 3; i++) {
      const x = baseX + windDir * (i * 26);
      ctx.beginPath();
      ctx.moveTo(x - windDir * 10, y - 18);
      ctx.lineTo(x + windDir * 6, y);
      ctx.lineTo(x - windDir * 10, y + 18);
      ctx.stroke();
    }
  }
  if (strong) {
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 9; i++) {
      const y = (i * 71 + gameTime * 40) % FIELD_H;
      const x = (gameTime * 900 * windDir + i * 97) % (FIELD_W + 160);
      const xx = windDir > 0 ? x - 80 : FIELD_W - x + 80;
      ctx.beginPath();
      ctx.moveTo(xx, y);
      ctx.lineTo(xx + windDir * 60, y);
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = 0.9;
    ctx.font = uiFont(18);
    ctx.textAlign = "center";
    ctx.fillStyle = "#cfe3ff";
    ctx.fillText(t("wind"), FIELD_W / 2, 120);
    const ww = ctx.measureText(t("wind")).width; // [v1.8.3] icona di pericolo accanto al testo
    drawDangerIcon(FIELD_W / 2 - ww / 2 - 18, 114, "#cfe3ff");
  }
  ctx.restore();
}

// [v1.7.0] notte: buio attorno al personaggio, ma tutto resta leggibile grazie agli aloni
// [audit] gradienti della notte in cache (centrati in 0,0): si spostano con translate
// e l'intensità (nightAmt) si applica con globalAlpha. Stesso risultato, meno lavoro per frame.
const NIGHT_GRADS = {};
function nightGradient(R) {
  const key = "dark" + R;
  if (!NIGHT_GRADS[key]) {
    const g = ctx.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
    g.addColorStop(0, "rgba(3, 4, 40, 0)");
    g.addColorStop(1, "rgba(3, 4, 40, " + CONFIG.nightDark + ")");
    NIGHT_GRADS[key] = g;
  }
  return NIGHT_GRADS[key];
}
function haloGradient(col, rad) {
  const key = col + "/" + rad;
  if (!NIGHT_GRADS[key]) {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rad);
    g.addColorStop(0, "rgba(" + col + ", 0.75)");
    g.addColorStop(1, "rgba(" + col + ", 0)");
    NIGHT_GRADS[key] = g;
  }
  return NIGHT_GRADS[key];
}
function drawNight() {
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  const R = CONFIG.nightLight * (feverActive() ? 1.25 : 1);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * nightAmt;
  ctx.translate(cx, cy);
  ctx.fillStyle = nightGradient(R);
  ctx.fillRect(-40 - cx, -40 - cy, FIELD_W + 80, FIELD_H + 80);
  ctx.translate(-cx, -cy);

  for (const it of items) {
    if (it.delay > 0) continue;
    const x = it.x + it.size / 2;
    const y = it.y + it.size / 2;
    let col = "255, 214, 10";
    if (it.bad) col = it.kind === "zig" ? "155, 240, 0" : "255, 40, 80";
    else if (it.power) col = "200, 160, 255";
    const rad = it.bad ? 18 : 15;
    ctx.translate(x, y);
    ctx.fillStyle = haloGradient(col, rad);
    ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
    ctx.translate(-x, -y);
  }
  ctx.globalAlpha = a0;
}

// [v1.7.0] barra della frenesia in alto e bordi dorati
let feverBarGrad = null; // [audit] creati una volta sola
let feverEdgeGrad = null;
function drawFeverUI() {
  const w = FIELD_W;
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fillRect(0, 0, w, 6);
  if (feverMeter > 0) {
    if (!feverBarGrad) {
      feverBarGrad = ctx.createLinearGradient(0, 0, w, 0);
      feverBarGrad.addColorStop(0, "#ffd60a");
      feverBarGrad.addColorStop(1, "#f72585");
    }
    ctx.fillStyle = feverBarGrad;
    ctx.fillRect(0, 0, w * feverMeter, 6);
    if (!feverActive() && feverMeter > 0.85 && Math.sin(gameTime * 14) > 0) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.fillRect(0, 0, w * feverMeter, 6);
    }
  }
  if (feverActive()) {
    const a = 0.18 + 0.08 * Math.sin(gameTime * 10);
    if (!feverEdgeGrad) {
      feverEdgeGrad = ctx.createRadialGradient(
        w / 2,
        FIELD_H / 2,
        FIELD_H * 0.35,
        w / 2,
        FIELD_H / 2,
        FIELD_H * 0.75
      );
      feverEdgeGrad.addColorStop(0, "rgba(255, 214, 10, 0)");
      feverEdgeGrad.addColorStop(1, "rgba(255, 160, 0, 1)");
    }
    // l'intensità che pulsa (a) passa da globalAlpha invece di ricreare il gradiente
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * a;
    ctx.fillStyle = feverEdgeGrad;
    ctx.fillRect(0, 0, w, FIELD_H);
    ctx.globalAlpha = a0;
  }
}

// [v1.8.0] aiuto visivo: un segno luminoso a terra, sotto i pipistrelli che stanno per arrivare
// all'altezza del personaggio (ultimi 0,8 s). Aiuta tutti allo stesso modo: non cambia le regole.
function drawGroundMarks() {
  const fall = currentFall() * slowCur;
  const y = player.y + player.h + 4;
  for (const it of items) {
    if (!it.bad || it.delay > 0) continue;
    const dy = player.y - (it.y + it.size);
    const tArr = dy / (fall * it.speedMul);
    if (tArr <= 0 || tArr > 0.8) continue;
    const k = 1 - tArr / 0.8;
    const cx = it.x + it.size / 2;
    const col = batTint(it.kind);
    // colonna di luce che sale dal suolo: si vede anche con la coda dell'occhio
    if (!lowFx) {
      const g = ctx.createLinearGradient(0, y - 44, 0, y);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, col);
      ctx.globalAlpha = 0.15 + 0.35 * k;
      ctx.fillStyle = g;
      ctx.fillRect(cx - it.size * 0.4, y - 44, it.size * 0.8, 44);
    }
    ctx.globalAlpha = 0.45 + 0.55 * k;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, y, it.size * (0.4 + 0.25 * k), 4 + 2 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
const FEVER_BANNER_Y = 252; // [audit] era 300; [v1.8.0] scritte nel terzo alto, più piccole

// ---- [v1.7.2] HUD A ICONE ----
// testo dell'HUD: con "Alto contrasto" ha un bordo scuro spesso
function hudText(text, x, y, color) {
  if (settings.contrast) {
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
// anello che si svuota in senso orario (frac da 1 a 0)
function hudRing(cx, cy, r, frac, color) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (frac <= 0) return;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac));
  ctx.stroke();
}
// fulmine della Frenesia (usato anche dal Codex)
function drawBolt(c, cx, cy, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(cx + r * 0.15, cy - r * 0.7);
  c.lineTo(cx - r * 0.45, cy + r * 0.1);
  c.lineTo(cx - r * 0.02, cy + r * 0.1);
  c.lineTo(cx - r * 0.15, cy + r * 0.7);
  c.lineTo(cx + r * 0.45, cy - r * 0.1);
  c.lineTo(cx + r * 0.02, cy - r * 0.1);
  c.closePath();
  c.fill();
}
function hudIcons() {
  const list = [];
  if (feverActive())
    list.push({
      kind: "fever",
      color: "#ffb703",
      frac: feverTimer / CONFIG.feverTime,
      caption: feverTimer.toFixed(1),
      expiring: bonusExpiring("fever") // [v1.8.3]
    });
  const mult = comboMultiplier();
  if (mult > 1)
    list.push({
      kind: "combo",
      color: "#ffd60a",
      // anello = monete verso il moltiplicatore successivo (pieno al massimo)
      frac: mult >= CONFIG.comboMax ? 1 : (streak % CONFIG.comboStep) / CONFIG.comboStep,
      caption: String(streak),
      mult
    });
  if (shield) list.push({ kind: "shield", color: powerColor("shield"), frac: 1, pulse: true });
  if (magnetTimer > 0)
    list.push({
      kind: "magnet",
      color: powerColor("magnet"),
      frac: magnetTimer / CONFIG.magnetTime,
      caption: magnetTimer.toFixed(1),
      expiring: bonusExpiring("magnet") // [v1.8.3]
    });
  if (slowTimer > 0)
    list.push({
      kind: "slow",
      color: powerColor("slow"),
      frac: slowTimer / CONFIG.slowTime,
      caption: slowTimer.toFixed(1),
      expiring: bonusExpiring("slow") // [v1.8.3]
    });
  // [v1.9.2] Dash: anello pieno e scritta quando è pronto, anello che si riempie durante il recupero
  if (dashOn()) {
    const ready = dash.t <= 0 && dash.cd <= 0;
    list.push({
      kind: "dash",
      color: ready ? NEON.cyan : "rgba(76, 201, 240, 0.45)",
      frac: dash.t > 0 ? 0 : 1 - dash.cd / CONFIG.dashCooldown,
      caption: ready ? t("dash") : dash.cd.toFixed(1)
    });
  }
  if (!soundOn) list.push({ kind: "muted", color: "rgba(255, 255, 255, 0.7)", frac: 0 });
  return list;
}
// [v1.8.3] triangolo di pericolo con punto esclamativo: accompagna sempre il testo degli avvisi vitali
function drawDangerIcon(cx, cy, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx + 11, cy + 9);
  ctx.lineTo(cx - 11, cy + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#10002b";
  ctx.fillRect(cx - 1.5, cy - 4, 3, 7);
  ctx.fillRect(cx - 1.5, cy + 4.5, 3, 3);
  ctx.restore();
}
function drawHudIcons() {
  const r = 13;
  const y = 52;
  let x = 10 + r + 2;
  ctx.save();
  ctx.textAlign = "center";
  for (const ic of hudIcons()) {
    ctx.fillStyle = settings.contrast ? "#000" : "rgba(16, 0, 43, 0.75)";
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = ic.pulse ? 0.6 + 0.4 * Math.sin(gameTime * 6) : 1;
    // [v1.8.3] bonus in scadenza: anello bianco che lampeggia (fisso con "movimento ridotto")
    const blinkOn = ic.expiring && (REDUCED || Math.sin(gameTime * 16) > 0);
    hudRing(x, y, r + 2, ic.frac, blinkOn ? "#ffffff" : ic.color);
    ctx.globalAlpha = 1;
    if (ic.kind === "shield" || ic.kind === "magnet" || ic.kind === "slow") {
      drawPowerIcon(ctx, ic.kind, x, y, r * 1.05);
    } else if (ic.kind === "fever") {
      drawBolt(ctx, x, y, r * 0.85, ic.color);
    } else if (ic.kind === "combo") {
      ctx.font = uiFont(13);
      ctx.fillStyle = ic.color;
      ctx.fillText("x" + ic.mult, x, y + 5);
    } else if (ic.kind === "dash") {
      // [v1.9.2] doppia freccia ">>" nella direzione dell'ultimo movimento
      ctx.strokeStyle = ic.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const o of [-4, 3]) {
        const d = dash.face;
        ctx.moveTo(x + (o - 3) * d, y - 6);
        ctx.lineTo(x + (o + 3) * d, y);
        ctx.lineTo(x + (o - 3) * d, y + 6);
      }
      ctx.stroke();
    } else if (ic.kind === "muted") {
      // altoparlante barrato
      ctx.fillStyle = ic.color;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 3);
      ctx.lineTo(x - 3, y - 3);
      ctx.lineTo(x + 2, y - 8);
      ctx.lineTo(x + 2, y + 8);
      ctx.lineTo(x - 3, y + 3);
      ctx.lineTo(x - 7, y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 8);
      ctx.lineTo(x + 8, y - 8);
      ctx.stroke();
    }
    if (ic.caption) {
      ctx.font = uiFont(11);
      hudText(ic.caption, x, y + r + 15, ic.expiring ? "#ffffff" : ic.color); // [v1.8.3]
    }
    x += r * 2 + 12;
  }
  ctx.restore();
}

function drawScene() {
  drawBackground();
  if (settings.contrast) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)"; // [v1.7.2] "Alto contrasto": sfondo più scuro
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  ctx.save();
  const sm = shakeMul(); // [v1.7.2] impostazione "Scuotimento"
  if (sm > 0 && punch > 0) {
    const z = 1 + punch * 0.05 * sm;
    ctx.translate(FIELD_W / 2, FIELD_H / 2);
    ctx.scale(z, z);
    ctx.translate(-FIELD_W / 2, -FIELD_H / 2);
  }
  if (shake > 0 && sm > 0) {
    ctx.translate((Math.random() - 0.5) * shake * 2 * sm, (Math.random() - 0.5) * shake * 2 * sm);
  }

  drawWind();

  if (wavePending && mode !== "zen") {
    const colW = FIELD_W / CONFIG.waveColumns;
    const cx = waveGap * colW + colW / 2;
    const bob = REDUCED ? 0 : Math.sin(gameTime * 10) * 4; // [v1.8.3] fermo con "movimento ridotto"
    // [v1.8.3] con le icone dell'HUD la freccia del varco scende sotto di loro: non viene mai coperta
    const ay = hudIcons().length ? 92 : 60;
    ctx.fillStyle = "rgba(76, 201, 240, 0.12)";
    ctx.fillRect(waveGap * colW, 0, colW, FIELD_H);
    ctx.fillStyle = "rgba(76, 201, 240, 0.85)";
    ctx.beginPath();
    ctx.moveTo(cx - 14, ay + bob);
    ctx.lineTo(cx + 14, ay + bob);
    ctx.lineTo(cx, ay + 24 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // [v1.8.3] scintille e anelli sotto i pipistrelli: il feedback non copre mai una traiettoria
  // anelli degli sfiori
  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.max);
    ctx.strokeStyle = "#7df9ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  for (const it of items) drawItem(it);
  if (settings.aids) drawGroundMarks(); // [v1.8.0]

  const flicker = invuln > 0 && Math.sin(gameTime * 40) < 0;
  if (!playerHidden && !flicker) {
    const breathe = Math.sin(gameTime * 3) * 0.025;
    const sx = 1 - breathe * 0.5 - player.pop * 0.08;
    const sy = 1 + breathe + player.pop * 0.15;
    const skinId = currentSkin().id;
    const neonSkin = skinId === "neon" || skinId === "rainbow"; // [v1.9.2] la skin Neon ha un alone (non con effetti ridotti)
    if (skinId === "neon") neonGlow(dash.t > 0 ? NEON.cyan : NEON.pink, 10);
    else if (neonSkin) neonGlow(RAINBOW[rainbowIndex()], 10); // [v1.9.3] alone del colore attuale
    drawSpriteFx(
      skinImg(),
      player.x,
      player.y - (player.h * (sy - 1)) / 2,
      player.w,
      player.h,
      "#4cc9f0",
      sx,
      sy,
      player.lean
    );
    if (neonSkin) neonGlowOff();
  }
  if (!playerHidden && shield) {
    ctx.strokeStyle = "rgba(76, 201, 240, " + (0.6 + 0.4 * Math.sin(gameTime * 6)) + ")";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x + player.w / 2, player.y + player.h / 2, player.w * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (shards.length) drawShards();

  if (nightAmt > 0.02) drawNight();

  // [v1.8.3] scritte "+N": restano leggibili sopra la notte, ma diventano trasparenti
  // quando passano sopra un pipistrello, così la sua traiettoria si vede sempre
  ctx.font = uiFont(18);
  ctx.textAlign = "center";
  for (const tx of popups) {
    const a = Math.max(0, tx.life / tx.max);
    ctx.globalAlpha = popupOverBat(tx) ? a * 0.3 : a;
    ctx.fillStyle = tx.color;
    ctx.fillText(tx.text, tx.x, tx.y);
  }
  ctx.globalAlpha = 1;

  if (DEBUG) {
    ctx.lineWidth = 1;
    const pb = box(player.x, player.y, player.w, player.h, CONFIG.playerHitbox);
    ctx.strokeStyle = "#00ff88";
    ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);
    ctx.strokeStyle = "rgba(125, 249, 255, 0.5)";
    ctx.strokeRect(pb.x - CONFIG.grazeDist, pb.y, pb.w + CONFIG.grazeDist * 2, pb.h); // zona di sfioro
    for (const it of items) {
      const b = box(it.x, it.y, it.size, it.size, it.bad ? batHitboxNow() : CONFIG.coinHitbox);
      ctx.strokeStyle = it.bad ? "#ff0044" : "#00ffff";
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }
  ctx.restore();

  drawFeverUI();

  // HUD (non trema)
  ctx.font = uiFont(20);
  ctx.textAlign = "left";
  neonGlow(NEON.gold, 8); // [v1.9.0] punteggio con un leggero bagliore
  // [v1.9.1] in Allenamento al posto dei punti c'è il nome della sessione
  if (mode === "practice") hudText(t("practice"), 10, 27, NEON.cyan);
  else hudText(t("points") + ": " + Math.round(displayScore), 10, 27, NEON.gold);
  neonGlowOff();
  ctx.textAlign = "right";
  hudText(
    t("speed") + ": x" + (currentPlayerSpeed() / CONFIG.playerSpeed).toFixed(1),
    FIELD_W - 10,
    27,
    "#4cc9f0"
  );
  if (mode === "practice") {
    // [v1.9.1] ripetizioni superate e Perfect Dodge della sessione, sotto lo stage (a destra c'è la pausa)
    ctx.textAlign = "center";
    ctx.font = uiFont(13);
    hudText(t("pr_clears") + " " + practice.clears + " · PD " + practice.perfect, FIELD_W / 2, 46, "#ffffff");
  }

  // [v1.8.3] stage sempre visibile: al centro in Classic e Daily, sotto il tempo nelle modalità a tempo
  {
    const timed = mode === "time" || mode === "zen";
    ctx.textAlign = "center";
    ctx.font = timed ? uiFont(12) : uiFont(16);
    hudText(t("stage") + " " + (stage + 1), FIELD_W / 2, timed ? 44 : 26, "#ffffff");
  }

  if (mode === "time" || mode === "zen") {
    const sec = Math.ceil(timeLeft);
    const urgent = mode === "time" && sec <= 10 && Math.sin(gameTime * 10) > 0;
    ctx.textAlign = "center";
    ctx.font = uiFont(22);
    hudText(
      t("time") + " " + Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"),
      FIELD_W / 2,
      27,
      urgent ? "#ff4d6d" : "#ffffff"
    );
  }

  // [v1.7.2] Frenesia, combo, power-up e muto come icone con timer circolare
  drawHudIcons();

  ctx.font = uiFont(14);
  ctx.textAlign = "left";
  let ly = 100;
  const line = (text, color) => {
    ctx.fillStyle = color;
    ctx.fillText(text, 10, ly);
    ly += 18;
  };
  if (DEBUG) {
    ctx.font = "12px monospace";
    line(
      "mode " +
        mode +
        "  stage " +
        (stage + 1) +
        "  coins " +
        coinsCaught +
        "  items " +
        items.length,
      "#fff"
    );
    line("frame " + frameAvg.toFixed(1) + " ms  lowFx " + lowFx, "#fff");
    line(
      "fever " + feverMeter.toFixed(2) + "  graze " + run.grazes + "  chain " + grazeChain,
      "#fff"
    );
    line(
      "bad " +
        effBadChance().toFixed(2) +
        "  spawn " +
        currentSpawnInterval().toFixed(2) +
        "s  fall " +
        Math.round(currentFall()),
      "#fff"
    );
    line(
      "pattern " +
        (wavePlan ? wavePlan.id : "-") +
        "  wind " +
        windState +
        " " +
        Math.round(windCur),
      "#fff"
    );
  }

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = uiFont(15);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#10002b";
  const toastY = hudIcons().length ? 104 : 64; // [v1.7.2] sotto le icone dell'HUD
  // [v1.8.3] priorità: con un avviso vitale in corso i messaggi informativi aspettano il loro turno
  (dangerAlert() ? [] : toasts.slice(0, 2)).forEach((ts, i) => {
    const y = toastY + i * 22;
    ctx.globalAlpha = Math.min(1, ts.life);
    ctx.strokeText(ts.text, FIELD_W / 2, y);
    ctx.fillStyle = ts.color || "#ffd60a"; // [v1.7.2] i suggerimenti hanno un colore proprio
    ctx.fillText(ts.text, FIELD_W / 2, y);
  });
  ctx.globalAlpha = 1;

  if (slowTimer > 0 || slowCur < 0.98) {
    ctx.fillStyle =
      "rgba(157, 78, 221, " +
      0.1 * (1 - (slowCur - CONFIG.slowFactor) / (1 - CONFIG.slowFactor)) +
      ")";
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  if (flash > 0) {
    ctx.fillStyle = "rgba(247, 37, 133, " + flash * (REDUCED ? 0.2 : 0.45) + ")";
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  // scritta FEVER! [audit] a y=300: non si sovrappone più al nome dell'ondata (y=232)
  if (feverFlash > 0) {
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.globalAlpha = Math.min(1, feverFlash / 0.4);
    ctx.font = uiFont(44); // [v1.8.0] era 56px
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(t("fever_banner"), FIELD_W / 2, FEVER_BANNER_Y);
    neonGlow(NEON.pink, 16); // [v1.9.0]
    ctx.fillStyle = NEON.gold;
    ctx.fillText(t("fever_banner"), FIELD_W / 2, FEVER_BANNER_Y);
    neonGlowOff();
    ctx.globalAlpha = 1;
  }

  // striscione dello stage con nome dell'ondata
  if (bannerTimer > 0) {
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    // [v1.8.0] striscione più in alto e più piccolo (prima 40px a y=170): il centro resta libero
    ctx.font = uiFont(32);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(bannerText, FIELD_W / 2, 146);
    neonGlow(NEON.pink, 12); // [v1.9.0] bagliore solo sul titolo, non sugli avvisi di pericolo
    ctx.fillStyle = NEON.gold;
    ctx.fillText(bannerText, FIELD_W / 2, 146);
    neonGlowOff();
    // [v1.8.3] con "movimento ridotto" l'avviso resta fisso invece di lampeggiare
    if (wavePending && (REDUCED || Math.sin(gameTime * 14) > 0)) {
      const zen = mode === "zen";
      const msg = zen ? t("coin_shower") : t("warning_wave");
      ctx.font = uiFont(19);
      ctx.strokeText(msg, FIELD_W / 2, 176);
      ctx.fillStyle = zen ? "#ffd60a" : "#ff4d6d";
      ctx.fillText(msg, FIELD_W / 2, 176);
      if (!zen) {
        const mw = ctx.measureText(msg).width; // [v1.8.3] icona + testo
        drawDangerIcon(FIELD_W / 2 - mw / 2 - 18, 170, "#ff4d6d");
      }
    }
    if (wavePending && !(mode === "zen") && wavePlan) {
      ctx.font = uiFont(16);
      ctx.lineWidth = 5;
      ctx.strokeText(t("pat_" + wavePlan.id), FIELD_W / 2, 199);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(t("pat_" + wavePlan.id), FIELD_W / 2, 199);
    }
  }

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  if (state === "countdown") {
    const n = Math.ceil(countdown);
    const frac = countdown - (n - 1);
    ctx.font = uiFont(Math.round(80 + 40 * frac));
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(n, FIELD_W / 2, FIELD_H / 2);
    neonGlow(NEON.cyan, 18); // [v1.9.0]
    ctx.fillStyle = "#fff";
    ctx.fillText(n, FIELD_W / 2, FIELD_H / 2);
    neonGlowOff();
  } else if (goFlash > 0) {
    ctx.globalAlpha = Math.min(1, goFlash / 0.3);
    ctx.font = uiFont(90);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(t("go"), FIELD_W / 2, FIELD_H / 2);
    neonGlow(NEON.pink, 18); // [v1.9.0]
    ctx.fillStyle = NEON.gold;
    ctx.fillText(t("go"), FIELD_W / 2, FIELD_H / 2);
    neonGlowOff();
    ctx.globalAlpha = 1;
  }
}

// [v1.8.0] fuori dal campo: lo scenario continua, più scuro (con qualità bassa un colore pieno)
function drawSurround(inGame) {
  if (view.ox < 1 && view.oy < 1) return;
  const d = view.dpr;
  if (lowFx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0019";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const c = Math.max(view.w / FIELD_W, view.h / FIELD_H);
  ctx.setTransform(
    d * c,
    0,
    0,
    d * c,
    (d * (view.w - FIELD_W * c)) / 2,
    (d * (view.h - FIELD_H * c)) / 2
  );
  if (inGame) drawBackground();
  else drawTheme(0, 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "rgba(6, 0, 18, 0.62)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
function draw() {
  const inGame =
    state === "countdown" || state === "playing" || state === "paused" || state === "dying";
  const d = view.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSurround(inGame);
  ctx.setTransform(d * view.s, 0, 0, d * view.s, d * view.ox, d * view.oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FIELD_W, FIELD_H);
  ctx.clip();
  if (inGame) drawScene();
  else drawTheme(0, 1); // sotto i menu (prima era lo sfondo CSS del canvas)
  ctx.restore();
  // [v1.9.2] pulsante DASH: attenuato durante lo scatto e il recupero (cambia classe solo se serve)
  const cooling = !(dash.t <= 0 && dash.cd <= 0);
  if (el.dashBtn && cooling !== dashCooling) {
    dashCooling = cooling;
    el.dashBtn.classList.toggle("cooling", cooling);
  }
  if (view.ox >= 1 || view.oy >= 1) {
    // bordo sottile del campo: i limiti del gioco restano chiari
    // [v1.9.0] linea al neon: più visibile, con bagliore verso l'esterno (fuori dal campo)
    ctx.save();
    ctx.strokeStyle = neonOn() ? "rgba(76, 201, 240, 0.7)" : "rgba(76, 201, 240, 0.45)";
    ctx.lineWidth = 2 / view.s;
    neonGlow(NEON.cyan, 6);
    ctx.strokeRect(-1 / view.s, -1 / view.s, FIELD_W + 2 / view.s, FIELD_H + 2 / view.s);
    neonGlowOff();
    ctx.restore();
  }
}

// ---- GAME LOOP ----
// [v1.8.0] passo fisso: la logica avanza sempre di STEP secondi, il disegno a ogni frame
let last = 0;
let acc = 0;
function loop(tm) {
  const raw = tm - last;
  last = tm;
  trackFrame(raw);
  acc += Math.min(Math.max(raw, 0) / 1000, 0.25); // massimo 0,25 s di recupero per frame
  while (acc >= STEP) {
    gameTime += STEP;
    update(STEP);
    acc -= STEP;
  }
  syncMusic();
  syncScreens();
  draw();
  requestAnimationFrame(loop);
}

// ---- AVVIO ----
resetGame();
applyLang();
requestAnimationFrame(loop);
