/* Catch the Coin - [v2.1.0] ripresa della Spedizione
   Script classico (non modulo ES), caricato dopo src/modes/expedition-levels.js.

   Il gioco salva da solo tra un settore e l'altro: alla scelta della carta, subito dopo la scelta e
   davanti al Re. Mai a metà settore: chi chiude riparte dall'inizio dell'ultimo tratto.
   Una sola corsa sospesa, nella chiave "ctcRun", separata dai progressi: le versioni precedenti la
   ignorano e i progressi esportati non la contengono. Sparisce quando la corsa finisce, quando la
   si abbandona, quando se ne inizia un'altra e quando si azzerano o importano i progressi.

   Dopo un aggiornamento: una corsa con lo stesso RUN_SAVE_V si riprende; se il formato cambia, o se
   i numeri non tornano con le regole attuali (monete per stage, carte), viene ignorata.
   Il seme e tutto ciò che decide la partita sono salvati: ripresa e corsa continua sono identiche. */
const RUN_KEY = "ctcRun";
const RUN_SAVE_V = 1;
const RUN_COUNTS = ["coins", "gold", "powerups", "shieldSaves", "grazes", "fevers", "bestStreak"];

// ---- FOTOGRAFIA DELLA CORSA ----
function captureRun(phase) {
  const counts = {};
  for (const k of RUN_COUNTS) counts[k] = run[k];
  return {
    v: RUN_SAVE_V,
    offerV: exped.offerV, // [v2.2.0] regole dell'offerta (manca nelle corse salvate dalla v2.1.0)
    phase, // choice | sector | boss
    seed: exped.seed,
    level: exped.level,
    sector: exped.sector,
    picks: exped.picks.slice(),
    secondUsed: exped.secondUsed,
    carry: exped.scoreCarry,
    aegis: exped.aegisT, // [v2.2.0]
    score,
    coins: coinsCaught,
    stage,
    time: runTime,
    run: counts,
    perfect: perfectRun,
    x: player.x,
    shield,
    streak,
    fever: [feverMeter, feverTimer],
    bonus: [magnetTimer, slowTimer, slowCur, invuln],
    graze: [grazeChain, grazeTimer],
    spawn: [spawnIndex, spawnTimer],
    wind: [windState, windDir, windT, windTimer, windCur, windTarget, gustIndex]
  };
}
// Funzione pura: true se la corsa salvata è completa e coerente. rules = { stageCoins, perSector, sectors }
function validRunSave(o, rules) {
  if (!isRecordObj(o) || o.v !== RUN_SAVE_V) return false;
  const num = (v, min, max) => typeof v === "number" && v >= min && v <= max;
  const nums = (a, limits) => Array.isArray(a) && a.length === limits.length && limits.every(([lo, hi], i) => num(a[i], lo, hi));
  if (!isCount(o.seed) || o.seed < 1 || o.seed > 4294967295) return false;
  if (o.offerV !== undefined && o.offerV !== 1 && o.offerV !== 2) return false; // [v2.2.0]
  if (!Number.isInteger(o.level) || o.level < -1 || o.level > EXP_ASC_MAX) return false;
  // settore, scelte e monete devono corrispondere al punto in cui si salva
  const S = rules.sectors;
  const okPhase =
    (o.phase === "choice" && o.sector >= 0 && o.sector <= S - 2) ||
    (o.phase === "sector" && o.sector >= 1 && o.sector <= S - 1) ||
    (o.phase === "boss" && o.sector === S);
  if (!okPhase || !Number.isInteger(o.sector)) return false;
  const choices = Math.min(o.sector, S - 1);
  const stageAt = rules.perSector * (o.phase === "choice" ? o.sector + 1 : o.sector);
  const perStage = rules.stageCoins(o.level); // due monete nello stesso passo possono superare di poco la soglia
  if (o.stage !== stageAt || !isCount(o.coins) || Math.floor(o.coins / perStage) !== stageAt) return false;
  if (!Array.isArray(o.picks) || o.picks.length !== choices) return false;
  for (const id of o.picks) {
    const c = Object.prototype.hasOwnProperty.call(EXP_CARD_BY_ID, id) && EXP_CARD_BY_ID[id];
    if (!c || o.picks.filter((p) => p === id).length > c.max) return false;
  }
  if (!isRecordObj(o.run) || !RUN_COUNTS.every((k) => isCount(o.run[k]))) return false;
  if (![o.score, o.perfect, o.streak].every(isCount) || !isDuration(o.time)) return false;
  if (typeof o.shield !== "boolean" || typeof o.secondUsed !== "boolean") return false;
  if (o.aegis !== undefined && !num(o.aegis, 0, 60)) return false; // [v2.2.0]
  if (!num(o.carry, 0, 1) || !num(o.x, 0, FIELD_W)) return false;
  if (!nums(o.fever, [[0, 1], [0, 60]]) || !nums(o.bonus, [[0, 60], [0, 60], [0, 1], [0, 10]])) return false;
  if (!nums(o.graze, [[0, 1e6], [0, 60]]) || !nums(o.spawn, [[0, 1e6], [0, 60]])) return false;
  if (!isCount(o.spawn[0]) || !isCount(o.graze[0])) return false;
  const w = o.wind;
  if (!Array.isArray(w) || w.length !== 7 || !["idle", "warn", "gust"].includes(w[0]) || !isCount(w[6])) return false;
  return nums(w.slice(1, 6), [[-1, 1], [-1, 60], [-1, 60], [-1000, 1000], [-1000, 1000]]);
}

// ---- SCRITTURA E LETTURA ----
function saveRun(phase) {
  if (mode !== "expedition") return;
  try {
    saves.set(RUN_KEY, JSON.stringify(captureRun(phase)));
  } catch (e) {} // spazio esaurito: si gioca lo stesso, senza ripresa
  saveStats(); // le monete raccolte fin qui restano anche se il telefono chiude il gioco
}
function clearRunSave() {
  try {
    saves.remove(RUN_KEY);
  } catch (e) {}
}
function loadRunSave() {
  try {
    const o = JSON.parse(saves.get(RUN_KEY));
    const rules = { stageCoins: expStageCoins, perSector: CONFIG.expStagesPerSector, sectors: CONFIG.expSectors };
    // un livello non ancora sbloccato su questo profilo non si riprende
    return validRunSave(o, rules) && o.level <= expMaxLevel() ? o : null;
  } catch (e) {
    return null;
  }
}

// ---- RIPRESA ----
function resumeRun() {
  const o = loadRunSave();
  if (!o) return false;
  if (selectedMode !== "expedition") selectMode("expedition");
  mode = "expedition";
  resetGame();
  startExpedition(o.seed, o.level);
  exped.sector = o.sector;
  exped.picks = o.picks.slice();
  exped.choices = o.picks.length;
  exped.secondUsed = o.secondUsed;
  exped.scoreCarry = o.carry;
  exped.aegisT = o.aegis || 0; // [v2.2.0]
  score = displayScore = o.score;
  coinsCaught = o.coins;
  stage = o.stage;
  runTime = o.time;
  for (const k of RUN_COUNTS) run[k] = o.run[k];
  perfectRun = o.perfect;
  player.x = Math.min(FIELD_W - player.w, o.x);
  shield = o.shield && !expNoShield();
  streak = o.streak;
  [feverMeter, feverTimer] = o.fever;
  [magnetTimer, slowTimer, slowCur, invuln] = o.bonus;
  [grazeChain, grazeTimer] = o.graze;
  [spawnIndex, spawnTimer] = o.spawn;
  [windState, windDir, windT, windTimer, windCur, windTarget, gustIndex] = o.wind;
  // fino al VIA resta lo sfondo del settore appena superato
  theme = prevTheme = exped.sectorTheme[Math.max(0, o.phase === "choice" ? o.sector : o.sector - 1)];
  restartGameMusic();
  applyMusicRate();
  if (o.phase === "choice") {
    exped.phase = "choice";
    exped.offerV = o.offerV || 1; // [v2.2.0]
    exped.offer = buildExpOffer(); // dal seme: le stesse 3 carte
    state = "expchoice";
    return true;
  }
  if (o.phase === "boss") {
    exped.phase = "boss";
    exped.pendingBoss = true;
  } else exped.pendingStage = true;
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
  return true;
}
