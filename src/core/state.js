/* Catch the Coin - stato della partita
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
// [v1.9.2] Dash (ufficiale dalla v1.9.4): stato dello scatto (tempo di gioco, azzerato a ogni partita)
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
  last: null, // riepilogo dell'ultima sessione
  boss: 0, // [v2.0.0] 0 = ondata; 1 o 2 = Re dei Pipistrelli dalla fase 1 o 2
  bossWon: false, // [v2.0.0] il Re è stato sconfitto in questa sessione
  tutStep: 0 // [v2.0.0] scheda del mini-tutorial del boss
};
// [v2.0.0] Spedizione: stato della corsa (azzerato a ogni partita; tra un settore e l'altro se ne salva una copia, vedi expedition-save.js)
const exped = {
  seed: 0, // seme della corsa (separato da Daily e Allenamento)
  sector: 0, // settore attuale (0, 1, 2); 3 = arena del boss
  phase: "run", // run | guard ([v2.2.0] Sentinella) | clear (settore superato) | choice | boss
  clearT: 0, // s alla scelta dopo un settore superato
  picks: [], // carte scelte, nell'ordine (id)
  offer: [], // le 3 carte proposte adesso
  choices: 0, // scelte fatte
  offerV: 2, // [v2.2.0] regole con cui è nata l'offerta (1 = v2.1.0)
  secondUsed: false, // "Ultimo respiro" già consumato
  won: false,
  level: 0, // [v2.1.0] -1 Esploratore, 0 Normale, 1-5 Ascensione
  aegisT: 0, // [v2.2.0] s al ritorno dello scudo con il dono "Egida" (0 = non sta tornando)
  scoreCarry: 0, // [v2.1.0] mezzo punto in sospeso del patto dell'avidità
  pendingBoss: false, // [v2.1.0] corsa ripresa davanti al Re: lo scontro parte al VIA
  sectorTheme: [0, 1, 3] // ambiente di ogni settore (estratto dal seme all'avvio)
};
// [v2.0.0] Re dei Pipistrelli (anche nell'Allenamento del boss)
const boss = {
  kind: "king", // [v2.2.0] king | guard (la Sentinella, mini-boss del settore 2)
  on: false,
  hp: 0,
  max: 0,
  phase: 1, // 1 | 2
  step: "intro", // intro | gap | warn | volley | swarm | dive | window | transition | dying
  t: 0, // s rimasti nel passo attuale
  attack: "", // attacco in corso: volley | swarm | dive
  attacksLeft: 0, // attacchi prima della prossima finestra
  n: 0, // attacchi fatti (sale del seme)
  x: 240, // centro del boss
  y: 130,
  hoverT: 0,
  diveX: 240, // centro della colonna della picchiata
  diveY: 0, // quanto è sceso (0 = in alto)
  diving: 0, // 0 = no, 1 = scende, -1 = risale
  dives: 0, // picchiate rimaste nella serie (fase 2: doppia)
  swarmT: 0,
  coinT: 0,
  coinN: 0,
  hurt: 0, // lampo del colpo subito (solo grafica)
  lastDive: false,
  corrupt: 0, // 0-1: quanto la fase 2 corrompe schermo e musica (solo presentazione)
  hits: 0, // colpi ricevuti nella partita (per il riepilogo)
  time: 0, // s di scontro
  hint: "" // suggerimento del mini-tutorial in corso
};
