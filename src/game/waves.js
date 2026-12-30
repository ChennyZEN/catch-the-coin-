/* Catch the Coin - ondate disegnate a mano e percorso sicuro
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
  const narrow = tier >= 2 && (!fairPlayMode() || curveStage() + 1 >= CONFIG.narrowStairsStage);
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
  const tier = curveStage() >= 4 ? 2 : curveStage() >= 2 ? 1 : 0; // [v2.1.0]
  let pool = Object.keys(PATTERNS).filter((id) => {
    const pattern = PATTERNS[id];
    return curveStage() >= (fairPlayMode() ? pattern.fairFrom ?? pattern.from : pattern.from);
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
    it.speedMul = expBatSpeedMul(); // [v2.1.0] la scia guida scende insieme alla sua fila (1 di norma)
    items.push(it);
  });
  // monete "da rischio" in zone raggiungibili solo con abilità
  for (const b of plan.bonus) {
    if (plan.path[b.row] === b.col) continue;
    const it = makeItem(b.col * colW + colW / 2 - CONFIG.itemSize / 2, "coin");
    it.y = -CONFIG.itemSize - b.row * rowGap;
    items.push(it);
  }
  calmTimer = CONFIG.calmTime + expCalmAdd() + plan.rows.length * rowTime; // [v2.0.0] dono "Respiro"
}
function startStage() {
  useRng(100000 + stage);
  prevTheme = theme;
  theme = stage % BIOMES; // [v1.9.2] 5 ambienti: Grotta, Notte, Tempesta, Fuoco, Ghiaccio, poi da capo
  if (mode === "expedition") theme = expTheme(); // [v2.0.0] un ambiente per settore
  themeFade = 0;
  codexSeen("biome_" + theme); // [v1.7.2]
  if (mode === "zen") {
    wavePlan = null;
    waveGap = Math.floor(rnd() * CONFIG.waveColumns);
  } else {
    wavePlan = buildWavePlan();
    waveGap = wavePlan.path[0];
  }
  waveTimer = fairPlayMode() && curveStage() < 5 ? CONFIG.waveWarningEarly : CONFIG.waveWarning;
  waveTimer += expWarnAdd(); // [v2.2.0] "Occhio di falco" (0 di norma)
  wavePending = true;
  bannerText = t("stage") + " " + (stage + 1);
  // [v2.0.0] in Spedizione il primo stage di un settore annuncia il settore
  if (mode === "expedition" && stage % CONFIG.expStagesPerSector === 0)
    bannerText = t("exp_sector") + " " + (exped.sector + 1);
  bannerTimer = waveTimer + 0.4;
  windTimer = Math.max(windTimer, 4);
  if (expSoft()) expGiveShield(); // [v2.1.0] Esploratore: uno scudo a ogni stage
  SFX.warning();
  applyMusicRate();
}
