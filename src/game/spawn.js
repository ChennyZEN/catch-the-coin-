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
  // [v2.2.0] il guizzo occupa la corsia di partenza, quella d'arrivo e lo spazio in mezzo
  const l = it.kind === "hop" ? Math.min(it.baseX, it.hopTo) : it.baseX;
  const r = it.kind === "hop" ? Math.max(it.baseX, it.hopTo) : it.baseX;
  return [l - CONFIG.playerW - pad, r + it.size + pad];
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
  const bad = kind === "bat" || kind === "zig" || kind === "fast" || kind === "hop";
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
  if (kind === "hop") {
    // [v2.2.0] lato del salto dal seme; se uscirebbe dal campo salta dall'altra parte
    const dir = rnd() < 0.5 ? -1 : 1;
    const to = x + dir * CONFIG.hopDist;
    it.hopTo = to < 0 || to > FIELD_W - size ? x - dir * CONFIG.hopDist : to;
  }
  if (bad) it.speedMul *= expBatSpeedMul(); // [v2.0.0] patto dell'avidità (1 fuori dalla Spedizione)
  if (kind === "fast") {
    it.speedMul = CONFIG.fastMul * expBatSpeedMul();
    // [v1.8.0] quando la caduta è rapida l'avviso dura di più: avviso + discesa >= fastWarnTotal
    // [v2.2.0] conta la velocità vera del pipistrello, con Ascensione e patto dell'avidità
    const travel = (FIELD_H - 20) / (currentFall() * it.speedMul);
    it.delay = Math.max(CONFIG.fastWarning, CONFIG.fastWarnTotal - travel) + expWarnAdd();
  }
  return it;
}
// [v2.2.0] posizione di un guizzo a una certa altezza: dritto, salto morbido, dritto
function hopX(from, to, y) {
  const k = Math.max(0, Math.min(1, (y - CONFIG.hopStart) / CONFIG.hopLen));
  return from + (to - from) * k * k * (3 - 2 * k);
}
function pickBatKind() {
  const hop = expHopChance();
  if (hop > 0 && rnd() < hop) return "hop"; // [v2.2.0] solo Spedizione: altrove non estrae numeri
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
