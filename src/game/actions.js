/* Catch the Coin - azioni: avvio, fine, pausa, schermo intero
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
  resetBoss(); // [v2.0.0] il boss e la corruzione non sopravvivono alla partita
  clearExped(); // [v2.1.0] nemmeno carte, livello e mezzi punti della Spedizione
  clearMovement(); // [v2.1.0] né i tasti rimasti premuti
}
function startGame() {
  mode = selectedMode;
  dailyKey = todayKey();
  dailySeed = hashString("ctc-" + dailyKey);
  resetGame();
  if (mode === "expedition") {
    clearRunSave(); // [v2.1.0] una corsa nuova sostituisce quella sospesa
    startExpedition(); // [v2.0.0] seme nuovo, livello scelto nella schermata della Spedizione
  }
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
  if (state === "dying" || state === "gameover") return; // [v2.1.0] una sola fine per partita
  state = "dying";
  if (mode === "expedition") clearRunSave(); // [v2.1.0] corsa finita: non si può più riprendere
  if (reason === "time") {
    dyingTimer = 0.9;
    playerHidden = false;
    wavePending = false;
    bannerText = t("times_up");
    bannerTimer = 1.1;
    SFX.warning();
  } else if (reason === "win") {
    // [v2.0.0] Re dei Pipistrelli sconfitto: il personaggio resta in piedi
    dyingTimer = 1.2;
    playerHidden = false;
    wavePending = false;
    bannerText = t("exp_victory");
    bannerTimer = 1.4;
    SFX.record();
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
  const prev = mode === "daily" ? stats.daily[dailyKey] || 0 : bestFor(mode);
  newRecord = score > prev;
  if (newRecord) {
    if (mode === "daily") stats.daily[dailyKey] = score;
    else if (expSoft()) stats.expx.xBest = score; // [v2.1.0] record a parte
    else stats.best[mode] = score;
  }
  if (mode === "expedition") expFinish(); // [v2.0.0] statistiche separate, titoli, skin del Re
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
  if (kind === "magnet") magnetTimer = magnetDuration(); // [v2.0.0] con i doni della Spedizione
  if (kind === "slow") slowTimer = slowDuration();
  hudWarned[kind] = false; // [v1.8.3] nuova durata: l'avviso di scadenza può suonare di nuovo
  SFX.power();
  codexSeen(kind); // [v1.7.2]
}
