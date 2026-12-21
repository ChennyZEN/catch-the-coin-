/* Catch the Coin - hitbox ridotte e spawn equo
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
  if (bad) it.speedMul *= expBatSpeedMul(); // [v2.0.0] patto dell'avidità (1 fuori dalla Spedizione)
  if (kind === "fast") {
    it.speedMul = CONFIG.fastMul * expBatSpeedMul();
    // [v1.8.0] quando la caduta è rapida l'avviso dura di più: avviso + discesa >= fastWarnTotal
    const travel = (FIELD_H - 20) / (currentFall() * CONFIG.fastMul);
    it.delay = Math.max(CONFIG.fastWarning, CONFIG.fastWarnTotal - travel);
  }
  return it;
}
function pickBatKind() {
  if (curveStage() >= CONFIG.fastFrom && rnd() < CONFIG.fastChance) return "fast";
  if (curveStage() >= CONFIG.zigFrom && rnd() < CONFIG.zigChance) return "zig";
  return "bat";
}
// Il timer di generazione continua a scorrere: niente raffica alla ripresa.
// Le monete del percorso e i pipistrelli dell'ondata vengono creati da spawnWave.
function randomSpawnAllowed() {
  if (!fairPlayMode()) return true;
  if (wavePlan?.id === "checker" && curveStage() + 1 < CONFIG.checkerFullStage) {
    // Nelle prime Scacchiere distingui la scia di monete fino all'ultima fila.
    return !wavePending && calmTimer <= CONFIG.calmTime;
  }
  return !wavePending || curveStage() + 1 >= CONFIG.fullPressureStage;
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
    rPower < expPowerChance(CONFIG.powerupChance) // [v2.0.0] dono "Fortuna"
  ) {
    let kinds = mode === "zen" ? ["magnet", "slow"] : ["shield", "magnet", "slow"];
    if (expNoShield()) kinds = ["magnet", "slow"]; // [v2.0.0] patto del sangue: niente scudi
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
