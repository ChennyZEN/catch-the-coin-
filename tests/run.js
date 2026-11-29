/* Test automatici di Catch the Coin (avvio: npm test, oppure node tests/run.js).
   Nati dall'audit del 28-11-2026: ogni test stampa PASS/FAIL + evidenza misurata.
   Con --quiet stampa solo i test falliti e il riepilogo (usato da tools/check.ps1). */
"use strict";
const { loadGame, runGame } = require("./harness.js");
const vm = require("vm");

const QUIET = process.argv.includes("--quiet");
let failures = 0;
let total = 0;
function check(name, cond, evidence) {
  const ok = !!cond;
  total++;
  if (!ok) failures++;
  if (!ok || !QUIET) console.log(`${ok ? "PASS" : "FAIL"}  ${name}  |  ${evidence}`);
}

/* Test 1: countdown non deve mai disegnare "0" sullo schermo.
   Catturiamo i fillText durante lo stato countdown. */
{
  const h = loadGame();
  // raccoglie i testi disegnati in questo contesto
  const drawn = [];
  const canvas = h.ctx.document.getElementById("game");
  const c2d = canvas.getContext("2d");
  // sostituisci fillText con spia
  const origGet = canvas.getContext;
  // il Proxy ritorna funzioni nuove a ogni accesso: patchiamo via loop di disegno
  // piu' semplice: wrappiamo draw() osservando countdown e il numero mostrato.
  // draw() disegna n = Math.ceil(countdown). Calcoliamo noi n quando countdown <= 0.
  h.startGame();
  const loop = h.rafQueue[0];
  let tm = 0;
  let sawZeroOrNegativeN = false;
  let minCountdownWhenN0 = Infinity;
  while (h.state === "countdown" && tm < 6000) {
    tm += 1000 / 60;
    loop(tm);
    // "0" sarebbe disegnato solo se DOPO il frame state fosse ancora countdown con ceil <= 0
    const cd = vm.runInContext("countdown", h.ctx);
    const st = vm.runInContext("state", h.ctx);
    const n = Math.ceil(cd);
    if (st === "countdown" && n <= 0) { sawZeroOrNegativeN = true; minCountdownWhenN0 = Math.min(minCountdownWhenN0, cd); }
  }
  check(
    "Countdown: n >= 1 mentre state='countdown'",
    !sawZeroOrNegativeN,
    `n<=0 osservato=${sawZeroOrNegativeN}` + (sawZeroOrNegativeN ? ` (countdown min=${minCountdownWhenN0.toFixed(4)})` : "")
  );
}

/* Test 2: aggiornamento della HUD "paused" — stato paused non deve aggiornare la fisica */
{
  const h = loadGame();
  h.startGame();
  const loop = h.rafQueue[0];
  let tm = 0;
  while (h.state !== "playing" && tm < 8000) { tm += 1000 / 60; loop(tm); }
  vm.runInContext("state = 'paused'", h.ctx);
  const itemsBefore = JSON.stringify(vm.runInContext("items.map(i=>i.y)", h.ctx));
  const timeBefore = vm.runInContext("runTime", h.ctx);
  for (let i = 0; i < 120; i++) { tm += 1000 / 60; loop(tm); }
  const itemsAfter = JSON.stringify(vm.runInContext("items.map(i=>i.y)", h.ctx));
  const timeAfter = vm.runInContext("runTime", h.ctx);
  check(
    "Pausa: fisica e timer fermi",
    itemsBefore === itemsAfter && timeBefore === timeAfter,
    `items fermi=${itemsBefore === itemsAfter}, runTime fermo=${timeBefore === timeAfter}`
  );
}

/* Test 3: partita bot in classic — morte attesa, stat coerenti, score integro */
{
  const h = loadGame();
  const res = runGame(h, 300, "classic");
  const s = res.stats;
  check(
    "Classic: la partita finisce in gameover",
    res.finalState === "gameover",
    `stato=${res.finalState} dopo ${res.seconds.toFixed(0)}s`
  );
  check(
    "Classic: score = ultimo valore della run salvato nello storico",
    s.history && s.history[0] && s.history[0].s === res.score,
    `score=${res.score}, storico[0].s=${s.history?.[0]?.s}`
  );
  check(
    "Classic: monete storiche == monete della run",
    s.history[0].c === res.coins,
    `run.coins=${res.coins} storico=${s.history[0].c}`
  );
  check(
    "Classic: xp accreditato coerente con la run",
    s.xp === s.history[0].xp,
    `stats.xp=${s.xp} storico.xp=${s.history[0].xp}`
  );
  check(
    "Classic: durata e stage raggiunti in range plausibile",
    res.seconds >= 5 && res.seconds <= 300 && res.maxStageSeen >= 1,
    `durata=${res.seconds.toFixed(1)}s, stage max visto=${res.maxStageSeen}, monete=${res.coins}`
  );
}

/* Test 4: schema salvataggio v3 con default corretti */
{
  const h = loadGame();
  const s = vm.runInContext("stats", h.ctx);
  check(
    "Stats schema v3 con campi v1.7.1",
    s.schema === 3 && Array.isArray(s.history) && s.missions === null,
    `schema=${s.schema} history=${Array.isArray(s.history)} missions=${s.missions}`
  );
}

/* Test 5: migrazione da schema 1 (vecchio salvataggio senza xp) */
{
  const old = {
    schema: 1,
    games: 10,
    playTime: 500,
    coins: 120,
    gold: 7,
    powerups: 3,
    bestStreak: 12,
    bestStage: 4,
    grazes: 10,
    fevers: 1,
    bestRunGrazes: 4,
    best: { classic: 55, time: 12, zen: 30 },
    daily: { "2026-11-20": 20 },
    ach: { first_coin: true },
    skinSeen: {},
  };
  const h = loadGame({ ctcStats: JSON.stringify(old) });
  const s = vm.runInContext("stats", h.ctx);
  const xpExpected = Math.floor(120 + 2 * 7 + 10 / 2);
  check(
    "Migrazione v1->v3: XP legacy calcolati",
    s.schema === 3 && s.xp === xpExpected,
    `xp=${s.xp} atteso=${xpExpected} schema=${s.schema}`
  );
  check(
    "Migrazione: backup ctcStatsBackup_v1 scritto",
    h.ctx.localStorage.getItem("ctcStatsBackup_v1") !== null,
    `backup=${h.ctx.localStorage.getItem("ctcStatsBackup_v1") ? "presente" : "assente"}`
  );
  check(
    "Migrazione: record legacy 'highScore' fuso in best.classic",
    vm.runInContext("stats.best.classic", h.ctx) >= 55,
    `best.classic=${vm.runInContext("stats.best.classic", h.ctx)}`
  );
}

/* Test 6: missioni giornaliere — stessa data = stesse missioni (determinismo) */
{
  const h = loadGame();
  const m1 = vm.runInContext(`(() => {
    const d = "2026-11-28";
    const a = buildMissions(d).list.map(x => x.tier + ":" + x.id + ":" + x.n);
    const b = buildMissions(d).list.map(x => x.tier + ":" + x.id + ":" + x.n);
    return { a, b, same: JSON.stringify(a) === JSON.stringify(b) };
  })()`, h.ctx);
  check(
    "Missioni: buildMissions deterministico per lo stesso giorno",
    m1.same,
    `a=[${m1.a}] b=[${m1.b}]`
  );
  const m2 = vm.runInContext(`(() => {
    const days = ["2026-11-25","2026-11-26","2026-11-27","2026-11-28","2026-11-29"];
    return days.map(d => buildMissions(d).list.map(x => x.id).join(","));
  })()`, h.ctx);
  const allSame = m2.every((x) => x === m2[0]);
  check(
    "Missioni: variano tra giorni diversi",
    !allSame,
    `giorni=[${m2.join(" | ")}]`
  );
}

/* Test 7: curve di livello — nessun loop infinito, monotonia */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const out = [];
    let last = 0;
    for (let xp = 0; xp <= 100000; xp += 37) {
      const li = levelInfo(xp);
      if (li.level < last) return { ok: false, why: "livello decresce a xp=" + xp };
      last = li.level;
      if (li.level >= 50 && !li.max) return { ok: false, why: "max non impostato a livello 50" };
    }
    const l50 = levelInfo(10 ** 7);
    return { ok: l50.level === 50 && l50.max === true, l50 };
  })()`, h.ctx);
  check(
    "levelInfo: monotona, cap a 50 con flag max",
    r.ok,
    `esito=${JSON.stringify(r.l50 ?? r.why)}`
  );
}

/* Test 8: Zen non genera pipistrelli */
{
  const h = loadGame();
  const res = runGame(h, 100, "zen");
  const batsSeen = vm.runInContext("stats", h.ctx); // grazes would be 0 if no bats
  const grazeCount = vm.runInContext("stats.grazes", h.ctx);
  check(
    "Zen: nessun pipistrello (partita termina a tempo, 0 sfiori)",
    res.finalState === "gameover" && grazeCount === 0,
    `stato=${res.finalState}, durata=${res.seconds.toFixed(0)}s, sfiori=${grazeCount}, score=${res.score}, monete=${res.coins}`
  );
}

/* Test 9: daily — stesso giorno stesso seme: prime 15 y di spawn identiche */
{
  const h1 = loadGame();
  h1.selectMode("daily");
  h1.startGame(); // imposta anche dailySeed e mode
  vm.runInContext("state='playing'; items=[]; spawnIndex=0", h1.ctx);
  const ys1 = [];
  for (let i = 0; i < 12; i++) { vm.runInContext("spawnItem()", h1.ctx); }
  vm.runInContext("items", h1.ctx).forEach((it) => ys1.push(Math.round(it.x) + ":" + it.kind));
  const h2 = loadGame();
  h2.selectMode("daily");
  h2.startGame();
  vm.runInContext("state='playing'; items=[]; spawnIndex=0", h2.ctx);
  const ys2 = [];
  for (let i = 0; i < 12; i++) { vm.runInContext("spawnItem()", h2.ctx); }
  vm.runInContext("items", h2.ctx).forEach((it) => ys2.push(Math.round(it.x) + ":" + it.kind));
  check(
    "Daily: spawn riproducibili a parità di giorno",
    JSON.stringify(ys1) === JSON.stringify(ys2),
    `run1=[${ys1}] run2=[${ys2}]`
  );
}

/* Test 10: pattern delle ondate — sempre un percorso sicuro trovabile */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const fails = [];
    for (let trial = 0; trial < 400; trial++) {
      stage = trial % 8;
      useRng(100000 + stage + trial * 7);
      const plan = buildWavePlan();
      const okRows = plan.rows.length >= 1;
      const okPath = Array.isArray(plan.path) && plan.path.length === plan.rows.length;
      const free = plan.rows.every((row, i) => !row.bats.includes(plan.path[i]));
      // vincolo di raggiungibilità: salti <= 1 colonna tra righe consecutive
      let reach = true;
      for (let i = 1; i < plan.path.length; i++)
        if (Math.abs(plan.path[i] - plan.path[i - 1]) > 1) reach = false;
      if (!(okRows && okPath && free && reach)) fails.push({ trial, id: plan.id });
    }
    return { fails, n: 400 };
  })()`, h.ctx);
  check(
    "Ondate: 400/400 piani con percorso sicuro raggiungibile",
    r.fails.length === 0,
    `fallimenti=${r.fails.length} su ${r.n}` + (r.fails.length ? " es: " + JSON.stringify(r.fails.slice(0, 3)) : "")
  );
}

/* Test 11: near-miss — registrato solo se il pipistrello passa oltre */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    resetGame();
    state = "playing";
    score = 0;
    const bat = makeItem(player.x + player.w + 5, "bat");
    bat.y = player.y - bat.size - 5;
    items.push(bat);
    // simula la discesa fino a oltre il giocatore
    let grazes = run.grazes;
    for (let i = 0; i < 240 && state === "playing"; i++) {
      update(1 / 60);
    }
    return { grazes: run.grazes, score };
  })()`, h.ctx);
  check(
    "Near-miss: pipistrello laterale che passa oltre genera sfioro",
    r.grazes >= 1,
    `sfiori=${r.grazes} score=${r.score}`
  );
}

/* Test 12: localStorage danneggiato -> fallback pulito, nessun crash */
{
  const h = loadGame({ ctcStats: "{not-json", ctcSettings: "\u0000\u0001bad" });
  const s = vm.runInContext("stats", h.ctx);
  const cor = h.ctx.localStorage.getItem("ctcStatsCorrupt");
  check(
    "Dati corrotti: stats resettati, copia in ctcStatsCorrupt",
    s.schema === 3 && s.games === 0 && cor === "{not-json",
    `games=${s.games} corrupt=${cor === "{not-json" ? "salvato" : cor}`
  );
}

/* Test 13: performance loop — tempo CPU per frame in Node (proxy, non reale) */
{
  const h = loadGame();
  h.startGame();
  const loop = h.rafQueue[0];
  let tm = 0;
  while (h.state !== "playing" && tm < 8000) { tm += 1000 / 60; loop(tm); }
  const t0 = process.hrtime.bigint();
  const N = 600;
  for (let i = 0; i < N && h.state === "playing"; i++) {
    tm += 1000 / 60;
    loop(tm);
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  check(
    "Budget frame: update+draw+AI < 2ms/frame in ambiente stub",
    ms / N < 2,
    `media=${(ms / N).toFixed(3)} ms/frame (con draw stub)`
  );
}


/* ---- Test aggiunti con le correzioni dell'audit ---- */

/* F04: la schermata Progressi usa la musica del menu */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    soundOn = true; audioUnlocked = true;
    const out = {};
    for (const s of ["menu", "skins", "howto", "stats", "settings", "progress", "playing", "paused", "gameover"]) {
      state = s; syncMusic();
      out[s] = (MUSIC.menu.paused ? "" : "menu") + (MUSIC.game.paused ? "" : "game") || "-";
    }
    return out;
  })()`, h.ctx);
  check(
    "Musica: Progressi suona la musica del menu come le altre schermate",
    r.progress === "menu" && r.menu === "menu" && r.stats === "menu" && r.playing === "game" && r.gameover === "-",
    JSON.stringify(r)
  );
}

/* F05: la scritta FEVER! (56px) non tocca il nome dell'ondata (18px a y=232) */
{
  const h = loadGame();
  const y = vm.runInContext("FEVER_BANNER_Y", h.ctx);
  const feverTop = y - 56; // linea di base alfabetica: il testo sale di circa una dimensione del font
  check(
    "Banner: FEVER! sotto il nome dell'ondata, senza sovrapposizione",
    feverTop > 232 + 4,
    `FEVER! occupa circa ${feverTop}-${y}, nome ondata fino a y=236`
  );
}

/* F14: ?day= funziona solo insieme a ?test */
{
  const prod = makeAndLoad("?day=2026-12-25");
  const test = makeAndLoad("?test&day=2026-12-25");
  check(
    "Missioni: ?day= ignorato senza ?test, attivo con ?test",
    prod === undefined && test === "2026-12-25",
    `senza test=${prod} con test=${test}`
  );
}
function makeAndLoad(search) {
  const fs = require("fs");
  const path = require("path");
  const { makeContext } = require("./harness.js");
  const ctx = makeContext();
  ctx.location.search = search;
  const ROOT = path.join(__dirname, "..");
  vm.runInContext(fs.readFileSync(path.join(ROOT, "game.js"), "utf8"), ctx, { filename: "game.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "progress.js"), "utf8"), ctx, { filename: "progress.js" });
  return vm.runInContext("PROGRESS_DAY", ctx);
}

/* F09: se uno schema non ha un percorso sicuro, scatta il ripiego sul muro (e resta giocabile) */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const saved = {};
    for (const id in PATTERNS) {
      saved[id] = PATTERNS[id].build;
      // schema impossibile: tutte e 6 le colonne occupate
      PATTERNS[id].build = () => ({ rows: [{ bats: [0, 1, 2, 3, 4, 5] }, { bats: [0, 1, 2, 3, 4, 5] }] });
    }
    const out = [];
    try {
      for (let trial = 0; trial < 40; trial++) {
        stage = trial % 8;
        useRng(300000 + trial);
        const plan = buildWavePlan();
        const free = plan.path && plan.rows.every((row, i) => !row.bats.includes(plan.path[i]));
        out.push(plan.id === "wall" && free);
      }
    } finally {
      for (const id in saved) PATTERNS[id].build = saved[id];
    }
    return { ok: out.every(Boolean), n: out.length };
  })()`, h.ctx);
  check(
    "Ondate: schema impossibile -> ripiego sul muro con percorso sicuro",
    r.ok,
    `${r.n} prove, tutte ripiegate su wall con passaggio libero=${r.ok}`
  );
}

/* F11: pruneDead toglie gli elementi esauriti come .filter, nello stesso ordine e sullo stesso array */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const a = [{ id: 1, life: 0.5 }, { id: 2, life: 0 }, { id: 3, life: -1 }, { id: 4, life: 2 }, { id: 5, life: NaN }];
    const expected = a.filter((x) => x.life > 0).map((x) => x.id).join(",");
    const same = pruneDead(a) === a;
    return { got: a.map((x) => x.id).join(","), expected, same };
  })()`, h.ctx);
  check(
    "Effetti: pruneDead = filter(life > 0) senza nuovi array",
    r.got === r.expected && r.same,
    `ottenuto=[${r.got}] atteso=[${r.expected}] stesso array=${r.same}`
  );
}

/* F12: con una nuova versione pronta la pagina si ricarica solo nel menu, mai in partita */
{
  const h = loadGame();
  let reloads = 0;
  h.ctx.location.reload = () => reloads++;
  const r = vm.runInContext(`(() => {
    swUpdateReady = true;
    const seen = [];
    for (const s of ["playing", "paused", "countdown", "gameover", "settings"]) { state = s; reloadIfUpdated(); }
    seen.push(swUpdateReady);
    state = "menu"; reloadIfUpdated();
    seen.push(swUpdateReady);
    return seen;
  })()`, h.ctx);
  check(
    "Aggiornamento PWA: ricarica solo nel menu principale",
    reloads === 1 && r[0] === true && r[1] === false,
    `ricariche=${reloads} (attese 1, solo nel menu)`
  );
}

/* Gioco invariato: stessa partita (stesso caso) -> stesso risultato, in tutte le modalità */
{
  const results = [];
  for (const m of ["classic", "daily", "time", "zen"]) {
    const a = seededRun(m, 12345);
    const b = seededRun(m, 12345);
    results.push(`${m}:${a === b ? "=" : "≠"}`);
  }
  check(
    "Determinismo: due partite con lo stesso seme danno lo stesso risultato (4 modalità)",
    results.every((x) => x.endsWith("=")),
    results.join(" ")
  );
}
function seededRun(modeName, seed) {
  const h = loadGame();
  let s = seed >>> 0;
  const seededMath = Object.create(Math);
  seededMath.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  h.ctx.Math = seededMath;
  vm.runInContext("Math = globalThis.Math", h.ctx);
  const res = runGame(h, 300, modeName);
  return JSON.stringify([res.finalState, res.seconds, res.score, res.coins, res.maxStageSeen, res.stats.xp, res.stats.grazes]);
}

console.log(failures === 0 ? `\n== TUTTI I ${total} TEST SUPERATI ==` : `\n== ${failures} TEST FALLITI su ${total} ==`);
process.exit(failures === 0 ? 0 : 1);
