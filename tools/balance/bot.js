/* Catch the Coin - bot di bilanciamento [v1.8.0]
   Un "giocatore robot" gioca centinaia di partite con 4 profili di abilità e un "oracolo"
   controlla a ogni morte se esisteva una via di fuga. Non modifica i file del gioco:
   li carica in una sandbox Node (stessa base di tests/harness.js) e li guida con il ciclo vero
   del gioco (passo fisso), quindi i risultati sono gli stessi a qualsiasi frame rate.
   Uso: vedi tools/balance/run.js (npm run balance / npm run balance:quick). */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { makeContext } = require("../../tests/harness.js");

const ROOT = path.join(__dirname, "..", "..");
const GAME_FILES = require("../game-files.js").scriptFiles(ROOT); // [v1.9.4] da index.html

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/* Profili di abilità: ipotesi sui riflessi umani. NON cambiarli tra una versione e l'altra,
   altrimenti i report non sono più confrontabili (se cambiano, aumenta BOT_VERSION). */
const BOT_VERSION = 1;
const SKILLS = {
  principiante: { caution: 0.8, react: 0.3, noise: 16, antic: 0.8, horizon: 1.0, every: 0.1, margin: 3, lapse: 0.02, greed: 1.2, zigExact: false, warnSeen: false },
  medio: { caution: 1.0, react: 0.26, noise: 12, antic: 0.8, horizon: 1.15, every: 0.08, margin: 4, lapse: 0.015, greed: 1.0, zigExact: false, warnSeen: true },
  esperto: { caution: 1.0, react: 0.19, noise: 6, antic: 0.92, horizon: 1.4, every: 0.05, margin: 5, lapse: 0.005, greed: 0.9, zigExact: true, warnSeen: true },
  ottimo: { caution: 0.5, react: 0.0, noise: 0, antic: 1, horizon: 1.8, every: 0.05, margin: 3, lapse: 0, greed: 0.6, zigExact: true, warnSeen: true }
};

/* Carica il gioco in una sandbox pulita; Math.random diventa riproducibile (seme per partita) */
function loadGame(variantCode) {
  const ctx = makeContext({ ctcSettings: JSON.stringify({ welcomeDone: true }) });
  const sm = Object.create(Math);
  ctx.Math = sm;
  for (const f of GAME_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  vm.runInContext(
    `{ const _sw = spawnWave; spawnWave = function () { const n = items.length; _sw();
         for (let i = n; i < items.length; i++) items[i].wave = wavePlan ? wavePlan.id : "zen"; }; }
     { const _er = endRun; endRun = function (r) { globalThis.__endReason = r; _er(r); }; }
     { const _u = update; update = function (dt) {
         if (globalThis.__pre) globalThis.__pre(dt);
         _u(dt);
         if (globalThis.__post) globalThis.__post(dt); }; }`,
    ctx
  );
  if (variantCode) vm.runInContext(variantCode, ctx); // prove di bilanciamento senza toccare i file
  const h = vm.runInContext(
    `({ get state(){return state}, get items(){return items}, get player(){return player},
        get stage(){return stage}, get windState(){return windState}, get windCur(){return windCur},
        get feverTimer(){return feverTimer}, get slowCur(){return slowCur}, get runTime(){return runTime},
        get score(){return score}, get run(){return run}, get nightAmt(){return nightAmt},
        selectMode, startGame, currentFall, currentPlayerSpeed,
        batBox: () => (typeof batHitboxNow === "function" ? batHitboxNow() : CONFIG.batHitbox), // [v1.8.0]
        STEP: typeof STEP === "number" ? STEP : 1 / 60, // versioni senza passo fisso (fino alla v1.7.2)
        hopX: typeof hopX === "function" ? hopX : null, // [v2.2.0] salto del guizzo (assente prima della v2.2.0)
        setTarget: (v) => { targetX = v; }, CONFIG })`,
    ctx
  );
  h.ctx = ctx;
  h.math = sm;
  h.loop = ctx.__rafQueue[0];
  return h;
}

/* ---------- il robot ---------- */
function makeBot(skill, rng) {
  const S = SKILLS[skill];
  const hist = []; // istantanee degli oggetti (per il tempo di reazione)
  const noiseOf = new WeakMap();
  let lastDecision = -1;
  let target = null;
  let frozenUntil = -1;
  let t = 0;

  function gauss() {
    let u = 0, v = 0;
    while (u === 0) u = rng();
    v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function snapshot(h) {
    return h.items.map((it) => ({
      ref: it, kind: it.kind, bad: it.bad, power: it.power, size: it.size, x: it.x, y: it.y,
      baseX: it.baseX, amp: it.amp, age: it.age, phase: it.phase, delay: it.delay, speedMul: it.speedMul,
      hopTo: it.hopTo
    }));
  }

  function step(h, dt) {
    t += dt;
    // il robot "guarda" lo schermo 60 volte al secondo, come un monitor normale
    if (!hist.length || t - hist[hist.length - 1].t >= 1 / 60 - 1e-9)
      hist.push({ t, items: snapshot(h), fall: h.currentFall() * h.slowCur });
    while (hist.length > 2 && hist[1].t <= t - S.react - 0.02) hist.shift();
    if (t < frozenUntil) return;
    if (S.lapse && rng() < S.lapse * dt) {
      frozenUntil = t + 0.3 + rng() * 0.25; // distrazione: per un attimo non corregge
      return;
    }
    if (S.every && t - lastDecision < S.every) return;
    lastDecision = t;

    // cosa "vede" il robot: lo stato di react secondi fa
    let snap = hist[0];
    for (const s of hist) if (s.t <= t - S.react + 1e-9) snap = s;
    const age = t - snap.t;
    const fall = snap.fall;
    const p = h.player;
    const pW = p.w * h.CONFIG.playerHitbox;
    const pOff = (p.w - pW) / 2;
    const pTop = p.y + (p.h - p.h * h.CONFIG.playerHitbox) / 2;
    const pBot = pTop + p.h * h.CONFIG.playerHitbox;
    const night = h.nightAmt > 0.5 && skill !== "ottimo";
    const pcx = p.x + p.w / 2;

    const objs = [];
    for (const o of snap.items) {
      let n = noiseOf.get(o.ref);
      if (n === undefined) {
        n = gauss();
        noiseOf.set(o.ref, n);
      }
      let sigma = S.noise;
      if (night) {
        const dist = Math.hypot(o.x - pcx, o.y - p.y);
        if (dist > h.CONFIG.nightLight) sigma *= 2.5;
      }
      if (o.delay > 0 && !o.bad) continue;
      const warned = o.delay > 0;
      if (warned && !S.warnSeen) continue; // il principiante non legge il segnale "!"
      // anticipa il movimento per il tempo di reazione
      const advance = age * S.antic;
      let y = o.y + (warned ? 0 : fall * o.speedMul * advance);
      const closeness = Math.min(1, Math.max(0.25, (p.y - y) / 320)); // vicino al personaggio si vede meglio
      objs.push({ ...o, y, nx: n * sigma * closeness, warned, delayLeft: warned ? Math.max(0, o.delay - advance) : 0 });
    }

    const maxV = h.currentPlayerSpeed();
    const W = 480;
    const C = h.CONFIG;
    // pre-calcolo: per ogni oggetto, funzione posizione(t)
    const bh = 30 * h.batBox(), bo = (30 - bh) / 2;
    const bats = objs.filter((o) => o.bad);
    const coins = objs.filter((o) => !o.bad);
    function hitAt(l, r, tt) {
      let minGap = Infinity;
      for (const o of bats) {
        const live = Math.max(0, tt - o.delayLeft);
        const top = o.y + fall * o.speedMul * live + bo;
        if (top + bh < pTop || top > pBot) continue;
        let bl, br;
        if (o.kind === "zig") {
          if (S.zigExact) {
            bl = o.baseX + Math.sin((o.age + live) * 3.2 + o.phase) * o.amp + o.nx + bo;
            br = bl + bh;
          } else {
            bl = o.baseX - o.amp + bo + o.nx;
            br = o.baseX + o.amp + bo + bh + o.nx;
          }
        } else if (o.kind === "hop" && S.warnSeen && h.hopX) {
          // [v2.2.0] chi legge i segnali sa in quale corsia salterà; il principiante guarda solo dov'è adesso
          bl = h.hopX(o.baseX, o.hopTo, o.y + fall * o.speedMul * live) + bo + o.nx;
          br = bl + bh;
        } else {
          bl = o.x + bo + o.nx;
          br = bl + bh;
        }
        const gap = Math.max(bl - r, l - br);
        if (gap < -S.margin * 0 && l < br + S.margin && r > bl - S.margin) return -1;
        if (gap < minGap) minGap = gap;
      }
      return minGap;
    }
    function coinAt(l, r, tt, taken) {
      let g = 0;
      for (let i = 0; i < coins.length; i++) {
        if (taken & (1 << (i % 30))) continue;
        const o = coins[i];
        const top = o.y + fall * o.speedMul * tt;
        if (top + o.size < pTop || top > pBot) continue;
        const ol = o.x + o.nx;
        if (l < ol + o.size && r > ol) g += o.kind === "gold" ? 5 : o.power ? 4 : 1;
      }
      return g;
    }
    const dts = 1 / 30, sub = 3, steps = Math.max(1, Math.round(S.horizon / (dts * sub)));
    const moves = [-220, -110, -45, 0, 45, 110, 220];
    let beam = [{ px: p.x, vx: p.vx, first: null, dead: Infinity, gain: 0, risk: 0, moved: 0 }];
    for (let d = 0; d < steps; d++) {
      const next = [];
      for (const n of beam) {
        if (n.dead < Infinity) { next.push(n); continue; }
        for (const m of moves) {
          const tx = Math.max(0, Math.min(W - p.w, n.px + m));
          let px = n.px, vx = n.vx, dead = Infinity, gain = n.gain, risk = n.risk;
          for (let k = 1; k <= sub; k++) {
            const tt = (d * sub + k) * dts;
            const desired = Math.max(-maxV, Math.min(maxV, (tx - px) * C.followGain));
            vx += (desired - vx) * (1 - Math.exp(-C.accel * dts));
            px = Math.max(0, Math.min(W - p.w, px + vx * dts));
            const l = px + pOff, r = l + pW;
            const g = hitAt(l, r, tt);
            if (g < 0) { dead = tt; break; }
            if (g < 40) risk += (40 - g) / 40;
            if (k === sub) gain += coinAt(l, r, tt, 0) / (1 + tt) * S.greed;
          }
          next.push({ px, vx, first: n.first === null ? tx : n.first, dead, gain, risk, moved: n.moved + Math.abs(m) });
        }
      }
      next.sort((a, b) => (a.dead === b.dead ? 0 : b.dead - a.dead) || (b.gain - b.risk * S.caution) - (a.gain - a.risk * S.caution) || (a.moved - b.moved));
      // tieni i migliori, senza doppioni sulla stessa posizione
      const seen = new Set();
      beam = [];
      for (const n of next) {
        const key = Math.round(n.px / 20); // una sola strada per ogni zona dello schermo: niente miopia
        if (seen.has(key)) continue;
        seen.add(key);
        beam.push(n);
        if (beam.length >= 30) break;
      }
    }
    const best = { cx: beam[0].first === null ? p.x : beam[0].first };
    if (target === null || Math.abs(best.cx - target) > 4) target = best.cx;
    h.setTarget(target);
  }
  return { step };
}

/* ---------- oracolo: esisteva una via di fuga? ----------
   Le traiettorie dei pipistrelli non dipendono dal giocatore, quindi si può verificare a posteriori
   se, partendo dalla posizione reale di k secondi prima, un movimento possibile evitava tutto. */
function escapable(buf, hz, secs, h) {
  const C = h.CONFIG, W = 480, pw = C.playerW, step = 2;
  const pl = (pw * (1 - C.playerHitbox)) / 2, pW = pw * C.playerHitbox;
  const ph = C.playerH, pTop = 640 - ph - 10 + (ph * (1 - C.playerHitbox)) / 2, pBot = pTop + ph * C.playerHitbox;
  const n = buf.length, start = Math.max(0, n - Math.round(secs * hz) - 1);
  const cells = Math.floor((W - pw) / step) + 1;
  let reach = new Uint8Array(cells);
  reach[Math.max(0, Math.min(cells - 1, Math.round(buf[start].px / step)))] = 1;
  const dt = 1 / hz;
  for (let f = start + 1; f < n; f++) {
    const fr = buf[f];
    const lo = Math.floor(((fr.wind - fr.v) * dt) / step), hi = Math.ceil(((fr.wind + fr.v) * dt) / step);
    const nx = new Uint8Array(cells);
    for (let c = 0; c < cells; c++) if (reach[c]) for (let d = lo; d <= hi; d++) { const k = c + d; nx[k < 0 ? 0 : k >= cells ? cells - 1 : k] = 1; }
    let any = false;
    for (let c = 0; c < cells; c++) {
      if (!nx[c]) continue;
      const l = c * step + pl, r = l + pW;
      for (const b of fr.bats) if (l < b[1] && r > b[0] && pTop < b[3] && pBot > b[2]) { nx[c] = 0; break; }
      if (nx[c]) any = true;
    }
    if (!any) return false;
    reach = nx;
  }
  return true;
}


/* ---------- una partita ----------
   fps = frequenza dei frame simulati: con il passo fisso il risultato non deve cambiare */
function playOne(opts) {
  const { skill, seed, mode = "classic", fps = 60, capSec = 900, variant } = opts;
  const h = loadGame(variant);
  h.math.random = mulberry32(seed);
  const bot = makeBot(skill, mulberry32(seed ^ 0x9e3779b9));
  const hz = Math.round(1 / h.STEP);
  const exp = { wave: 0, gust: 0, night: 0, fever: 0, normal: 0 };
  const waves = new Set();
  const buf = [];
  let before = null;
  let death = null;
  const C = h.CONFIG;
  h.ctx.__pre = (dt) => {
    if (h.state !== "playing") { before = null; return; }
    bot.step(h, dt); // il robot decide in tempo di gioco, non di schermo
    before = h.items.filter((it) => it.bad);
    const onWave = h.items.some((it) => it.wave && it.bad);
    if (onWave) {
      exp.wave += dt;
      for (const it of h.items) if (it.wave && it.bad) waves.add(it.wave + "#" + h.stage);
    }
    const gust = h.windState === "gust";
    const night = h.nightAmt > 0.5;
    if (gust) exp.gust += dt;
    if (night) exp.night += dt;
    if (h.feverTimer > 0) exp.fever += dt;
    if (!onWave && !gust && !night && !(h.feverTimer > 0)) exp.normal += dt;
  };
  // impronta degli oggetti generati (tipo, posizione, passo): serve al test sul frame rate
  const seen = new WeakSet();
  let spawned = 0, trace = 2166136261;
  const mix = (str) => { for (let i = 0; i < str.length; i++) trace = Math.imul(trace ^ str.charCodeAt(i), 16777619) >>> 0; };
  h.ctx.__post = () => {
    if (h.runTime <= capSec) {
      for (const it of h.items) {
        if (seen.has(it)) continue;
        seen.add(it);
        spawned++;
        mix(`${it.kind}:${it.x.toFixed(2)}:${Math.round(h.runTime * hz)}|`);
      }
    }
    if (!before) return;
    const bh = 30 * h.batBox(), bo = (30 - bh) / 2; // la hitbox può cambiare con lo stage
    buf.push({
      px: h.player.x,
      v: h.currentPlayerSpeed(),
      wind: h.windCur,
      bats: h.items
        .filter((it) => it.bad && it.delay <= 0)
        .map((it) => [it.x + bo, it.x + bo + bh, it.y + bo, it.y + bo + bh])
    });
    if (buf.length > hz * 3) buf.shift();
    if (h.state === "dying" && h.ctx.__endReason === "bat" && !death) {
      const after = new Set(h.items);
      const p = h.player;
      let killer = null, bestD = Infinity;
      for (const it of before) {
        if (after.has(it)) continue;
        const d = Math.abs(it.x + it.size / 2 - (p.x + p.w / 2)) + Math.abs(it.y - p.y);
        if (d < bestD) { bestD = d; killer = it; }
      }
      death = {
        kind: killer ? killer.kind : "?",
        wave: killer && killer.wave ? killer.wave : null,
        stage: h.stage + 1,
        gust: h.windState === "gust",
        night: h.nightAmt > 0.5,
        fever: h.feverTimer > 0,
        t: +h.runTime.toFixed(2),
        escapable1: escapable(buf, hz, 1.0, h),
        escapable2: escapable(buf, hz, 2.0, h)
      };
    }
  };
  h.ctx.__endReason = null;
  h.selectMode(mode);
  h.startGame();
  const frameMs = 1000 / fps;
  let tm = 0;
  let frames = 0;
  let errors = 0;
  while (h.state !== "gameover" && h.runTime < capSec) {
    tm += frameMs;
    try {
      h.loop(tm);
    } catch (e) {
      errors++;
      if (errors > 3) break;
    }
    if (++frames % 600 === 0) h.ctx.__rafQueue.length = 0; // la coda dei frame non serve
  }
  return {
    seed, skill, fps, mode,
    seconds: +h.runTime.toFixed(2),
    capped: h.state !== "gameover",
    score: h.score,
    coins: h.run.coins,
    gold: h.run.gold,
    stage: h.stage + 1,
    grazes: h.run.grazes,
    fevers: h.run.fevers,
    shieldSaves: h.run.shieldSaves,
    waves: [...waves].map((w) => w.split("#")[0]),
    spawned, trace: trace.toString(16),
    exp, death, errors
  };
}

module.exports = { playOne, loadGame, SKILLS, BOT_VERSION, mulberry32, makeBot, escapable }; // [v2.0.0] + makeBot, escapable (bot della Spedizione)
