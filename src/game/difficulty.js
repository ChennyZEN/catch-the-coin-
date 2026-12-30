/* Catch the Coin - frenesia, ambienti e curva di difficoltà
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
  // [v2.0.0] in Spedizione gli stage sono più lunghi: la curva resta quella di Classic stage per stage
  // [v2.1.0] da Esploratore la curva sale al 60%
  if (mode === "expedition") return coinsCaught * (CONFIG.stageSize / stageSizeNow()) * expCurve();
  return coinsCaught * (mode === "zen" ? CONFIG.zenRamp : 1);
}
// [v2.0.0] monete per stage: in Spedizione di più, per una corsa di 5-7 minuti
function stageSizeNow() {
  return mode === "expedition" ? expStageCoins(exped.level) : CONFIG.stageSize;
}
// [v2.1.0] stage usato dalla curva (ondate, pipistrelli speciali, pressione): è lo stage vero in
// tutte le modalità, tranne da Esploratore, dove la curva resta indietro
function curveStage() {
  return expSoft() ? Math.floor(stage * CONFIG.expXCurve) : stage;
}
// [v1.8.2] stage parte da zero. Le soglie della curva sono i numeri visibili.
function fairPlayMode() {
  // [v1.9.1] l'Allenamento segue la curva Classic; [v2.0.0] anche la Spedizione
  return mode === "classic" || mode === "daily" || mode === "practice" || mode === "expedition";
}
function stageRamp(first, last) {
  return Math.max(0, Math.min(1, (curveStage() + 1 - first) / (last - first)));
}
function batHitboxNow() {
  if (!fairPlayMode())
    return curveStage() < CONFIG.batHitboxEarlyStages ? CONFIG.batHitboxEarly : CONFIG.batHitbox;
  const t = stageRamp(CONFIG.batHitboxEarlyStages, CONFIG.fullPressureStage);
  return CONFIG.batHitboxEarly + (CONFIG.batHitbox - CONFIG.batHitboxEarly) * t;
}
function currentPlayerSpeed() {
  // [v2.1.0] regola in src/game/rules.js: le carte moltiplicano la velocità DOPO il tetto della base
  // (prima il tetto annullava "Piedi leggeri" e il Patto della fretta). 1 fuori dalla Spedizione.
  return playerSpeedRule({
    progress: progress(),
    start: CONFIG.playerSpeed,
    gain: CONFIG.playerSpeedGain,
    max: CONFIG.playerSpeedMax,
    mul: expSpeedMul(),
    mulMax: EXP_LIMITS.speedMul
  });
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
  return i * expSpawnMul(); // [v2.0.0] 1 fuori dalla Spedizione
}
// [v1.7.0] partenza morbida: pochi pipistrelli all'inizio, poi la pressione sale
function effBadChance() {
  if (mode === "zen" || calmTimer > 0) return 0;
  let b = Math.min(CONFIG.badMax, CONFIG.badStart + progress() * CONFIG.badRamp);
  if (curveStage() >= 5) {
    const t = fairPlayMode() ? stageRamp(6, CONFIG.fullPressureStage) : 1;
    b = CONFIG.badTransition + (CONFIG.badLate - CONFIG.badTransition) * t;
  }
  if (feverActive()) b += CONFIG.feverBadAdd;
  return b * expBadMul(); // [v2.1.0] 1 fuori dalla Spedizione
}
function effGoldChance() {
  let g = (mode === "zen" ? CONFIG.zenGoldChance : CONFIG.goldChance) * expGoldMul(); // [v2.0.0]
  if (feverActive()) g = Math.min(0.5, g * CONFIG.feverGoldMul);
  return expGoldCap(g);
}
function comboMultiplier() {
  return Math.min(CONFIG.comboMax, 1 + Math.floor(streak / comboStepNow()));
}
// [v2.2.0] monete per ogni gradino di combo (meno col patto del branco)
function comboStepNow() {
  return expCount("p_pack") ? CONFIG.expPackCombo : CONFIG.comboStep;
}
// [v2.2.0] punti di una moneta prima dei moltiplicatori ("Tocco d'oro": in Frenesia valgono come l'oro)
function coinPoints(kind) {
  return kind === "gold" || (expCount("r_midas") && feverActive()) ? CONFIG.goldValue : 1;
}
function scoreMult() {
  return comboMultiplier() * (feverActive() ? CONFIG.feverMult : 1);
}

function addFever(amount) {
  if (feverActive() || mode === "practice") return; // [v1.9.1] niente Frenesia in Allenamento
  feverMeter = Math.min(1, feverMeter + amount * expFeverChargeMul()); // [v2.0.0] 1 fuori dalla Spedizione
  if (feverMeter >= 1) startFever();
}
function startFever() {
  feverTimer = feverDuration(); // [v2.0.0] CONFIG.feverTime fuori dalla Spedizione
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
  // [v2.0.0] dono "Sfioratore" e patto dell'avidità (neutri fuori dalla Spedizione)
  const pts = expPoints(
    (CONFIG.grazePoints + Math.min(grazeChain - 1, CONFIG.grazeChainMax) + expGrazeAdd()) *
      (feverActive() ? CONFIG.feverMult : 1)
  );
  score += pts;
  run.grazes++;
  if (mode !== "practice") {
    // [v1.9.1] l'Allenamento non tocca le statistiche
    stats.grazes++;
    stats.bestRunGrazes = Math.max(stats.bestRunGrazes, run.grazes);
  }
  addFever(CONFIG.grazeFever * expGrazeFeverMul());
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
  // [v2.0.0] patto della tempesta: vento in ogni settore della Spedizione (mai contro il boss)
  const active = (biomeActive() && theme === 2 && themeFade > 0.5 && !boss.on) || expWindAlways();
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
