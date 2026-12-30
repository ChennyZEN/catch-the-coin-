/* Test automatici di Catch the Coin (avvio: npm test, oppure node tests/run.js).
   Nati dall'audit del 28-11-2026: ogni test stampa PASS/FAIL + evidenza misurata.
   Con --quiet stampa solo i test falliti e il riepilogo (usato da tools/check.ps1). */
"use strict";
const { loadGame, runGame } = require("./harness.js");
const vm = require("vm");
const fs = require("fs"); // [v1.9.0]
const path = require("path");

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

/* Test 4: schema salvataggio con default corretti ([v1.7.2] schema 4 con il Codex) */
{
  const h = loadGame();
  const s = vm.runInContext("stats", h.ctx);
  check(
    "Stats schema v4 con campi v1.7.1 e Codex",
    s.schema === 4 && Array.isArray(s.history) && s.missions === null && typeof s.codex === "object",
    `schema=${s.schema} history=${Array.isArray(s.history)} missions=${s.missions} codex=${typeof s.codex}`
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
    "Migrazione v1->v4: XP legacy calcolati",
    s.schema === 4 && s.xp === xpExpected,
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
    s.schema === 4 && s.games === 0 && cor === "{not-json",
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

/* F05: la scritta FEVER! non tocca il nome dell'ondata.
   [v1.8.0] scritte più in alto e più piccole: FEVER! 44px, nome ondata 16px a y=199 */
{
  const h = loadGame();
  const y = vm.runInContext("FEVER_BANNER_Y", h.ctx);
  const feverTop = y - 44; // linea di base alfabetica: il testo sale di circa una dimensione del font
  check(
    "Banner: FEVER! sotto il nome dell'ondata, senza sovrapposizione",
    feverTop > 199 + 4,
    `FEVER! occupa circa ${feverTop}-${y}, nome ondata fino a y=203`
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
  for (const f of require("../tools/game-files.js").coreFiles(ROOT).concat(["progress.js"]))
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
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

/* ---- [v1.7.2] Benvenuto, Codex, impostazioni, esporta/importa ---- */
const V171_SAVE = {
  schema: 3,
  games: 40,
  playTime: 2400,
  coins: 900,
  gold: 30,
  powerups: 12,
  bestStreak: 18,
  bestStage: 3,
  grazes: 50,
  fevers: 4,
  bestRunGrazes: 9,
  best: { classic: 420, time: 35, zen: 150 },
  daily: { "2026-11-27": 200 },
  ach: { first_coin: true, fever_1: true },
  skinSeen: { green: true },
  xp: 1234,
  history: [{ t: 1795800000000, m: "classic", s: 420, c: 60, g: 3, st: 3, sec: 80, gr: 4, f: 1, cb: 18, xp: 80, r: true }],
  missions: null,
  missionsDone: 5,
  missionStreak: 1,
  bestMissionStreak: 2,
  missionLastDay: "2026-11-27"
};

/* Migrazione da v1.7.1 (schema 3): backup, XP invariati, schede del Codex dedotte */
{
  const h = loadGame({ ctcStats: JSON.stringify(V171_SAVE) });
  const s = vm.runInContext("stats", h.ctx);
  const want = ["coin", "gold", "bat", "zig", "fast", "combo", "graze", "fever", "biome_0", "biome_1", "biome_2"];
  const got = want.filter((id) => s.codex[id]);
  check(
    "Migrazione v3->v4: backup v3, XP invariati, Codex dedotto dalle statistiche",
    s.schema === 4 && s.xp === 1234 && h.ctx.localStorage.getItem("ctcStatsBackup_v3") !== null && got.length === want.length && !s.codex.wave_wall,
    `schema=${s.schema} xp=${s.xp} backup=${!!h.ctx.localStorage.getItem("ctcStatsBackup_v3")} codex=${got.length}/${want.length} wave_wall=${!!s.codex.wave_wall}`
  );
  check(
    "Benvenuto: non compare a chi ha già giocato",
    h.state === "menu",
    `state=${h.state}`
  );
}

/* Primo avvio: compare il benvenuto; SALTA lo chiude per sempre */
{
  const h = loadGame();
  const first = h.state;
  vm.runInContext("welcomeSkip()", h.ctx);
  const after = h.state;
  const saved = JSON.parse(h.ctx.localStorage.getItem("ctcSettings") || "{}");
  const h2 = loadGame({ ctcSettings: JSON.stringify(saved) });
  check(
    "Benvenuto: al primo avvio sì, dopo SALTA no",
    first === "welcome" && after === "menu" && saved.welcomeDone === true && h2.state === "menu",
    `primo=${first} dopo=${after} welcomeDone=${saved.welcomeDone} riavvio=${h2.state}`
  );
}

/* Codex: le schede si sbloccano giocando; i suggerimenti escono uno alla volta */
{
  const h = loadGame();
  // [v1.8.1] partita con caso fisso: con Math.random libero a volte (circa 1 su 30) il robot
  // non prendeva nessuna moneta in 60 s e il test falliva senza un vero errore
  vm.runInContext(
    "Math.random = (() => { let a = 20261212; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();",
    h.ctx
  );
  const res = runGame(h, 60, "classic");
  const c = res.stats.codex;
  check(
    "Codex: moneta, pipistrello e Grotta sbloccati giocando",
    c.coin === true && c.bat === true && c.biome_0 === true,
    `coin=${c.coin} bat=${c.bat} biome_0=${c.biome_0} schede=${Object.keys(c).length}`
  );
  const h2 = loadGame();
  h2.startGame();
  vm.runInContext("state = 'playing'; welcomeSeen('gold'); welcomeSeen('magnet'); bannerTimer = 0; wavePending = false;", h2.ctx);
  vm.runInContext("welcomeTick(0.1); welcomeTick(0.1)", h2.ctx);
  const n1 = vm.runInContext("toasts.length", h2.ctx);
  vm.runInContext("welcomeTick(4.1)", h2.ctx);
  const n2 = vm.runInContext("toasts.length", h2.ctx);
  check("Suggerimenti: uno alla volta, almeno 4 s di distanza", n1 === 1 && n2 === 2, `dopo 0,2 s=${n1} dopo 4,3 s=${n2}`);
}

/* Obiettivi: 28 in totale ([v2.0.0] + Regicida), tutti con nome e descrizione EN/IT */
{
  const h = loadGame();
  const r = vm.runInContext(
    "ACH.map((a) => a.id).filter((id) => !I18N.en['ach_' + id] || !I18N.it['ach_' + id] || !I18N.en['achd_' + id] || !I18N.it['achd_' + id])",
    h.ctx
  );
  const n = vm.runInContext("ACH.length", h.ctx);
  check("Obiettivi: 28, tutti tradotti", n === 28 && r.length === 0, `totale=${n} senza testo=[${r}]`);
}

/* Testi: ogni chiave nuova esiste in inglese e in italiano */
{
  const h = loadGame();
  const miss = vm.runInContext(
    "Object.keys(I18N.en).filter((k) => !(k in I18N.it)).concat(Object.keys(I18N.it).filter((k) => !(k in I18N.en)))",
    h.ctx
  );
  check("Testi EN/IT: stesse chiavi nelle due lingue", miss.length === 0, `mancanti=[${miss}]`);
}

/* Esporta -> importa: stessi dati; file estranei o troppo nuovi rifiutati */
{
  const h = loadGame({ ctcStats: JSON.stringify(V171_SAVE) });
  const code = vm.runInContext("encodeSave(savePayload())", h.ctx);
  const res = vm.runInContext(`checkSave(${JSON.stringify(code)})`, h.ctx);
  const h2 = loadGame({ ctcStats: JSON.stringify(res.stats) });
  const a = vm.runInContext("stats", h.ctx);
  const b = vm.runInContext("stats", h2.ctx);
  const same = ["xp", "games", "coins", "gold", "missionsDone"].every((k) => a[k] === b[k]) &&
    a.best.classic === b.best.classic && b.history.length === 1 && JSON.stringify(a.codex) === JSON.stringify(b.codex);
  check("Importa: un codice esportato ridà gli stessi progressi", code.startsWith("CTC1:") && res.ok && same, `ok=${res.ok} xp=${b.xp} games=${b.games} record=${b.best.classic}`);
  const errs = [
    vm.runInContext(`checkSave('{"hello": 1}').error`, h.ctx),
    vm.runInContext(`checkSave(JSON.stringify({ app: "catch-the-coin", format: 1, stats: { schema: 99 } })).error`, h.ctx),
    vm.runInContext(`checkSave("CTC1:%%%not-base64").error`, h.ctx),
    vm.runInContext(`checkSave("x".repeat(300000)).error`, h.ctx),
    vm.runInContext(`checkSave(JSON.stringify({ app: "catch-the-coin", format: 2, stats: {} })).error`, h.ctx)
  ];
  check(
    "Importa: rifiuta file estranei, schema futuro, testo illeggibile, file enormi, formato sconosciuto",
    JSON.stringify(errs) === JSON.stringify(["imp_not_save", "imp_too_new", "imp_unreadable", "imp_too_big", "imp_format"]),
    errs.join(", ")
  );
  const dirty = vm.runInContext(
    `checkSave(JSON.stringify({ app: "catch-the-coin", format: 1, stats: { schema: 4, coins: -5, games: "tanti", xp: 50, best: { classic: 10, evil: { a: 1 } }, history: [1, { s: 3 }] } }))`,
    h.ctx
  );
  check(
    "Importa: valori non validi scartati",
    dirty.ok && dirty.stats.coins === undefined && dirty.stats.games === undefined && dirty.stats.xp === 50 &&
      dirty.stats.best.evil === undefined && dirty.stats.history.length === 1,
    JSON.stringify(dirty.stats)
  );
}

/* Senza options.js e welcome.js (o senza tutti i file nuovi) il gioco funziona */
{
  const r1 = runGame(loadGame(undefined, ["progress.js"]), 900, "classic");
  const r2 = runGame(loadGame(undefined, []), 900, "classic");
  check(
    "Gioco senza i file della v1.7.2 (e senza progress.js): partita completa",
    r1.finalState === "gameover" && r2.finalState === "gameover",
    `solo progress.js=${r1.finalState} nessun file extra=${r2.finalState}`
  );
}

/* La Giornaliera resta identica con tutte le opzioni grafiche accese */
{
  const off = dailyRun(null);
  const on = dailyRun({ colorblind: true, contrast: true, shake: "off", quality: "low", aids: false });
  check("Daily identica con daltonici, alto contrasto, scuotimento spento, qualità bassa, aiuti visivi spenti", off === on, `spente=${off} accese=${on}`);
}
function dailyRun(opts) {
  const pre = { ctcSettings: JSON.stringify(Object.assign({ welcomeDone: true }, opts || {})) };
  const h = loadGame(pre);
  let s = 12345;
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
  const res = runGame(h, 300, "daily");
  return JSON.stringify([res.finalState, res.seconds.toFixed(2), res.score, res.coins, res.maxStageSeen]);
}

/* [v1.8.0] Passo fisso: la stessa Daily dà la stessa partita a 30, 60 e 144 Hz.
   Input deterministico in tempo di gioco (non di schermo); confronto alla fine del passo che supera i 45 s. */
{
  const runs = [30, 60, 144].map((hz) => fixedStepRun(hz));
  check(
    "Passo fisso: stessa Daily identica a 30, 60 e 144 Hz",
    runs[0] === runs[1] && runs[1] === runs[2],
    runs.map((r, i) => `${[30, 60, 144][i]} Hz=${r}`).join("  ")
  );
}
function fixedStepRun(hz) {
  const h = loadGame();
  let s = 777;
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
  vm.runInContext(`{
    const _u = update;
    globalThis.__snap = null; globalThis.__spawned = 0; globalThis.__seen = new WeakSet();
    update = function (dt) {
      // schiva in modo semplice e deterministico: va verso la corsia più lontana dai pipistrelli vicini
      if (state === "playing") {
        let best = 0, bestD = -1;
        for (let k = 0; k < 8; k++) {
          const cx = 30 + k * 60;
          let d = 1e9;
          for (const it of items) if (it.bad && it.y > player.y - 260 && it.y < player.y + 40) d = Math.min(d, Math.abs(it.x + it.size / 2 - cx));
          d -= Math.abs(cx - (player.x + player.w / 2)) * 0.15;
          if (d > bestD) { bestD = d; best = cx; }
        }
        targetX = best - player.w / 2;
      }
      _u(dt);
      for (const it of items) if (!__seen.has(it)) { __seen.add(it); __spawned++; }
      if (!__snap && runTime >= 45) __snap = [runTime.toFixed(4), score, run.coins, stage, __spawned, player.x.toFixed(3)].join("/");
      if (!__snap && state === "dying") __snap = "morte/" + runTime.toFixed(4) + "/" + score;
    };
  }`, h.ctx);
  h.selectMode("daily");
  h.startGame();
  const loop = h.rafQueue[0];
  let tm = 0;
  while (!vm.runInContext("__snap", h.ctx) && tm < 120000) { tm += 1000 / hz; loop(tm); }
  return vm.runInContext("__snap", h.ctx);
}

/* [v1.8.0] Puntatore: lo schermo intero (campo centrato e scalato) porta al punto giusto del campo */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const out = [];
    for (const [w, hh] of [[1920, 1080], [390, 844], [480, 640]]) {
      window.innerWidth = w; window.innerHeight = hh;
      resizeCanvas();
      canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: w, height: hh });
      for (const fx of [0, 120, 480]) {
        setTargetFromPointer({ clientX: view.ox + fx * view.s, clientY: hh / 2 });
        out.push(Math.abs(targetX + player.w / 2 - fx) < 1e-6);
      }
    }
    window.innerWidth = 480; window.innerHeight = 640; resizeCanvas();
    return out;
  })()`, h.ctx);
  check("Schermo intero: il puntatore corrisponde al campo a 1920x1080, 390x844, 480x640", r.every(Boolean), JSON.stringify(r));
}

/* [v1.8.0] Avviso del pipistrello veloce: avviso + discesa durano almeno fastWarnTotal, mai meno di fastWarning */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const out = [];
    for (const c of [0, 60, 150, 300, 500]) {
      coinsCaught = c; // la caduta cresce con le monete prese
      const it = makeItem(100, "fast");
      const travel = (FIELD_H - 20) / (currentFall() * CONFIG.fastMul);
      out.push({ c, delay: +it.delay.toFixed(3), total: +(it.delay + travel).toFixed(3) });
    }
    coinsCaught = 0;
    return out;
  })()`, h.ctx);
  const C = h.CONFIG;
  check(
    "Pipistrello veloce: avviso >= fastWarning e avviso + discesa >= fastWarnTotal a ogni velocità di caduta",
    r.every((x) => x.delay >= C.fastWarning - 1e-9 && x.total >= C.fastWarnTotal - 1e-6) && r[r.length - 1].delay > C.fastWarning,
    r.map((x) => `${x.c} monete: avviso ${x.delay} s, totale ${x.total} s`).join("; ") +
      (r[r.length - 1].delay > C.fastWarning ? "" : "  (ATTENZIONE: l'avviso non si allunga mai)")
  );
}

/* [v1.8.0] Impostazioni nuove: valori validi caricati, valori sbagliati ignorati, testi EN e IT presenti */
{
  const good = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true, aids: false, autoFullscreen: true }) });
  const bad = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true, aids: "no", autoFullscreen: 3 }) });
  const g = vm.runInContext("({ aids: settings.aids, fs: settings.autoFullscreen })", good.ctx);
  const b = vm.runInContext("({ aids: settings.aids, fs: settings.autoFullscreen, touch: IS_TOUCH })", bad.ctx);
  const txt = vm.runInContext(`["en", "it"].map((l) => { lang = l; return [t("opt_aids"), t("opt_autofs")].join(" | "); })`, good.ctx);
  check(
    "Impostazioni v1.8.0: aiuti visivi e schermo intero automatico salvati e validati, testi EN e IT",
    g.aids === false && g.fs === true && b.aids === true && b.fs === b.touch &&
      txt[0] === "VISUAL AIDS | AUTO FULL SCREEN" && txt[1] === "AIUTI VISIVI | SCHERMO INTERO AUTOMATICO",
    `salvate=${JSON.stringify(g)} non valide=${JSON.stringify(b)} testi=${JSON.stringify(txt)}`
  );
}

/* v1.8.2 — i numeri degli stage nelle asserzioni corrispondono a quelli sullo schermo. */
{
  const h = loadGame();
  const curves = vm.runInContext(`["classic", "daily", "time", "zen"].map(m => {
    mode = m;
    return Array.from({length: 16}, (_, i) => {
      stage = i;
      coinsCaught = i * CONFIG.stageSize;
      startStage();
      wavePlan = { id: "wall" };
      const during = randomSpawnAllowed();
      wavePending = false;
      return {
        box: batHitboxNow(), chance: effBadChance(), during,
        warning: waveTimer, banner: bannerTimer,
        checker: waveRowSeconds({id: "checker", tier: 2}),
        wall: waveRowSeconds({id: "wall", tier: 2}),
        stairs: buildStairs(2).rows[2].bats.length
      };
    });
  })`, h.ctx);
  const [classic, daily, time, zen] = curves;
  const close = (a, b) => Math.abs(a - b) < 1e-8;
  const values = (field) => classic.map(row => +row[field].toFixed(4));
  check("Hitbox: stabile fino al 5, cinque passi uguali, massima dal 10",
    classic.every((row, i) => close(row.box, 0.62 + 0.016 * Math.min(5, Math.max(0, i - 4)))),
    values("box").join("/"));
  check("Probabilità base: da 53% al 6 a 60% al 10, poi invariata",
    classic.slice(5).every((row, i) => close(row.chance, 0.53 + 0.0175 * Math.min(4, i))),
    values("chance").join("/"));
  check("Daily e Classic usano la stessa curva", JSON.stringify(classic) === JSON.stringify(daily), "16 stage");
  check("Preavvisi: durata coerente col titolo e niente nuovi pipistrelli casuali fino al 9",
    classic.every((row, i) => row.warning === (i < 5 ? 1.8 : 1.6) &&
      close(row.banner, row.warning + 0.4) && row.during === (i >= 9)),
    values("warning").join("/"));
  check("Scale: il corridoio si stringe dal 7", classic[5].stairs === 3 && classic[6].stairs === 5,
    values("stairs").join("/"));
  check("Scacchiera: solo le sue righe rallentano, ritmo normale dal 14",
    classic.every((row, i) => close(row.checker, 0.5 - 0.02 * Math.min(4, Math.max(0, i - 9))) &&
      row.wall === 0.42), values("checker").join("/"));
  check("Modalità a tempo: Zen senza nemici, Time Attack conserva i parametri precedenti",
    zen.every(row => row.chance === 0 && row.warning === 1.6) &&
    time.every((row, i) => row.warning === 1.6 && row.checker === 0.42 &&
      row.box === (i < 5 ? 0.62 : 0.7) && (i < 5 || row.chance === 0.6)), "16 stage");
}

{
  const h = loadGame();
  const result = vm.runInContext(`(() => {
    const ids = [];
    for (mode of ["classic", "daily", "time"]) {
      for (stage of [4, 5, 6, 7]) {
        rnd = () => 0.999;
        ids.push(buildWavePlan().id === "checker");
      }
    }
    return ids;
  })()`, h.ctx);
  check("Scacchiera disponibile dall'8 in Classic e Daily, dal 6 in Time Attack",
    result.join() === [false,false,false,true,false,false,false,true,false,true,true,true].join(),
    result.join("/"));
}

{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const out = [];
    for (mode of ["classic", "daily", "time", "zen"]) {
      const row = [];
      for (coinsCaught of [0, 20, 40, 100]) {
        const base = Math.max(CONFIG.spawnMin, CONFIG.spawnInterval - progress() * CONFIG.spawnRamp);
        row.push(Math.round(1000 * (currentSpawnInterval() - base)));
      }
      out.push(row);
    }
    return out;
  })()`, h.ctx);
  check("Intervallo iniziale: svanisce alla moneta 40, assente nelle modalità a tempo",
    r.join() === [180,90,0,0,180,90,0,0,0,0,0,0,0,0,0,0].join(), JSON.stringify(r));
}

{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    mode = "daily";
    stage = 7;
    coinsCaught = 160;
    startStage();
    spawnItem();
    const before = items.length;
    wavePending = false;
    wavePlan = { ...buildChecker(), bonus: [], tier: 2, id: "checker" };
    wavePlan.path = choosePath(wavePlan.rows);
    spawnWave();
    const bats = items.filter(it => it.bad);
    const gap = (bats[0].y - bats[3].y) / currentFall();
    const size = items.length;
    spawnItem();
    const extra = items.length - size;
    calmTimer = CONFIG.calmTime;
    spawnItem();
    const resumed = items.length === size + extra + 1 && !items[items.length - 1].bad;
    return { before, gap, size, extra, resumed };
  })()`, h.ctx);
  check("Daily: avviso pulito, 12 pipistrelli e 4 monete, poi ripresa durante la tregua",
    !r.before && Math.abs(r.gap - 0.5) < 1e-8 && r.size === 16 && r.extra === 0 && r.resumed,
    JSON.stringify(r));
}

/* v1.8.1: ogni contesto ha la sua memoria, come due schede della stessa origine. */
{
  const fresh = loadGame();
  const stale = loadGame();
  stale.ctx.localStorage = fresh.localStorage;
  fresh.stats.xp = 1234;
  fresh.stats.best.classic = 456;
  fresh.saveStats();
  const before = fresh.localStorage.getItem("ctcStats");
  stale.ctx.emit("pagehide");
  vm.runInContext("resetData()", stale.ctx);
  const applied = vm.runInContext("replaceProgress(defaultStats(), {})", stale.ctx);
  check("Una scheda obsoleta non può salvare, azzerare o importare sopra dati nuovi",
    !applied && fresh.localStorage.getItem("ctcStats") === before &&
    fresh.localStorage.getItem("highScore") === "456", "XP 1234, record 456");
}

{
  const h = loadGame();
  h.stats.xp = 300;
  h.saveStats();
  h.stats.xp = 400;
  h.saveStats();
  const recovered = loadGame({
    ctcStats: "{",
    ctcStatsPrevious: h.localStorage.getItem("ctcStatsPrevious")
  });
  check("JSON danneggiato: recuperata la revisione precedente", recovered.stats.xp === 300,
    "XP " + recovered.stats.xp);
}

for (const missing of ["ctcProgressBackup", "ctcSettings", "highScore", "ctcStatsPrevious", "ctcStats"]) {
  const prior = {
    ctcStats: JSON.stringify({ schema: 4, xp: 300, best: { classic: 45 } }),
    ctcSettings: JSON.stringify({ lang: "it", welcomeDone: true }),
    highScore: "45",
    ctcProgressBackup: "backup precedente"
  };
  const h = loadGame(prior);
  const store = h.localStorage;
  const set = store.setItem;
  let failed = false;
  store.setItem = (key, value) => {
    if (key === missing) {
      failed = true;
      throw new Error("QuotaExceededError");
    }
    set(key, value);
  };
  const applied = vm.runInContext('replaceProgress(defaultStats(), {lang:"en"})', h.ctx);
  const intact = store._store.size === Object.keys(prior).length &&
    Object.keys(prior).every((key) => store.getItem(key) === prior[key]);
  check("Importazione interrotta su " + missing, failed && !applied && intact, "rollback=" + intact);
}

{
  const h = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true, music: 0.3 }) });
  h.stats.xp = 805;
  h.stats.best.classic = 201;
  h.saveStats();
  vm.runInContext("resetData(); previewBackup()", h.ctx);
  const ready = vm.runInContext("importPending", h.ctx);
  check("Reset e anteprima: il backup include statistiche e impostazioni, serve conferma",
    h.stats.xp === 0 && ready?.stats.xp === 805 && ready.stats.best.classic === 201 &&
    ready.settings.music === 0.3 && h.localStorage.getItem("highScore") === "0", "XP " + ready?.stats.xp);
  h.ctx.document.getElementById("data-area")._ev.input();
  check("Modificare il codice annulla la conferma precedente",
    vm.runInContext("importPending === null", h.ctx), "anteprima invalidata");
}

{
  const h = loadGame();
  h.state = "menu";
  let prevented = false;
  for (const [tagName, key] of [["BUTTON", " "], ["BUTTON", "Enter"], ["INPUT", "ArrowLeft"]]) {
    h.ctx.emit("keydown", { key, target: { tagName, type: "range" }, preventDefault() { prevented = true; } });
  }
  check("Tastiera: precedenza ai controlli attivi", !prevented && h.state === "menu", h.state);
  // [v1.8.1] cursore del volume con il focus nella pausa: P riprende, poi le frecce muovono
  {
    const g = loadGame();
    g.ctx.emit("keydown", { key: " ", target: { tagName: "BODY" }, preventDefault() {} });
    g.state = "playing";
    let blurred = 0;
    const slider = { tagName: "INPUT", type: "range", offsetParent: {}, blur() { blurred++; } };
    g.ctx.emit("keydown", { key: "p", target: slider, preventDefault() {} });
    const paused = g.state === "paused";
    g.ctx.emit("keydown", { key: "ArrowLeft", target: slider, preventDefault() {} });
    const sliderKept = vm.runInContext("!keys.ArrowLeft", g.ctx);
    g.ctx.emit("keydown", { key: "p", target: slider, preventDefault() {} });
    g.ctx.emit("keydown", { key: "ArrowLeft", target: slider, preventDefault() {} });
    check("Tastiera: con il focus sul volume P mette in pausa e riprende, poi le frecce muovono",
      paused && sliderKept && g.state === "playing" && blurred > 0 &&
        vm.runInContext("keys.ArrowLeft === true", g.ctx), g.state);
  }
  h.ctx.emit("keydown", { key: " ", target: { tagName: "BODY" }, preventDefault() {} });
  const start = h.countdown;
  h.ctx.emit("keydown", { key: "a" });
  h.setTargetX(10);
  h.player.vx = 40;
  h.ctx.emit("blur");
  h.update(1 / 60);
  const paused = h.state === "paused" && h.countdown === start && start > 0;
  vm.runInContext("togglePause()", h.ctx);
  check("Perdita focus: conto alla rovescia sospeso, movimento azzerato e ripresa corretta",
    paused && h.state === "countdown" && vm.runInContext("!keys.a && targetX === null && player.vx === 0", h.ctx),
    h.state);
}

/* [v1.8.3] Feedback e HUD: solo presentazione. Raggruppamento, scadenza dei bonus, priorità degli avvisi,
   stage visibile, nessun effetto residuo al riavvio e nessun numero casuale consumato dal feedback. */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    mode = "classic"; resetGame(); state = "playing";
    const a = collectPopup(100, 500, 1, false);
    update(0.1);
    const b = collectPopup(110, 500, 3, true);
    const grouped = a === b && b.value === 4 && b.hits === 2 && b.text === "+4 (x2)" && b.color === "#fff6a8";
    for (let i = 0; i < 30; i++) update(1 / 60);
    const c = collectPopup(120, 500, 1, false);
    const count = popups.filter(p => p.group === "collect").length;
    return { grouped, separate: c !== b, count };
  })()`, h.ctx);
  check("Raccolte ravvicinate in un solo +N, quelle distanti separate", r.grouped && r.separate,
    JSON.stringify(r));
}
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    mode = "classic"; resetGame(); state = "playing"; items = []; spawnTimer = -1e9;
    let beeps = 0; const _e = SFX.expire; SFX.expire = () => beeps++;
    activatePowerup("magnet");
    magnetTimer = 2.5;
    const before = bonusExpiring("magnet");
    let flagged = false, over = false;
    for (let i = 0; i < 200 && state === "playing"; i++) {
      spawnTimer = -1e9; items = [];
      update(1 / 60);
      if (hudIcons().some(ic => ic.kind === "magnet" && ic.expiring)) flagged = true;
      if (popups.some(p => p.text === t("magnet") + " " + t("power_over"))) over = true;
    }
    activatePowerup("magnet"); magnetTimer = 1;
    update(1 / 60);
    SFX.expire = _e;
    return { before, flagged, over, beeps, end: magnetTimer };
  })()`, h.ctx);
  check("Bonus in scadenza: icona segnalata, un solo avviso per attivazione, scritta di fine",
    !r.before && r.flagged && r.over && r.beeps === 2, JSON.stringify(r));
}
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    mode = "classic"; resetGame(); state = "playing";
    toasts.push({ text: "ach", life: 1 });
    wavePending = true; waveTimer = 5;
    updateEffects(0.5);
    const waited = toasts.length === 1 && toasts[0].life === 1 && dangerAlert() === "wave";
    wavePending = false; windState = "warn";
    const wind = dangerAlert();
    windState = "idle";
    updateEffects(0.5);
    const resumed = toasts[0].life === 0.5;
    mode = "zen"; resetGame(); state = "playing"; wavePending = true;
    const zen = dangerAlert();
    return { waited, wind, resumed, zen };
  })()`, h.ctx);
  check("Priorità: con ondata o vento in arrivo i messaggi informativi aspettano (non in Zen)",
    r.waited && r.wind === "wind" && r.resumed && r.zen === null, JSON.stringify(r));
}
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const drawn = [];
    ctx.fillText = (s) => drawn.push(String(s));
    mode = "classic"; resetGame(); state = "playing"; stage = 6;
    draw();
    const classic = drawn.includes(t("stage") + " 7");
    drawn.length = 0;
    mode = "time"; resetGame(); state = "playing"; stage = 2;
    draw();
    const time = drawn.includes(t("stage") + " 3");
    items = [{ bad: true, delay: 0, x: 90, y: 480, size: 30 }];
    const over = popupOverBat({ x: 100, y: 500 });
    const clear = !popupOverBat({ x: 300, y: 300 });
    return { classic, time, over, clear };
  })()`, h.ctx);
  check("Stage sempre visibile nell'HUD; le scritte sopra un pipistrello diventano trasparenti",
    r.classic && r.time && r.over && r.clear, JSON.stringify(r));
}
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    mode = "daily"; resetGame(); state = "playing";
    let calls = 0; const _r = Math.random; Math.random = () => { calls++; return _r(); };
    const rndBefore = rnd;
    for (let i = 0; i < 5; i++) collectPopup(100 + i, 500, 1, i === 2);
    bonusOver("magnet"); bonusOver("fever");
    magnetTimer = 1; updateBonusAlerts();
    hudIcons(); dangerAlert(); popupOverBat({ x: 0, y: 0 });
    Math.random = _r;
    const used = calls;
    toasts.push({ text: "x", life: 2 }); hudWarned.magnet = true;
    resetGame();
    return { used, sameRnd: rnd === rndBefore, popups: popups.length, toasts: toasts.length,
      warned: Object.keys(hudWarned).length };
  })()`, h.ctx);
  check("Il feedback non consuma numeri casuali e non lascia effetti dopo il riavvio",
    r.used === 0 && r.sameRnd && r.popups === 0 && r.toasts === 0 && r.warned === 0, JSON.stringify(r));
}

/* [v1.9.0] Restyling Neon: solo grafica. Bagliore solo sugli accenti e spento con qualità bassa o
   alto contrasto, un solo carattere locale in cache, nessuna differenza di gioco con il disegno attivo. */
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const glowTexts = [];
    ctx.fillText = (s) => { if (ctx.shadowBlur > 0) glowTexts.push(String(s)); };
    mode = "classic"; resetGame(); state = "playing";
    view.ox = 20; view.oy = 0;
    items = [{ kind: "coin", bad: false, size: 30, x: 100, y: 300, phase: 0, age: 1, delay: 0 },
             { kind: "bat", bad: true, size: 30, x: 200, y: 300, phase: 0, age: 1, delay: 0 }];
    bannerTimer = 1; bannerText = "STAGE 2"; wavePending = true;
    settings.quality = "high"; settings.contrast = false; trackFrame(16);
    draw();
    const on = glowTexts.slice();
    const danger = on.includes(t("warning_wave"));
    const leak = ctx.shadowBlur || 0;
    glowTexts.length = 0;
    settings.quality = "low"; trackFrame(16);
    draw();
    const low = glowTexts.length;
    const bodyLow = document.body.classList.contains("fx-low");
    settings.quality = "high"; trackFrame(16); settings.contrast = true;
    glowTexts.length = 0;
    draw();
    const hc = glowTexts.length;
    settings.contrast = false;
    return { on: on.length, score: on.some((s) => s.startsWith(t("points"))), banner: on.includes("STAGE 2"),
      danger, leak, low, hc, bodyLow, bodyBack: !document.body.classList.contains("fx-low") };
  })()`, h.ctx);
  check("Neon: bagliore su punteggio e striscione, mai sugli avvisi di pericolo, spento con qualità bassa e alto contrasto",
    r.on > 0 && r.score && r.banner && !r.danger && r.leak === 0 && r.low === 0 &&
      r.hc === 0 && r.bodyLow && r.bodyBack, JSON.stringify(r));
}
{
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const fonts = new Set();
    const desc = Object.getOwnPropertyDescriptor;
    let cur = "";
    const _ft = ctx.fillText;
    ctx.fillText = () => fonts.add(ctx.font);
    ctx.strokeText = () => fonts.add(ctx.font);
    mode = "time"; resetGame(); state = "countdown"; countdown = 2.5; draw();
    state = "playing"; goFlash = 0.3; feverFlash = 0.5; bannerTimer = 1; bannerText = "X";
    toasts.push({ text: "t", life: 1 }); popups.push({ text: "+1", x: 10, y: 10, life: 1, max: 1, color: "#fff" });
    magnetTimer = 3; draw();
    return { fonts: [...fonts], all: [...fonts].every((f) => f.endsWith(UI_FONT)) };
  })()`, h.ctx);
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const swSrc = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
  const url = (css.match(/url\("(Assets\/[^"]+\.woff2)"\)/) || [])[1];
  const fileOk = !!url && fs.existsSync(path.join(__dirname, "..", url));
  const cached = !!url && swSrc.includes('"' + url + '"');
  const preload = !!url && html.includes('href="' + url + '"');
  const license = fs.existsSync(path.join(__dirname, "..", "Assets", "exo2-OFL.txt"));
  check("Carattere Exo 2: usato da tutte le scritte del campo, file locale, in cache PWA e con licenza",
    r.fonts.length > 3 && r.all && fileOk && cached && preload && license,
    JSON.stringify({ fonts: r.fonts.length, all: r.all, url, fileOk, cached, preload, license }));
}
{
  const play = (withDraw) => {
    const h = loadGame();
    return vm.runInContext(`(() => {
      mode = "daily"; resetGame(); state = "playing";
      settings.quality = "high"; trackFrame(16);
      const log = [];
      for (let i = 0; i < 60 * 40 && state === "playing"; i++) {
        const target = items.find((it) => !it.bad);
        keys["ArrowLeft"] = !!target && target.x + target.size / 2 < player.x + player.w / 2 - 6;
        keys["ArrowRight"] = !!target && target.x + target.size / 2 > player.x + player.w / 2 + 6;
        update(1 / 60);
        if (${withDraw}) draw();
        if (i % 60 === 0) log.push(score + ":" + coinsCaught + ":" + items.length);
      }
      return { score, coins: coinsCaught, log: log.join("|"), state, gameTime: +gameTime.toFixed(3) };
    })()`, h.ctx);
  };
  const a = play(false), b = play(true);
  check("Il disegno al neon non cambia la partita (Daily identica con e senza disegno)",
    JSON.stringify(a) === JSON.stringify(b), JSON.stringify({ a: [a.score, a.coins, a.state], b: [b.score, b.coins, b.state] }));
}

/* ---------- [v1.9.1] Allenamento, Perfect Dodge, seconda musica, titolo fermo ---------- */
{
  // Perfect Dodge: un pipistrello che passa accanto al personaggio fermo a una distanza scelta
  // (bordo a bordo delle hitbox, coordinate logiche). hz = frequenza dello schermo simulata.
  const dodge = (opts) => {
    const h = loadGame();
    const o = Object.assign({ mode: "practice", gaps: [3], hz: 60, invuln: false, pauseAt: -1 }, opts);
    return vm.runInContext(`(() => {
      const o = ${JSON.stringify(o)};
      mode = o.mode; practiceSeed = 1; resetGame();
      CONFIG.spawnMin = 1e9; // nessun oggetto casuale: solo i pipistrelli della prova
      stage = 1; coinsCaught = stage * CONFIG.stageSize; theme = prevTheme = 1;
      practice.live = false; practice.next = 0; practice.perfect = 0;
      state = "playing";
      const pb = box(player.x, player.y, player.w, player.h, CONFIG.playerHitbox);
      const hb = batHitboxNow();
      for (const g of o.gaps) {
        const it = makeItem(0, "bat");
        const pad = (it.size * (1 - hb)) / 2;
        // g >= 0: a destra del personaggio; g < 0: a sinistra (distanza -g); "hit": sopra il personaggio
        it.x = it.baseX = g === "hit" ? player.x + player.w / 2 - it.size / 2
          : g >= 0 ? pb.x + pb.w + g - pad : pb.x + g - it.size + pad;
        it.y = player.y - 200;
        items.push(it);
      }
      if (o.invuln) invuln = 5;
      const loop = globalThis.__rafQueue[0];
      let tm = 1000, frames = 0;
      const startStats = JSON.stringify(stats);
      while (items.some((it) => it.bad) && state === "playing" && frames < 2000) {
        tm += 1000 / o.hz; frames++;
        if (frames === o.pauseAt) { togglePause(); for (let k = 0; k < 30; k++) { tm += 1000 / o.hz; loop(tm); } togglePause(); }
        loop(tm);
      }
      const pop = popups.find((p) => p.group === "perfect");
      return { perfect: practice.perfect, perfectRun, score, grazes: run.grazes, state, hit: state !== "playing",
        text: pop ? pop.text : "", statsSame: JSON.stringify(stats) === startStats };
    })()`, h.ctx);
  };
  const thr = vm.runInContext("CONFIG.perfectDodgeDist", loadGame().ctx);
  const inside = dodge({ gaps: [thr] }), outside = dodge({ gaps: [thr + 0.5] }), hit = dodge({ gaps: ["hit", thr] });
  check("Perfect Dodge: appena dentro la soglia sì, appena fuori no (resta lo sfioro), l'impatto prevale",
    inside.perfect === 1 && outside.perfect === 0 && outside.grazes === 1 && hit.perfect === 0 && hit.hit,
    JSON.stringify({ soglia: thr, dentro: inside.perfect, fuori: [outside.perfect, outside.grazes], impatto: [hit.perfect, hit.state] }));
  const two = dodge({ gaps: [2, -2] });
  check("Perfect Dodge: due pipistrelli insieme, uno per pipistrello, una sola scritta x2",
    two.perfect === 2 && two.text.endsWith("x2") && !two.hit, JSON.stringify(two));
  const inv = dodge({ gaps: [2], invuln: true });
  check("Perfect Dodge: escluso durante l'invulnerabilità", inv.perfect === 0, JSON.stringify(inv));
  const rates = [30, 60, 144].map((hz) => dodge({ gaps: [thr, thr + 0.5, -1] , hz }).perfect + "/" + dodge({ gaps: [3], hz, pauseAt: 20 }).perfect);
  check("Perfect Dodge: stesso esito a 30, 60 e 144 Hz, anche con una pausa durante il passaggio",
    rates.every((r) => r === "2/1"), rates.join(" "));
  const comp = ["classic", "daily", "time"].map((m) => [dodge({ mode: m, gaps: [3] }), dodge({ mode: m, gaps: [10] }), dodge({ mode: m, gaps: [3], invuln: true })]);
  check("Perfect Dodge nelle modalità: scritta e suono sullo sfioro, stessi punti dello sfioro normale, niente con invulnerabilità",
    comp.every(([p, g, inv]) => p.perfectRun === 1 && p.grazes === 1 && g.perfectRun === 0 && g.grazes === 1 &&
      p.score === g.score && p.statsSame === false && inv.perfectRun === 0),
    JSON.stringify(comp.map(([p, g, inv]) => [p.perfectRun, p.score, g.perfectRun, g.score, inv.perfectRun])));
}
{
  // Allenamento: ondata e stage scelti, stesso seme a ogni ripetizione, solo oggetti dell'ondata
  const session = (pattern, stageNum, variant, seconds) => {
    const h = loadGame();
    return vm.runInContext(`(() => {
      setPractice(${JSON.stringify(pattern)}, ${stageNum}, ${variant});
      startPractice();
      const waves = [], seen = new WeakSet();
      let extra = 0, ids = new Set(), fallOk = true;
      const fallClassic = (() => { const m = mode, c = coinsCaught; mode = "classic"; const f = currentFall(); mode = m; return f; })();
      for (let i = 0; i < 240 * ${seconds} && (state === "countdown" || state === "playing"); i++) {
        invuln = 1e9; // qui si contano solo le ripetizioni: i pipistrelli attraversano il personaggio
        update(STEP);
        for (const it of items) if (!seen.has(it)) {
          seen.add(it);
          if (it.bad) {
            if (!wavePlan) extra++;
            (waves[practice.wave - 1] ||= []).push(Math.round(it.x) + ":" + Math.round(it.y));
          }
        }
        if (wavePlan) ids.add(wavePlan.id);
        if (Math.abs(currentFall() - fallClassic) > 1e-9) fallOk = false;
      }
      return { waves: waves.map((w) => w.join(",")), ids: [...ids], extra, fallOk, stage: stage + 1,
        powerups: items.filter((it) => it.power).length, clears: practice.clears, mode, state };
    })()`, h.ctx);
  };
  const a = session("stairs", 9, 1, 30), b = session("stairs", 9, 1, 30);
  const others = [2, 3, 4, 5].map((v) => session("stairs", 9, v, 8).waves[0]);
  check("Allenamento: solo l'ondata scelta allo stage scelto, con caduta uguale a Classic, niente oggetti casuali",
    a.ids.length === 1 && a.ids[0] === "stairs" && a.stage === 9 && a.fallOk && a.extra === 0 && a.powerups === 0,
    JSON.stringify({ ids: a.ids, stage: a.stage, fallOk: a.fallOk, extra: a.extra, ondate: a.waves.length }));
  check("Allenamento: stessa ondata a ogni ripetizione e tra sessioni con lo stesso seme; NUOVO SEME la cambia",
    a.waves.length >= 2 && a.waves.every((w) => w === a.waves[0]) && JSON.stringify(a.waves) === JSON.stringify(b.waves) &&
      others.some((w) => w !== a.waves[0]) && a.clears >= 2,
    `ripetizioni=${a.waves.length} superate=${a.clears} stesso seme=${JSON.stringify(a.waves) === JSON.stringify(b.waves)} altri semi diversi=${others.filter((w) => w !== a.waves[0]).length}/4`);
  const h = loadGame();
  const lim = vm.runInContext(`[
    (setPractice("checker", 3), practice.stage), (setPractice("snake", 1), practice.stage),
    (setPractice("wall", 99), practice.stage), (setPractice("wall", 1), practice.stage)].join(",")`, h.ctx);
  check("Allenamento: stage dal primo in cui l'ondata compare in Classic fino al 20", lim === "8,4,20,2", lim);
}
{
  // Isolamento: record, XP, missioni, obiettivi, Codex, statistiche, salvataggi e Daily invariati
  const h = loadGame();
  runGame(h, 120, "classic");
  vm.runInContext(`state = "menu"`, h.ctx);
  const dailySig = () => vm.runInContext(`(() => {
    mode = "daily"; dailyKey = "2026-12-15"; dailySeed = hashString("ctc-" + dailyKey);
    const out = [];
    for (let s = 0; s < 6; s++) { stage = s; useRng(100000 + s); const p = buildWavePlan(); useRng(5); out.push(p.id + p.path.join("") + rnd().toFixed(6)); }
    return out.join("|");
  })()`, h.ctx);
  const d1 = dailySig();
  vm.runInContext(`mode = selectedMode; state = "menu"`, h.ctx);
  const store1 = JSON.stringify([...h.localStorage._store.entries()].filter(([k]) => k !== "ctcSettings"));
  const stats1 = JSON.stringify(h.stats);
  const res = vm.runInContext(`(() => {
    goTo("practice"); syncScreens();
    setPractice("arrow", 12, 1);
    startPractice();
    let i = 0;
    for (; i < 240 * 90 && state !== "practice"; i++) { targetX = 175; update(STEP); } // fermo nella colonna 2: colpito
    const after = { state, last: practice.last, waves: practice.wave };
    // seconda sessione: uscita rapida dalla pausa
    startPractice();
    for (let k = 0; k < 240 * 6; k++) update(STEP);
    togglePause(); syncScreens();
    const exitLabel = $("btn-pause-menu").textContent;
    $("btn-pause-menu").click();
    const quit = state;
    leavePractice();
    return { after, quit, exitLabel, menu: state, mode };
  })()`, h.ctx);
  const store2 = JSON.stringify([...h.localStorage._store.entries()].filter(([k]) => k !== "ctcSettings"));
  const stats2 = JSON.stringify(h.stats);
  const d2 = dailySig();
  check("Allenamento: fine sessione al primo colpo con riepilogo, senza fine partita",
    res.after.state === "practice" && res.after.last && res.after.last.waves >= 1, JSON.stringify(res.after));
  check("Allenamento: uscita rapida dalla pausa e ritorno al menu con la modalità scelta",
    res.quit === "practice" && res.menu === "menu" && res.mode === "classic" && res.exitLabel === "EXIT",
    JSON.stringify({ quit: res.quit, menu: res.menu, mode: res.mode, label: res.exitLabel }));
  check("Allenamento: record, XP, missioni, obiettivi, Codex, statistiche e salvataggi invariati; Daily identica",
    store1 === store2 && stats1 === stats2 && d1 === d2,
    `salvataggi uguali=${store1 === store2} statistiche uguali=${stats1 === stats2} daily uguale=${d1 === d2}`);
}
{
  // Musica: due tracce di gioco in alternanza, in cache PWA, con i crediti
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const seq = [];
    restartGameMusic(); seq.push(gameTrack);
    nextGameTrack(GAME_TRACKS[0]); seq.push(gameTrack);
    nextGameTrack(GAME_TRACKS[0]); seq.push(gameTrack); // evento di una traccia non più attiva: ignorato
    nextGameTrack(GAME_TRACKS[1]); seq.push(gameTrack);
    GAME_TRACKS[1].failed = true; nextGameTrack(GAME_TRACKS[0]); seq.push(gameTrack); // manca la seconda: si ripete la prima
    GAME_TRACKS[1].failed = false;
    nextGameTrack(GAME_TRACKS[0]); seq.push(gameTrack);
    selectMode("classic"); startGame(); seq.push(gameTrack);
    const loops = GAME_TRACKS.map((m) => m.loop).join(",");
    settings.music = 0.3; applyVolumes(); stage = 4; applyMusicRate();
    return { seq: seq.join(""), loops, vol: GAME_TRACKS.map((m) => m.volume).join(","),
      rate: GAME_TRACKS[0].playbackRate === GAME_TRACKS[1].playbackRate, game: MUSIC.game === GAME_TRACKS[0] };
  })()`, h.ctx);
  const root = path.join(__dirname, "..");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const credits = fs.readFileSync(path.join(root, "CREDITS.txt"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const file = fs.existsSync(path.join(root, "Assets", "music_game2.mp3")) && fs.statSync(path.join(root, "Assets", "music_game2.mp3")).size > 100000;
  check("Musica di gioco: prima, seconda, prima...; ogni partita riparte dalla prima; stesso volume e velocità",
    r.seq === "0110010" && r.loops === "false,false" && r.vol === "0.3,0.3" && r.rate && r.game, JSON.stringify(r));
  check("Seconda traccia: file presente, nella cache PWA e nei crediti",
    file && sw.includes('"Assets/music_game2.mp3"') && credits.includes("Neon Overdrive") && html.includes("Neon Overdrive"),
    JSON.stringify({ file, sw: sw.includes("music_game2"), credits: credits.includes("Neon Overdrive") }));
}
{
  // Titolo del menu fermo, moneta che gira
  const css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  const still = /#screen-menu h1 \{\s*animation: none;/.test(css.slice(css.indexOf("/* ---- v1.9.1 ---- */")));
  const spin = /\.menu-coin \{[^}]*animation: coin-spin/.test(css);
  check("Menu: titolo senza rimbalzo, la moneta continua a girare", still && spin, JSON.stringify({ still, spin }));
}

// ---- [v1.9.2] Dash (ufficiale dalla v1.9.4), ambienti Fuoco e Ghiaccio, skin Neon, START sotto il titolo ----
function dashGame(opts, m) {
  const h = loadGame({ ctcSettings: JSON.stringify(Object.assign({ welcomeDone: true }, opts || {})) });
  vm.runInContext(`selectMode(${JSON.stringify(m || "classic")}); startGame(); countdown = 0; update(STEP);
    items = []; spawnTimer = -1e9; windTimer = 1e9; player.x = 100; player.vx = 0; targetX = null;`, h.ctx);
  return h;
}
const key = (h, k, repeat) => h.ctx.emit("keydown", { key: k, repeat: !!repeat, target: { tagName: "BODY" }, preventDefault() {} });
const keyUp = (h, k) => h.ctx.emit("keyup", { key: k, target: { tagName: "BODY" } });
{
  // [v1.9.4] Dash ufficiale: acceso di default, anche per chi aveva il vecchio "spento di default"
  // (salvataggio della v1.9.3 senza dashOfficial); spento solo se il giocatore lo sceglie
  const fresh = dashGame();
  const old = dashGame({ dash: false }); // impostazioni salvate dalla v1.9.3
  const off = dashGame({ dash: false, dashOfficial: true }); // spento dal giocatore nella v1.9.4
  key(off, "x");
  const r = vm.runInContext(`(() => { const x0 = player.x; for (let i = 0; i < 60; i++) update(STEP);
    return { def: settings.dash, x: player.x === x0, count: dash.count, icon: hudIcons().some((i) => i.kind === "dash") }; })()`, off.ctx);
  const def = [fresh, old].map((g) => vm.runInContext("settings.dash", g.ctx));
  // la scelta viene salvata con il segno della v1.9.4 e rispettata al riavvio
  vm.runInContext(`changeSetting("dash", false)`, fresh.ctx);
  const saved = JSON.parse(fresh.localStorage.getItem("ctcSettings"));
  const again = loadGame({ ctcSettings: JSON.stringify(saved) });
  const kept = vm.runInContext("settings.dash", again.ctx);
  const on = ["classic", "daily", "time", "zen"].map((m) => {
    const g = dashGame({}, m);
    return vm.runInContext("dashOn()", g.ctx);
  });
  check("Dash ufficiale: acceso di default (anche dopo la v1.9.3), spento solo per scelta e ricordato; solo Classic e Daily (non Time Attack e Zen)",
    def.join() === "true,true" && r.def === false && r.x && r.count === 0 && !r.icon &&
      saved.dash === false && saved.dashOfficial === true && kept === false && on.join() === "true,true,false,false",
    JSON.stringify({ def, off: r, saved: [saved.dash, saved.dashOfficial], kept }) + " modalità=" + on.join());
}
{
  // [v1.9.4] Importa: un salvataggio esportato dalla v1.9.3 (dash spento di default) non spegne il Dash;
  // uno esportato dalla v1.9.4 con il Dash spento sì
  const h = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true }) });
  const r = vm.runInContext(`({ old: cleanSettings({ dash: false, music: 0.3 }),
    neu: cleanSettings({ dash: false, dashOfficial: true }) })`, h.ctx);
  check("Dash ufficiale: l'importazione di un salvataggio della v1.9.3 non lo spegne, quella della v1.9.4 rispetta la scelta",
    !("dash" in r.old) && r.old.music === 0.3 && r.neu.dash === false && r.neu.dashOfficial === true, JSON.stringify(r));
}
{
  // Distanza, durata, direzione e recupero in tempo di gioco; tasto tenuto non ripete
  const h = dashGame({ dash: true });
  keyUp(h, "x");
  key(h, "ArrowRight"); // tiene destra: direzione dello scatto
  vm.runInContext("player.x = 100; player.vx = 0;", h.ctx);
  keyUp(h, "ArrowRight");
  vm.runInContext("dash.face = 1; player.vx = 0;", h.ctx);
  key(h, "x");
  const r = vm.runInContext(`(() => {
    const x0 = player.x; let steps = 0;
    update(STEP);
    while (dash.t > 0 && steps < 1000) { update(STEP); steps++; }
    const dist = player.x - x0, cd = dash.cd, dur = (steps + 1) * STEP;
    return { dist, cd, dur, count: dash.count };
  })()`, h.ctx);
  key(h, "x", true); // ripetizione automatica del tasto tenuto
  key(h, "x"); // nuova pressione durante il recupero
  const r2 = vm.runInContext(`(() => { for (let i = 0; i < 10; i++) update(STEP); const c1 = dash.count;
    for (let i = 0; i < Math.ceil(CONFIG.dashCooldown / STEP); i++) update(STEP);
    return { c1, ready: dashReady() }; })()`, h.ctx);
  key(h, "w");
  const c2 = vm.runInContext("update(STEP); dash.count", h.ctx);
  check("Dash: 110 px in 0,09 s di gioco, poi 5 s di recupero (v1.9.4); tasto tenuto e pressioni durante il recupero ignorati",
    Math.abs(r.dist - 110) < 6 && Math.abs(r.dur - 0.09) < 0.01 && Math.abs(r.cd - 5) < 1e-6 && r.count === 1 &&
      r2.c1 === 1 && r2.ready && c2 === 2,
    JSON.stringify({ ...r, ...r2, c2 }));
}
{
  // Contro il bordo: si ferma al bordo, nessuna uscita dal campo
  const h = dashGame({ dash: true });
  const r = vm.runInContext(`(() => {
    player.x = FIELD_W - player.w - 20; dash.face = 1; requestDash();
    let maxX = 0; for (let i = 0; i < 120; i++) { update(STEP); maxX = Math.max(maxX, player.x); }
    const right = maxX;
    dash.cd = 0; player.x = 15; dash.face = -1; player.vx = 0; requestDash();
    let minX = 1e9; for (let i = 0; i < 120; i++) { update(STEP); minX = Math.min(minX, player.x); }
    return { right, lim: FIELD_W - player.w, minX, cd: dash.cd > 0 };
  })()`, h.ctx);
  check("Dash: contro il bordo si ferma dentro il campo (destra e sinistra)",
    r.right <= r.lim + 1e-9 && r.minX >= 0 && r.cd, JSON.stringify(r));
}
{
  // Attraverso un ostacolo: nessun salto, nessuna invulnerabilità
  const h = dashGame({ dash: true });
  const r = vm.runInContext(`(() => {
    player.x = 100; dash.face = 1;
    const bat = makeItem(100 + player.w + 30, "bat"); bat.y = player.y + 5; bat.delay = 0; bat.speedMul = 0; items.push(bat);
    requestDash();
    for (let i = 0; i < 60 && state === "playing"; i++) update(STEP);
    return { state, x: player.x };
  })()`, h.ctx);
  check("Dash: attraversare un pipistrello fa perdere (collisioni su tutto il percorso)", r.state === "dying", JSON.stringify(r));
}
{
  // Pausa e perdita di focus durante il recupero: il recupero si ferma, la richiesta non sopravvive
  const h = dashGame({ dash: true });
  const r = vm.runInContext(`(() => {
    requestDash(); for (let i = 0; i < 40; i++) update(STEP);
    const cd0 = dash.cd;
    togglePause();
    requestDash(); // in pausa: ignorato
    for (let i = 0; i < 2000; i++) update(STEP);
    const cd1 = dash.cd, pausedWant = dash.want;
    togglePause(); countdown = 0; update(STEP); state = "playing";
    dash.want = true; pauseOnFocusLoss();
    return { cd0, cd1, pausedWant, wantAfterBlur: dash.want, st: state };
  })()`, h.ctx);
  check("Dash: in pausa il recupero non scorre e la richiesta è ignorata; la perdita di focus la annulla",
    r.cd0 > 0 && r.cd1 === r.cd0 && r.pausedWant === false && r.wantAfterBlur === false && r.st === "paused", JSON.stringify(r));
}
{
  // Perfect Dodge escluso durante lo scatto
  const h = dashGame({ dash: true });
  const r = vm.runInContext(`(() => {
    player.x = 100; dash.face = 1;
    const bat = makeItem(100 + player.w + 115, "bat"); bat.y = player.y - 2; bat.delay = 0; bat.speedMul = 0; items.push(bat);
    requestDash();
    for (let i = 0; i < 25; i++) update(STEP);
    return { noPerfect: !!bat.noPerfect, state };
  })()`, h.ctx);
  check("Dash: un pipistrello all'altezza del personaggio durante lo scatto non può dare Perfect Dodge",
    r.noPerfect && r.state === "playing", JSON.stringify(r));
}
{
  // Daily con Dash: stessi risultati a 30, 60 e 144 Hz con scatti a tempi di gioco fissi
  const run = (hz) => {
    const h = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true, dash: true }) });
    let s = 99;
    const m = Object.create(Math);
    m.random = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
    h.ctx.Math = m;
    vm.runInContext("Math = globalThis.Math", h.ctx);
    return vm.runInContext(`(() => {
      selectMode("daily"); dailyKey = "2026-12-16"; startGame(); dailyKey = "2026-12-16"; dailySeed = hashString("ctc-" + dailyKey);
      const frame = 1 / ${hz}; let acc = 0, next = 2, flip = 1;
      while ((state === "countdown" || state === "playing") && runTime < 40) {
        acc += frame;
        while (acc >= STEP) {
          acc -= STEP;
          if (state === "playing") {
            if (runTime >= next) { dash.face = flip; flip = -flip; requestDash(); next += 2.5; }
            let best = 0, bestD = -1;
            for (let k = 0; k < 8; k++) { const cx = 30 + k * 60; let d = 1e9;
              for (const it of items) if (it.bad && it.y > player.y - 260 && it.y < player.y + 40) d = Math.min(d, Math.abs(it.x + it.size / 2 - cx));
              if (d > bestD) { bestD = d; best = cx; } }
            targetX = best - player.w / 2;
          }
          update(STEP);
        }
      }
      return [state, runTime.toFixed(4), score, run.coins, dash.count, player.x.toFixed(3)].join("/");
    })()`, h.ctx);
  };
  const r = [30, 60, 144].map(run);
  check("Dash nella Daily: stessa partita a 30, 60 e 144 Hz", r[0] === r[1] && r[1] === r[2] && Number(r[0].split("/")[4]) > 0, r.join("  "));
}
{
  // Cinque ambienti: Grotta, Notte, Tempesta, Fuoco, Ghiaccio, poi da capo; vento e buio solo dove serve
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    selectMode("classic"); startGame(); countdown = 0; update(STEP);
    const seq = [], wind = [], night = [];
    for (let s = 1; s <= 11; s++) {
      stage = s; startStage(); seq.push(theme); themeFade = 1;
      wind.push(biomeActive() && theme === 2 ? 1 : 0);
      for (let i = 0; i < 480; i++) updateEffects(STEP);
      night.push(nightAmt > 0.5 ? 1 : 0);
    }
    setPractice("checker", 9, 1); startPractice();
    return { seq: "0" + seq.join(""), wind: wind.join(""), night: night.join(""), practice: theme, codex: stats.codex.biome_3 && stats.codex.biome_4 };
  })()`, h.ctx);
  check("Ambienti: ciclo Grotta-Notte-Tempesta-Fuoco-Ghiaccio e ritorno alla Grotta dopo lo stage 5",
    r.seq === "012340123401" && r.wind === "01000010000" && r.night === "10000100001" && r.practice === 3 && r.codex,
    JSON.stringify(r));
  const drawn = vm.runInContext(`(() => { let ok = true; for (let i = 0; i < 5; i++) { try { drawTheme(i, 1); } catch (e) { ok = false; } } return ok; })()`, h.ctx);
  const w = vm.runInContext(`[CODEX.length, CODEX.some((e) => e.id === "biome_3"), CODEX.some((e) => e.id === "biome_4"),
    ["en", "it"].every((l) => { lang = l; return !t("cx_biome_3").startsWith("cx_") && !t("cx_biome_4").startsWith("cx_"); })]`, h.ctx);
  check("Ambienti: Fuoco e Ghiaccio disegnati senza errori, schede Codex e testi EN/IT", drawn && w[0] === 29 && w[1] && w[2] && w[3], JSON.stringify({ drawn, w })); // [v2.2.0] 29 schede
}
{
  // Skin Neon a 2000 monete: file, cache PWA, avviso allo sblocco
  const root = path.join(__dirname, "..");
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const s = SKINS.find((k) => k.id === "neon");
    selectMode("classic"); startGame();
    stats.coins = 1999; checkSkinUnlocks(); const before = !!stats.skinSeen.neon;
    stats.coins = 2000; checkSkinUnlocks();
    return { need: s && s.need, file: s && s.file, before, after: !!stats.skinSeen.neon, toast: toasts.some((x) => x.text.includes("Neon")) };
  })()`, h.ctx);
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const file = fs.existsSync(path.join(root, "Assets", "player_neon.png"));
  check("Skin Neon: sblocco a 2000 monete con avviso, file presente e nella cache PWA",
    r.need === 2000 && r.file === "Assets/player_neon.png" && !r.before && r.after && r.toast && file && sw.includes('"Assets/player_neon.png"'),
    JSON.stringify({ ...r, png: file }));
}
{
  // START subito sotto il titolo, poi record, progressi e modalità
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const menu = html.slice(html.indexOf('id="screen-menu"'), html.indexOf("<!-- PRACTICE"));
  const order = ["<h1>", 'id="btn-start"', 'id="menu-record"', 'id="btn-progress"', 'class="modes"', 'class="menu-grid"'].map((k) => menu.indexOf(k));
  check("Menu: START subito sotto il titolo, record/progressi/modalità sotto", order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])) &&
    /<\/h1>\s*(<!--[^>]*-->\s*)?<button id="btn-start"/.test(menu), order.join(","));
}

// ---- [v1.9.3] Progressione: titoli, prossimi traguardi, skin Rainbow, link Instagram ----
{
  // Skin Rainbow a 3000 monete: striscia di 7 colori, file nella cache PWA e nei controlli di rilascio
  const root = path.join(__dirname, "..");
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const s = SKINS.find((k) => k.id === "rainbow");
    selectMode("classic"); startGame();
    stats.coins = 2999; checkSkinUnlocks(); const before = !!stats.skinSeen.rainbow;
    stats.coins = 3000; checkSkinUnlocks(); checkSkinUnlocks(); stats.coins = 3500; checkSkinUnlocks();
    return { need: s && s.need, frames: s && s.frames, pal: RAINBOW.length, before, after: !!stats.skinSeen.rainbow,
      toasts: toasts.filter((x) => x.text.includes("Rainbow")).length, run: runSkins.filter((x) => x === "rainbow").length,
      names: ["en", "it"].every((l) => { lang = l; return t("skin_rainbow") === "Rainbow" && t("htp_skins").includes("3000"); }) };
  })()`, h.ctx);
  const png = fs.readFileSync(path.join(root, "Assets", "player_rainbow.png"));
  const w = png.readUInt32BE(16), ht = png.readUInt32BE(20);
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const ps = fs.readFileSync(path.join(root, "tools", "check.ps1"), "utf8");
  const yml = fs.readFileSync(path.join(root, ".github", "workflows", "release.yml"), "utf8");
  check("Skin Rainbow: sblocco a 3000 monete con un solo avviso, 7 colori, file nella cache PWA e nei controlli",
    r.need === 3000 && r.frames === 7 && r.pal === 7 && !r.before && r.after && r.toasts === 1 && r.run === 1 && r.names &&
      w === 7 * 21 && ht === 21 && sw.includes('"Assets/player_rainbow.png"') && ps.includes("player_rainbow.png") && yml.includes("Assets/player_rainbow.png"),
    JSON.stringify({ ...r, w, ht }));
}
{
  // Un colore al secondo di gioco, in ordine, poi da capo; fermo in pausa
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const seq = [0, 0.99, 1, 2.5, 6.99, 7, 13.2].map((v) => { runTime = v; return rainbowIndex(); });
    selectMode("classic"); startGame(); countdown = 0; update(STEP); items = []; spawnTimer = -1e9; windTimer = 1e9;
    const start = rainbowIndex();
    for (let i = 0; i < Math.round(1.2 / STEP); i++) update(STEP);
    const playing = rainbowIndex() + (state === "playing" ? "" : state);
    togglePause(); const i0 = rainbowIndex();
    return { seq: seq.join(""), start, playing, i0 };
  })()`, h.ctx);
  // in pausa il ciclo del gioco (loop) continua a girare: il colore non deve cambiare
  let tm = 0;
  const loop = h.rafQueue[h.rafQueue.length - 1];
  for (let i = 0; i < 240; i++) { tm += 1000 / 60; loop(tm); }
  r.paused = vm.runInContext("state + '/' + rainbowIndex()", h.ctx);
  check("Skin Rainbow: cambia colore ogni secondo di partita nell'ordine della palette, riparte dal rosso e si ferma in pausa",
    r.seq === "0012606" && r.start === 0 && r.playing === "1" && r.paused === "paused/" + r.i0, JSON.stringify(r));
}
{
  // Fotogrammi tagliati dalla striscia con solo drawImage (nessuna lettura dei pixel)
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const calls = [];
    const realCreate = document.createElement;
    document.createElement = (tag) => {
      const e = realCreate(tag);
      if (tag === "canvas") e.getContext = () => ({ drawImage: (...a) => calls.push(a.slice(1)), getImageData: () => { throw new Error("pixel"); } });
      return e;
    };
    const sheet = SKIN_IMG.rainbow; sheet.width = 147; sheet.height = 21; sheet.onload();
    document.createElement = realCreate;
    settings.skin = "rainbow"; stats.coins = 3000;
    runTime = 3.4; const img = skinImg();
    return { n: SKIN_FRAMES.rainbow.length, src: calls.map((c) => c[0]).join(","), same: img === SKIN_FRAMES.rainbow[3], loaded: img.loaded, w: img.width };
  })()`, h.ctx);
  check("Skin Rainbow: 7 fotogrammi da 21 px ricavati dalla striscia; in gioco si usa quello del secondo attuale",
    r.n === 7 && r.src === "0,21,42,63,84,105,126" && r.same && r.loaded && r.w === 21, JSON.stringify(r));
}
{
  // La skin è solo grafica: Daily identica con Rainbow e con la skin classica
  const run = (skin) => {
    const st = { schema: 4, coins: 5000, skinSeen: {} };
    const h = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true, skin }), ctcStats: JSON.stringify(st) });
    let s = 7;
    const m = Object.create(Math);
    m.random = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
    h.ctx.Math = m;
    vm.runInContext("Math = globalThis.Math", h.ctx);
    return vm.runInContext(`(() => {
      selectMode("daily"); dailyKey = "2026-12-17"; startGame(); dailyKey = "2026-12-17"; dailySeed = hashString("ctc-" + dailyKey);
      let n = 0;
      while ((state === "countdown" || state === "playing") && runTime < 40) {
        if (state === "playing" && n++ % 20 === 0) {
          let best = 0, bestD = -1;
          for (let k = 0; k < 8; k++) { const cx = 30 + k * 60; let d = 1e9;
            for (const it of items) if (it.bad && it.y > player.y - 260 && it.y < player.y + 40) d = Math.min(d, Math.abs(it.x + it.size / 2 - cx));
            if (d > bestD) { bestD = d; best = cx; } }
          targetX = best - player.w / 2;
        }
        update(STEP); draw();
      }
      return [currentSkin().id, state, runTime.toFixed(4), score, run.coins, player.x.toFixed(3)].join("/");
    })()`, h.ctx);
  };
  const a = run("rainbow"), b = run("default");
  check("Skin Rainbow: la Daily dà gli stessi risultati della skin classica", a.startsWith("rainbow/") && b.startsWith("default/") &&
    a.slice(8) === b.slice(8), a + "  " + b);
}
{
  // Titoli: si ricavano dal livello; annunciati una sola volta quando si supera la soglia
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    const at = [1, 4, 5, 9, 10, 24, 25, 49, 50].map((l) => CTC_PROGRESS.title(l)).join(",");
    lang = "it"; selectMode("classic"); startGame();
    let need = 0; for (let l = 1; l < 5; l++) need += levelNeed(l);
    stats.xp = need - 3; run.coins = 10; stage = 0;
    progressFinish(); const l1 = []; progressGameOverLines(l1);
    progressFinish(); const l2 = []; progressGameOverLines(l2);
    const names = ["en", "it"].every((g) => { lang = g; return TITLES.every((x) => !t("title_" + x.id).startsWith("title_")); });
    lang = "it";
    return { at, t1: l1.filter((x) => x.startsWith("Nuovo titolo")).length, t2: l2.filter((x) => x.startsWith("Nuovo titolo")).length,
      line: l1.find((x) => x.startsWith("Nuovo titolo")), next: l2.find((x) => x.startsWith("Prossimo")), lv: progressLevel(), names };
  })()`, h.ctx);
  check("Titoli: soglie 1/5/10/15/20/25/35/50, annuncio una sola volta al passaggio, prossimo traguardo a fine partita",
    r.at === "rookie,rookie,collector,collector,hunter,acrobat,legend,champion,master" && r.t1 === 1 && r.t2 === 0 &&
      r.line === "Nuovo titolo: Raccoglitore" && /^Prossimo: .+ \d+\/\d+$/.test(r.next || "") && r.lv >= 5 && r.names,
    JSON.stringify(r));
}
{
  // Prossimi traguardi dai dati già salvati: skin, titolo, obiettivi, Codex
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    stats.coins = 2500; stats.xp = 0;
    const g1 = CTC_PROGRESS.goals();
    stats.coins = 4000; stats.xp = 1e9;
    const g2 = CTC_PROGRESS.goals();
    return { skin1: g1[0].name + " " + g1[0].have + "/" + g1[0].need, title1: g1[1].name + " " + g1[1].have + "/" + g1[1].need,
      keys: g1.map((g) => g.key).join(","), codexNeed: g1[3].need, skinDone: g2[0].done, titleDone: g2[1].done };
  })()`, h.ctx);
  check("Prossimi traguardi: skin Rainbow 2500/3000, titolo successivo, obiettivi e Codex; completati quando finiti",
    r.skin1 === "Rainbow 2500/3000" && r.title1 === "Collector 1/5" && r.keys === "skin,title,ach,codex" && r.codexNeed === 29 && r.skinDone && r.titleDone, // [v2.2.0] 29 schede
    JSON.stringify(r));
}
{
  // Schermata Progressi con traguardi; con rewards = false si torna alla v1.9.2 (niente titoli né traguardi)
  const h = loadGame();
  const r = vm.runInContext(`(() => {
    lang = "it"; stats.coins = 1200;
    progressRender();
    const rows = (box) => box.children.map((c) => (c.children[0] && c.children[0].textContent) || "").join("|");
    const on = rows($("progress-list"));
    PROGRESS_CONFIG.rewards = false;
    $("progress-list").children.length = 0; // lo stub del DOM non svuota con textContent
    progressRender();
    const off = rows($("progress-list"));
    selectMode("classic"); startGame(); run.coins = 5; progressFinish(); const l = []; progressGameOverLines(l);
    return { on: on.includes("Prossimi traguardi") && on.includes("Skin Neon (monete totali)") && /Livello 1 · Novizio/.test(on),
      off: !off.includes("Prossimi traguardi") && !off.includes("Novizio"), lines: l.some((x) => x.startsWith("Prossimo") || x.startsWith("Nuovo titolo")) };
  })()`, h.ctx);
  check("Progressi: sezione Prossimi traguardi e titolo; con rewards = false spariti senza toccare i dati",
    r.on && r.off && !r.lines, JSON.stringify(r));
}
{
  // Vecchio profilo: Rainbow già raggiunta senza avviso doppio, campi sconosciuti conservati, nessun nuovo campo salvato
  const old = { schema: 4, coins: 3200, xp: 5000, skinSeen: { green: true, pink: true, neon: true }, ach: { all_skins: true }, futureField: { a: 1 } };
  const h = loadGame({ ctcStats: JSON.stringify(old), ctcSettings: JSON.stringify({ welcomeDone: true, skin: "rainbow" }) });
  const r = vm.runInContext(`(() => {
    selectMode("classic"); startGame(); checkSkinUnlocks();
    saveStats();
    const saved = JSON.parse(localStorage.getItem("ctcStats"));
    return { skin: currentSkin().id, seen: !!stats.skinSeen.rainbow, toast: toasts.some((x) => x.text.includes("Rainbow")),
      future: saved.futureField && saved.futureField.a === 1, ach: saved.ach.all_skins === true,
      noNew: !("title" in saved) && !("titles" in saved) && !("goals" in saved) };
  })()`, h.ctx);
  check("Vecchio profilo con 3200 monete: Rainbow disponibile senza avviso doppio, campi sconosciuti e obiettivi conservati",
    r.skin === "rainbow" && r.seen && !r.toast && r.future && r.ach && r.noNew, JSON.stringify(r));
}
{
  // Allenamento: nessun titolo, XP o sblocco skin
  const h = loadGame({ ctcStats: JSON.stringify({ schema: 4, coins: 2999, xp: 0 }) });
  const r = vm.runInContext(`(() => {
    setPractice("wall", 5, 1); startPractice(); countdown = 0; update(STEP);
    stats.coins = 2999; coinsCaught = 1; checkSkinUnlocks();
    for (let i = 0; i < 120; i++) update(STEP);
    return { xp: stats.xp, seen: !!stats.skinSeen.rainbow };
  })()`, h.ctx);
  check("Allenamento escluso dalla progressione: nessun XP e nessuno sblocco Rainbow", r.xp === 0 && !r.seen, JSON.stringify(r));
}
{
  // Scheda Social in Impostazioni con il link a Instagram; nel menu nessun logo né scritta
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const menu = html.slice(html.indexOf('id="screen-menu"'), html.indexOf("<!-- PRACTICE"));
  const sett = html.slice(html.indexOf('id="screen-settings"'), html.indexOf("</div>", html.indexOf('id="btn-data"')));
  const soc = html.slice(html.indexOf('id="screen-social"'), html.indexOf("<!-- GRAPHICS"));
  const a = soc.slice(soc.indexOf("<a"), soc.indexOf("</a"));
  const okHtml = !menu.includes("instagram") && !menu.includes("fknclemmy") && !menu.includes("<svg class=\"ig") &&
    sett.includes('id="btn-social"') && a.includes('href="https://www.instagram.com/fknclemmy/"') &&
    a.includes('target="_blank"') && a.includes('rel="noopener noreferrer"') && soc.includes('id="btn-social-back"');
  const h = loadGame({ ctcSettings: JSON.stringify({ welcomeDone: true }) });
  const r = vm.runInContext(`(() => {
    goTo("settings"); syncScreens(); $("btn-social").click(); syncScreens();
    const shown = state === "social" && !$("screen-social").classList.contains("hidden") && $("screen-settings").classList.contains("hidden");
    const names = ["en", "it"].every((l) => { lang = l; return t("social") === "SOCIAL" && !t("social_info").startsWith("social"); });
    return { shown, names };
  })()`, h.ctx);
  h.ctx.emit("keydown", { key: "Enter", target: { tagName: "A" }, preventDefault() {} });
  const st1 = h.state;
  h.ctx.emit("keydown", { key: "Escape", target: { tagName: "BODY" }, preventDefault() {} });
  const st2 = h.state;
  check("Impostazioni: scheda Social con il link a Instagram (nuova scheda); Invio sul link non fa altro, Esc torna alle Impostazioni; menu senza logo",
    okHtml && r.shown && r.names && st1 === "social" && st2 === "settings", JSON.stringify({ okHtml, ...r, st1, st2 }));
}

/* [v1.9.4] Modularizzazione: ogni modulo è caricato una volta sola, esiste, è nella cache offline
   (sw.js) e nell'exe (package.json), e game.js (ciclo e avvio) viene dopo tutti i moduli */
{
  const root = path.join(__dirname, "..");
  const { scriptFiles, coreFiles, EXTRA_FILES } = require("../tools/game-files.js");
  const files = scriptFiles(root);
  const mods = files.filter((f) => f.startsWith("src/"));
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const pkgFiles = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).build.files;
  const inPkg = (f) => pkgFiles.includes(f) || (f.startsWith("src/") && pkgFiles.includes("src/**/*"));
  const onDisk = fs.readdirSync(path.join(root, "src"), { recursive: true })
    .map((f) => "src/" + String(f).replace(/\\/g, "/")).filter((f) => f.endsWith(".js"));
  const ev = {
    modules: mods.length,
    unique: new Set(files).size === files.length,
    exist: files.every((f) => fs.existsSync(path.join(root, f))),
    allLoaded: onDisk.every((f) => mods.includes(f)),
    offline: files.every((f) => sw.includes(`"${f}"`)),
    exe: files.every(inPkg),
    order: files.indexOf("game.js") === coreFiles(root).length - 1 &&
      EXTRA_FILES.every((f) => files.indexOf(f) > files.indexOf("game.js")) && files.indexOf("game.js") > files.indexOf(mods[mods.length - 1])
  };
  check("Moduli: caricati una volta, presenti, in cache offline e nell'exe; game.js dopo i moduli",
    ev.modules >= 20 && ev.unique && ev.exist && ev.allLoaded && ev.offline && ev.exe && ev.order, JSON.stringify(ev));
}
{
  // nessuna doppia registrazione: un solo ascoltatore per evento della finestra e un solo ciclo attivo
  const counts = {};
  const h2 = (() => {
    const { makeContext } = require("./harness.js");
    const ctx = makeContext({ ctcSettings: JSON.stringify({ welcomeDone: true }) });
    const seen = {};
    const add = ctx.addEventListener;
    ctx.addEventListener = (name, fn) => { seen[name] = (seen[name] || 0) + 1; add(name, fn); };
    for (const f of require("../tools/game-files.js").scriptFiles(path.join(__dirname, "..")))
      vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), ctx, { filename: f });
    return { seen, raf: ctx.__rafQueue.length };
  })();
  Object.assign(counts, h2.seen);
  check("Moduli: nessuna doppia registrazione (un ascoltatore per tasto/finestra) e un solo ciclo di gioco",
    counts.keydown === 1 && counts.keyup === 1 && counts.blur === 1 && h2.raf === 1,
    JSON.stringify({ ...counts, cicli: h2.raf }));
}

require("./expedition.js")(check); // [v2.0.0]
require("./languages.js")(check); // [v2.0.1]
require("./v210.js")(check); // [v2.1.0]
require("./v220.js")(check); // [v2.2.0]
require("./sw.js")(check).catch((err) => {
  check("Service worker", false, err.stack);
}).then(() => {
  console.log(failures === 0 ? `\n== TUTTI I ${total} TEST SUPERATI ==` : `\n== ${failures} TEST FALLITI su ${total} ==`);
  process.exit(failures === 0 ? 0 : 1);
});
