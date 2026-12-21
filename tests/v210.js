/* [v2.1.0] Test di "Spedizione per tutti" (chiamati da tests/run.js; da solo: node tests/v210.js).
   Prima parte: difetti riprodotti sulla 2.0.1 (carte, contatti, tasti, salvataggi, indirizzi).
   Seconda parte: ripresa della corsa, livelli, regole pure.
   Ogni test stampa PASS/FAIL + evidenza misurata, come gli altri. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { makeContext } = require("./harness.js");
const { scriptFiles } = require("../tools/game-files.js");
const ROOT = path.join(__dirname, "..");
const SOURCES = scriptFiles(ROOT).map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]);
const STEP = 1 / 240;

// tutto il gioco come index.html, con salvataggi e indirizzo scelti dal test
function boot(store, search = "") {
  const ctx = makeContext({ ctcSettings: JSON.stringify({ welcomeDone: true, lang: "it" }), ...(store || {}) });
  ctx.location.search = search;
  for (const [f, src] of SOURCES) vm.runInContext(src, ctx, { filename: f });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, run,
    store: () => Object.fromEntries(ctx.localStorage._store),
    key: (type, key, extra) => ctx.emit(type, { key, repeat: false, preventDefault() {}, target: { tagName: "BODY" }, ...extra }),
    // passi di logica senza disegno
    steps: (n) => run(`for (let i = 0; i < ${n}; i++) { gameTime += STEP; update(STEP); }`)
  };
}
// Spedizione già in gioco, con le carte indicate e il campo vuoto
function exped(cards = [], coins = 0, seed = 5) {
  const g = boot();
  g.run(`selectMode("expedition"); startGame(); startExpedition(${seed}); state = "playing"; countdown = 0;
    exped.picks = ${JSON.stringify(cards)}; coinsCaught = ${coins}; stage = Math.floor(coinsCaught / stageSizeNow()); items = []; spawnTimer = -1e9;`);
  return g;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

module.exports = function v210Tests(check) {
  const test = (name, fn) => {
    try {
      const [ok, ev] = fn();
      check(name, ok, typeof ev === "string" ? ev : JSON.stringify(ev));
    } catch (e) {
      check(name, false, String((e && e.stack) || e).split("\n").slice(0, 2).join(" "));
    }
  };

  // ==== 01 CARTE ====
  test("Carte: velocità attese a 75, 79, 150 e 225 monete (calcolo e spostamento vero)", () => {
    const want = { 75: [980, 1078, 1225], 79: [1000, 1100, 1250], 150: [1000, 1100, 1250], 225: [1000, 1100, 1250] };
    const got = {};
    let ok = true;
    for (const [coins, row] of Object.entries(want)) {
      got[coins] = [[], ["b_swift"], ["p_haste"]].map((cards, i) => {
        const g = exped(cards, Number(coins));
        const v = g.run("currentPlayerSpeed()");
        // accelerazione esaurita, poi spazio percorso in 24 passi (0,1 s)
        const px = g.run(`player.x = 0; player.vx = currentPlayerSpeed(); keys.ArrowRight = true; windCur = 0; windTarget = 0;
          { const x0 = player.x; for (let i = 0; i < 24; i++) movePlayer(STEP); (player.x - x0) / (24 * STEP); }`);
        if (!near(v, row[i], 0.01) || !near(px, row[i], 0.5)) ok = false;
        return [Math.round(v), Math.round(px)];
      });
    }
    const two = ["b_swift,b_swift", "b_swift,p_haste"].map((c) => exped(c.split(","), 150).run("currentPlayerSpeed()"));
    ok = ok && near(two[0], 1200, 0.01) && near(two[1], 1350, 0.01);
    return [ok, { got, due: two }];
  });
  test("Carte: la velocità vale anche col Re, sparisce al riavvio e nelle altre modalità", () => {
    const g = exped(["b_swift", "p_haste"], 225);
    g.run("exped.phase = 'boss'; startBoss(1)");
    const boss = g.run("currentPlayerSpeed()");
    g.run("startGame()");
    const again = g.run("coinsCaught = 225; currentPlayerSpeed()");
    const others = ["classic", "daily", "time"].map((m) => g.run(`goToMenu(); selectMode("${m}"); startGame(); coinsCaught = 225; currentPlayerSpeed()`));
    return [near(boss, 1350, 0.01) && again === 1000 && others.every((v) => v === 1000), { boss, again, others }];
  });
  test("Carte: nessuna combinazione ottenibile supera la finestra del Perfect Dodge per passo", () => {
    const g = exped([], 225);
    const max = g.run(`(() => { let m = 0; for (const a of EXP_CARDS) for (const b of EXP_CARDS) { if (a === b && a.max < 2) continue;
      exped.picks = [a.id, b.id]; m = Math.max(m, currentPlayerSpeed()); } return m; })()`);
    return [max * STEP < g.run("CONFIG.perfectDodgeDist"), `${max} px/s = ${(max * STEP).toFixed(2)} px per passo`];
  });
  test("Patto della fretta: oggetti il 15% più spesso (0,480 s -> 0,41739 s)", () => {
    const times = (cards) => {
      const g = exped(cards, 224); // intervallo minimo raggiunto
      return g.run(`(() => { spawnTimer = 0; const at = []; const orig = spawnItem; spawnItem = () => at.push(runTime);
        for (let i = 0; i < 240 * 20; i++) { calmTimer = 0; update(STEP); } spawnItem = orig;
        return [currentSpawnInterval(), (at[at.length - 1] - at[0]) / (at.length - 1)]; })()`);
    };
    const a = times([]), b = times(["p_haste"]);
    return [near(a[0], 0.48, 1e-9) && near(b[0], 0.48 / 1.15, 1e-9) && near(a[1], a[0], STEP + 1e-6) && near(b[1], b[0], STEP + 1e-6),
      `senza ${a[0].toFixed(5)}/${a[1].toFixed(5)} s, con ${b[0].toFixed(5)}/${b[1].toFixed(5)} s`];
  });
  test("Patto dell'avidità: +50% esatto su monete, oro, combo, Frenesia e sfiori; residuo azzerato", () => {
    const collect = (g, kind, n, pre = "") => g.run(`(() => { ${pre} const s0 = score;
      for (let i = 0; i < ${n}; i++) { ${pre} hitStop = 0; const it = makeItem(player.x + 10, "${kind}"); it.y = player.y; items = [it]; coinsCaught = 1; update(STEP); }
      return score - s0; })()`);
    const none = "streak = 0; feverMeter = 0; feverTimer = 0;";
    const r = {
      due: collect(exped(["p_greed"]), "coin", 2, none),
      dieci: collect(exped(["p_greed"]), "coin", 10, none),
      oro: collect(exped(["p_greed"]), "gold", 2, none),
      combo: collect(exped(["p_greed"]), "coin", 2, "streak = 10; feverMeter = 0; feverTimer = 0;"),
      frenesia: collect(exped(["p_greed"]), "coin", 3, "streak = 0; feverTimer = 5;"),
      sfiori: exped(["p_greed"]).run("(() => { const s0 = score; for (let i = 0; i < 4; i++) { grazeTimer = 0; feverMeter = 0; feverTimer = 0; registerGraze(false); } return score - s0; })()"),
      senza: collect(exped([]), "coin", 10, none)
    };
    const g = exped(["p_greed"]);
    collect(g, "coin", 1, none);
    g.run("startGame(); startExpedition(5); state = 'playing'; countdown = 0; exped.picks = ['p_greed']; spawnTimer = -1e9;");
    r.riavvio = collect(g, "coin", 1, none);
    return [r.due === 3 && r.dieci === 15 && r.oro === 15 && r.combo === 9 && r.frenesia === 9 && r.sfiori === 12 && r.senza === 10 && r.riavvio === 1, r];
  });
  test("Patto dell'avidità: su ondate vere la scia di monete passa insieme al varco; monete normali invariate", () => {
    const worst = {};
    for (const id of ["wall", "stairs", "arrow", "snake", "pincer", "checker"]) {
      const g = exped(["p_greed"], 200);
      worst[id] = g.run(`(() => {
        wavePlan = Object.assign({ id: "${id}", tier: 2 }, (() => { useRng(7); const b = PATTERNS["${id}"].build(2); return { rows: b.rows, path: choosePath(b.rows), bonus: [] }; })());
        const rows = wavePlan.rows.length; spawnWave();
        const list = items.slice(); const bats = list.filter((i) => i.bad), coins = list.filter((i) => !i.bad);
        const idx = (it) => Math.round(-(it.y + it.size) / (currentFall() * waveRowSeconds(wavePlan)));
        for (const it of list) it.row = idx(it);
        player.x = -5000; const at = new Map();
        const move = movePlayer; movePlayer = () => {};
        for (let s = 0; s < 240 * 8; s++) { update(STEP); state = "playing"; for (const it of list) if (!at.has(it) && it.y + it.size / 2 >= 610) at.set(it, s / 240); }
        movePlayer = move;
        let w = 0; for (const c of coins) for (const b of bats) if (b.row === c.row) w = Math.max(w, Math.abs(at.get(c) - at.get(b)));
        return w; })()`);
    }
    const plain = exped(["p_greed"], 200).run("makeItem(100, 'coin').speedMul");
    const max = Math.max(...Object.values(worst));
    return [max <= 0.03 && plain === 1, `scarto massimo ${max.toFixed(3)} s ${JSON.stringify(worst)}, moneta normale x${plain}`];
  });
  test("Scudo di scorta: arriva anche allo scontro con il Re, come dice la carta", () => {
    const g = exped(["b_shield"], 225);
    g.run("shield = false; expStartBoss()");
    const a = g.run("shield");
    const h = exped(["b_shield", "p_blood"], 225);
    h.run("shield = false; expStartBoss()");
    return [a === true && h.run("shield") === false, `con la carta=${a}, con il patto del sangue=${h.run("shield")}`];
  });

  // ==== 02 CONTATTI ====
  // stessi oggetti nei due ordini possibili dell'array: l'esito deve essere uguale
  const clash = (mode, kinds, setup = "", after = "") => [kinds, [...kinds].reverse()].map((order) => {
    const g = boot();
    g.run(`selectMode("${mode}"); startGame(); state = "playing"; countdown = 0; spawnTimer = -1e9; coinsCaught = 3; score = 10;
      globalThis.__ends = 0; { const f = finishGame; finishGame = () => { globalThis.__ends++; f(); }; } ${setup}
      items = ${JSON.stringify(order)}.map((k) => { const it = makeItem(player.x + 10, k); it.x = it.baseX = player.x + 10; it.amp = 0; it.delay = 0; it.y = player.y + 4; return it; });
      update(STEP);`);
    const now = g.run("({ state, lives, score, coins: coinsCaught, shield, saves: run.shieldSaves, invuln: +invuln.toFixed(2), time: +timeLeft.toFixed(2) })");
    if (after) g.run(after);
    g.steps(240 * 3);
    return { ...now, fini: g.run("globalThis.__ends"), partite: g.run("stats.games") };
  });
  const same = (r) => JSON.stringify(r[0]) === JSON.stringify(r[1]);
  test("Contatti: due pipistrelli senza protezione = 0 vite, una morte, un riepilogo", () => {
    const r = clash("classic", ["bat", "bat"]);
    return [same(r) && r[0].lives === 0 && r[0].state === "dying" && r[0].fini === 1 && r[0].partite === 1, r];
  });
  test("Contatti: pipistrello e moneta in Classic = morte, punti e monete invariati", () => {
    const r = clash("classic", ["bat", "coin"]);
    return [same(r) && r[0].state === "dying" && r[0].score === 10 && r[0].coins === 3, r];
  });
  test("Contatti: scudo e pipistrello = sopravvivi, scudo consumato una volta, nessuna invulnerabilità regalata", () => {
    const r = clash("classic", ["shield", "bat"]);
    return [same(r) && r[0].state === "playing" && !r[0].shield && r[0].saves === 1 && r[0].invuln === 0, r];
  });
  test("Contatti: uno scudo ferma un solo colpo (scudo e due pipistrelli = morte)", () => {
    const r = clash("classic", ["shield", "bat", "bat"]);
    return [same(r) && r[0].state === "dying" && r[0].saves === 1 && r[0].lives === 0, r];
  });
  test("Contatti: con l'invulnerabilità attiva lo scudo non si consuma", () => {
    const r = clash("time", ["bat", "bat"], "invuln = 0.8; shield = true; timeLeft = 30;");
    return [same(r) && r[0].shield && r[0].saves === 0 && r[0].time > 29.9, r];
  });
  test("Contatti: Time Attack = una sola penalità, tempo mai negativo", () => {
    const r = clash("time", ["bat", "coin", "bat"], "timeLeft = 30;");
    const low = clash("time", ["bat", "bat"], "timeLeft = 2;");
    return [same(r) && same(low) && near(r[0].time, 25, 0.02) && r[0].invuln > 0 && low.every((x) => x.time === 0 && x.fini === 1), { r: r[0], low: low[0] }];
  });
  test("Contatti: Ultimo respiro usato una volta sola, anche con due pipistrelli insieme", () => {
    const pre = "startExpedition(5); exped.picks = ['r_second'];";
    const r = clash("expedition", ["bat", "bat"], pre);
    const again = clash("expedition", ["bat", "bat"], pre + "exped.secondUsed = true;");
    return [same(r) && r[0].state === "playing" && r[0].invuln > 1 && again.every((x) => x.state === "dying" && x.lives === 0), { r: r[0], poi: again[0] }];
  });
  const bossSetup = "startExpedition(5); coinsCaught = 225; stage = 9; exped.sector = 3; exped.phase = 'boss'; startBoss(1);";
  const dive = "boss.step = 'dive'; boss.attack = 'dive'; boss.diving = 1; boss.x = boss.diveX = player.x + 25; boss.diveY = player.y - boss.y;";
  test("Contatti: ultima moneta del Re e colpo fatale nello stesso passo = sconfitta, in ogni ordine", () => {
    const r = clash("expedition", ["bat", "coin"], bossSetup + "boss.step = 'window'; boss.t = 2; boss.hp = 1;");
    const d = clash("expedition", ["coin", "coin"], bossSetup + dive + "boss.hp = 1;");
    return [same(r) && r[0].state === "dying" && r[0].score === 10 && same(d) && d[0].state === "dying" && d[0].score === 10, { pipistrello: r[0], picchiata: d[0] }];
  });
  test("Contatti: picchiata e pipistrello insieme, con scudo = sopravvivi (il contatto col Re copre il passo)", () => {
    const r = clash("expedition", ["bat", "shield"], bossSetup + dive);
    const n = clash("expedition", ["bat", "bat"], bossSetup + dive);
    return [same(r) && r[0].state === "playing" && r[0].saves === 1 && !r[0].shield && same(n) && n[0].state === "dying" && n[0].lives === 0 && n[0].fini === 1, { scudo: r[0], senza: n[0] }];
  });
  test("Contatti: Allenamento senza ricompense permanenti, Zen senza pericoli", () => {
    const g = boot();
    const snap = () => g.run("JSON.stringify([stats.best, stats.exped, stats.coins, stats.games, stats.xp, stats.ach, stats.powerups])");
    const before = snap();
    g.run(`startPractice(); state = "playing"; countdown = 0;
      items = ["shield", "coin", "bat", "bat"].map((k) => { const it = makeItem(player.x + 10, k); it.y = player.y + 4; return it; }); update(STEP);`);
    g.steps(240 * 3);
    const state = g.run("state");
    const z = boot();
    z.run('selectMode("zen"); startGame(); state = "playing"; countdown = 0;');
    const bats = z.run("(() => { let n = 0; for (let i = 0; i < 240 * 60; i++) { update(STEP); n += items.filter((x) => x.bad).length; } return n; })()");
    return [before === snap() && state === "practice" && bats === 0, { invariato: before === snap(), state, bats }];
  });

  // ==== INPUT ====
  test("Tasti: A/a e D/d sono lo stesso tasto in pressione e rilascio, in ogni combinazione", () => {
    const out = {};
    for (const [down, up] of [["A", "a"], ["a", "A"], ["D", "d"], ["d", "D"], ["a", "a"], ["ArrowLeft", "ArrowLeft"]]) {
      const g = boot();
      g.run('selectMode("classic"); startGame(); state = "playing"; countdown = 0; spawnTimer = -1e9;');
      g.key("keydown", down);
      g.steps(24);
      const moving = Math.abs(g.run("player.vx"));
      g.key("keyup", up);
      g.steps(120);
      out[down + "/" + up] = [Math.round(moving), +g.run("player.vx").toFixed(2), g.run("Object.values(keys).filter(Boolean).length")];
    }
    return [Object.values(out).every(([m, v, k]) => m > 100 && v === 0 && k === 0), out];
  });
  test("Tasti: perdita del focus, pausa, campi di testo e Dash tenuto premuto", () => {
    const g = boot();
    g.run('selectMode("classic"); startGame(); state = "playing"; countdown = 0; spawnTimer = -1e9; settings.dash = true;');
    g.key("keydown", "D");
    g.ctx.emit("blur");
    const blur = g.run("[state, Object.values(keys).filter(Boolean).length]");
    g.key("keydown", "p");
    g.key("keydown", "a", { target: { tagName: "TEXTAREA" } });
    const text = g.run("!!keys.a");
    g.key("keydown", "W");
    g.steps(2);
    g.key("keydown", "w", { repeat: true });
    g.steps(240 * 6);
    const dashes = g.run("dash.count");
    // tasto premuto alla fine di una partita: la successiva parte ferma
    g.key("keydown", "A");
    g.run("startGame()");
    const left = g.run("Object.values(keys).filter(Boolean).length");
    return [blur[0] === "paused" && blur[1] === 0 && !text && dashes === 1 && left === 0, { blur, text, dashes, left }];
  });

  // ==== 03 SALVATAGGI E INDIRIZZI ====
  const profile = { schema: 4, games: 12, playTime: 345.75, coins: 640, gold: 20, xp: 900, best: { classic: 420, time: 35, zen: 150, expedition: 700 },
    daily: { "2026-12-01": 210 }, exped: { runs: 3, sectors: 5, bosses: 1, wins: 1, bestWin: 312, pactWin: 1 }, codex: { coin: true }, ach: { first_coin: true }, history: [], missions: null };
  const wrap = (stats) => JSON.stringify({ app: "catch-the-coin", format: 1, version: "2.0.1", stats });
  const withBad = (field, v) => {
    const s = JSON.parse(JSON.stringify(profile));
    const [a, b] = field.split("/");
    if (b) s[a][b] = v;
    else s[a] = v;
    return s;
  };
  const FIELDS = ["best/classic", "best/time", "best/zen", "best/expedition", "daily/2026-12-01", "exped/wins", "exped/bestWin", "xp", "best", "daily", "exped"];
  const VALUES = ["abc", "", null, -5, 1.5, 1e300, [], {}, true];
  test("Importazione: un record non valido ferma tutto prima di scrivere (testi, negativi, null, array, fuori intervallo)", () => {
    const g = boot({ ctcStats: JSON.stringify(profile), highScore: "420" });
    g.run("saveStats()");
    const before = JSON.stringify(g.store());
    const passed = [];
    let n = 0;
    for (const f of FIELDS)
      for (const v of VALUES) {
        if (!f.includes("/") && f !== "xp" && v && typeof v === "object" && !Array.isArray(v)) continue; // un gruppo vuoto è valido
        n++;
        g.ctx.__text = wrap(withBad(f, v));
        g.run("disarmImport(); importClick(__text); if (importPending) importClick(__text);");
        if (g.run("reloadingSave")) { g.run("reloadingSave = false"); passed.push(f + "=" + JSON.stringify(v)); }
      }
    const msg = g.run("$('data-msg').textContent");
    const langs = g.run("LANGS.every((l) => typeof I18N[l].imp_bad_record === 'string' && I18N[l].imp_bad_record.includes('{f}'))");
    return [passed.length === 0 && JSON.stringify(g.store()) === before && langs && /record/.test(msg), `${n} casi, accettati per errore: ${passed.length} ${passed.slice(0, 4)}; chiavi invariate=${JSON.stringify(g.store()) === before}; "${msg}"`];
  });
  test("Importazione: profilo completo e salvataggi vecchi validi passano, frazioni dei tempi conservate", () => {
    const g = boot();
    g.ctx.__a = wrap(profile);
    g.ctx.__b = wrap({ schema: 1, games: 3, coins: 50, best: { classic: 12 } });
    g.ctx.__c = wrap(JSON.parse(boot({ ctcStats: JSON.stringify(profile) }).run("JSON.stringify(stats)")));
    const r = g.run("[__a, __b, __c].map((x) => { const c = checkSave(x); return [c.ok, c.ok && c.stats.playTime]; })");
    return [r.every((x) => x[0]) && r[0][1] === 345.75 && r[2][1] === 345.75, r];
  });
  test("Caricamento: ogni record rovinato torna al valore precedente, il resto del profilo resta; poi 100 punti fanno record", () => {
    const bad = [];
    for (const f of FIELDS)
      for (const v of ["abc", null, -5, []]) {
        const g = boot({ ctcStats: JSON.stringify(withBad(f, v)), ctcStatsPrevious: JSON.stringify(profile) });
        const s = JSON.parse(g.run("JSON.stringify(stats)"));
        const ok = s.best.classic === 420 && s.best.time === 35 && s.best.expedition === 700 && s.daily["2026-12-01"] === 210 && s.exped.wins === 1 && s.exped.bestWin === 312 && s.xp === 900 && s.coins === 640 && s.playTime === 345.75 && !!g.store().ctcStatsCorrupt;
        if (!ok) bad.push(f + "=" + JSON.stringify(v));
      }
    // senza copia precedente: predefinito del solo campo, poi un record nuovo si salva e si ritrova
    const saved = ["time", "expedition"].map((m) => {
      const g = boot({ ctcStats: JSON.stringify(withBad("best/" + m, "abc")) });
      g.run(`selectMode("${m}"); startGame(); score = 100; state = "playing"; finishGame();`);
      const h = boot(g.store());
      return [h.run(`stats.best.${m}`), h.run("stats.best.classic")];
    });
    return [bad.length === 0 && saved.every(([v, c]) => v === 100 && c === 420), `non recuperati: ${bad.length} ${bad.slice(0, 4)}; record dopo 100 punti: ${JSON.stringify(saved)}`];
  });
  test("Caricamento: la copia buona non viene sostituita da una revisione rovinata", () => {
    const g = boot({ ctcStats: JSON.stringify(withBad("best/time", "abc")), ctcStatsPrevious: JSON.stringify(profile) });
    g.run("stats.xp++; saveStats()");
    const prev = JSON.parse(g.store().ctcStatsPrevious);
    return [prev.best.time === 35, `precedente time=${JSON.stringify(prev.best.time)}`];
  });
  test("Indirizzo: ?ref=latest, ?contest=1 e ?test=0 non accendono la prova; ?test e ?test=1 sì", () => {
    const size = (q) => boot(null, q).run("[CONFIG.stageSize, TEST, DEBUG, UNLOCK_ALL, FORCE_PATTERN || '']");
    const r = {};
    for (const q of ["", "?ref=latest", "?contest=1", "?test=0", "?test=false", "?a=debug&b=unlockall", "?test", "?test=1", "?ref=x&test=1", "?debug", "?unlockall", "?pattern=stairs", "?pattern=boh"]) r[q] = size(q);
    const n = (q) => r[q][0];
    return [["", "?ref=latest", "?contest=1", "?test=0", "?test=false", "?a=debug&b=unlockall"].every((q) => n(q) === 20 && !r[q][1] && !r[q][2] && !r[q][3]) &&
      ["?test", "?test=1", "?ref=x&test=1"].every((q) => n(q) === 3) && r["?debug"][2] && r["?unlockall"][3] && r["?pattern=stairs"][4] === "stairs" && !r["?pattern=boh"][4], r];
  });
  test("Sessioni di prova: fine corsa, obiettivi e uscita non toccano i dati veri; la Giornaliera ritrova il record", () => {
    const real = boot({ ctcStats: JSON.stringify(profile), highScore: "420" });
    const today = real.run("todayKey()");
    real.run("stats.daily[todayKey()] = 77; saveStats();");
    const before = real.store();
    const out = {};
    for (const q of ["?test", "?unlockall", "?pattern=wall"]) {
      const g = boot(before, q);
      for (const m of ["classic", "daily"]) g.run(`selectMode("${m}"); startGame(); state = "playing"; score = 99999; stats.coins += 5000; checkAch(); finishGame();`);
      g.run("setLang('en')");
      g.ctx.emit("pagehide");
      const after = g.store();
      out[q] = [Object.keys(before).every((k) => after[k] === before[k]), Object.keys(after).filter((k) => !(k in before)).every((k) => k.startsWith("ctcTest:"))];
      const d = boot(after);
      out[q].push(d.run(`stats.daily["${today}"]`), d.run("stats.best.classic"));
    }
    return [Object.values(out).every(([a, b, d, c]) => a && b && d === 77 && c === 420), out];
  });

  // ==== 04 REGOLE PURE ====
  test("Regole: velocità, contatti, punti e record si provano da sole, senza gioco né pagina", () => {
    const ctx = vm.createContext({});
    for (const f of ["src/game/rules.js", "src/core/validate.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx);
    vm.runInContext("var defaultExped = () => ({ wins: 0 }), defaultExpx = () => ({ asc: 0 });", ctx);
    const r = vm.runInContext(`({
      v: [60, 63.2, 1000].map((p) => playerSpeedRule({ progress: p, start: 500, gain: 8, max: 1000, mul: 1.1, mulMax: 1.6 })),
      cap: playerSpeedRule({ progress: 1000, start: 500, gain: 8, max: 1000, mul: 9, mulMax: 1.6 }),
      hit: ["body,bat", "bat,body"].map((k) => JSON.stringify(resolveHits({ threats: k.split(","), invulnerable: false, shield: true, timed: false, secondWind: false, lives: 1 }))),
      pts: (() => { let c = 0, s = 0; for (let i = 0; i < 10; i++) { const x = scoreRule(1, 1.5, c); c = x.carry; s += x.points; } return [s, c]; })(),
      err: [recordErrors({ best: { time: "abc", vecchia: "x" }, daily: { "2026-12-01": -1 }, xp: NaN }), recordErrors({})]
    })`, ctx);
    return [near(r.v[0], 1078, 0.01) && near(r.v[2], 1100, 0.01) && near(r.cap, 1600, 0.01) && r.hit[0] === r.hit[1] && r.pts[0] === 15 && r.pts[1] === 0 && r.err[0].join() === "xp,best.time,daily.2026-12-01" && r.err[1].length === 0, r];
  });
  test("Sequenza Spedizione con carte -> menu -> Classic -> Daily -> Allenamento del Re -> Spedizione: niente si trascina", () => {
    const g = exped(["b_swift", "p_greed"], 150);
    g.run("exped.scoreCarry = 0.5; exped.secondUsed = true; keys.a = true; goToMenu();");
    const look = () => g.run("({ speed: expSpeedMul(), score: expScoreMul(), carry: exped.scoreCarry, picks: exped.picks.length, second: exped.secondUsed, keys: Object.values(keys).filter(Boolean).length, lives, boss: boss.on, hidden: playerHidden, inv: invuln })");
    const seen = [];
    for (const m of ["classic", "daily"]) {
      g.run(`selectMode("${m}"); startGame()`);
      seen.push(look());
      g.run("state = 'playing'; keys.d = true; endRun('bat'); goToMenu()");
    }
    g.run("startBossPractice(2)");
    seen.push(look());
    g.run("finishPractice(true); leavePractice(); selectMode('expedition'); startGame()");
    seen.push(look());
    const clean = JSON.stringify({ speed: 1, score: 1, carry: 0, picks: 0, second: false, keys: 0, lives: 1, boss: false, hidden: false, inv: 0 });
    return [seen.every((s) => JSON.stringify(s) === clean), seen.map((s) => JSON.stringify(s) === clean).join()];
  });

  // ==== RIPRESA DELLA CORSA ====
  // giocatore meccanico: insegue le monete, non può morire (così la corsa arriva in fondo)
  const auto = `globalThis.__play = (untilState, max) => { for (let i = 0; i < max && state !== untilState; i++) {
      if (state === "playing") { shield = true; const c = items.filter((o) => !o.bad && !(o.delay > 0) && o.y < player.y + 20).sort((a, b) => b.y - a.y)[0]; targetX = c ? c.x + c.size / 2 - player.w / 2 : 215; }
      gameTime += STEP; update(STEP); } };`;
  const sign = "JSON.stringify([state, score, coinsCaught, stage, runTime.toFixed(4), streak, spawnIndex, player.x.toFixed(3), exped.sector, exped.picks, exped.offer, run, items.map((i) => [i.kind, i.x.toFixed(2), i.y.toFixed(2)])])";
  test("Ripresa: chiudere alla scelta o subito dopo e riaprire dà la stessa identica corsa", () => {
    const res = {};
    for (const phase of ["choice", "sector"]) {
      const a = boot();
      a.run(auto + 'selectMode("expedition"); startGame(); startExpedition(4242); __play("expchoice", 240 * 200);');
      if (phase === "sector") a.run("chooseExpCard(2)");
      const b = boot(a.store());
      b.run(auto + "resumeRun()");
      const start = a.run(sign) === b.run(sign);
      for (const g of [a, b]) {
        if (phase === "choice") g.run("chooseExpCard(2)");
        g.run('__play("expchoice", 240 * 40)');
      }
      res[phase] = [start, a.run(sign) === b.run(sign), a.run("state + ' ' + score")];
    }
    return [Object.values(res).every(([s, e]) => s && e), res];
  });
  test("Ripresa: davanti al Re lo scontro parte al VIA, una sola volta nei conteggi; a fine corsa il salvataggio sparisce", () => {
    const a = boot();
    a.run(auto + 'selectMode("expedition"); startGame(); startExpedition(4242); __play("expchoice", 240 * 200); chooseExpCard(0); __play("expchoice", 240 * 200); chooseExpCard(0); for (let i = 0; i < 240 * 200 && !boss.on; i++) __play("", 1);');
    const saved = a.store();
    const phase = JSON.parse(saved.ctcRun).phase;
    const b = boot(saved);
    const ok1 = b.run("resumeRun()");
    b.steps(240 * 4);
    const on = b.run("[boss.on, boss.hp, state, exped.picks.length]");
    b.run("invuln = 0; shield = false; endRun('bat')");
    const gone = !b.store().ctcRun;
    b.steps(240 * 2);
    return [phase === "boss" && ok1 && on[0] && on[1] === 120 && gone && b.run("state") === "gameover" && b.run("stats.exped.runs") === 1 && b.run("stats.games") === 1, { phase, on, gone, runs: b.run("stats.exped") }];
  });
  test("Ripresa: salvataggi rovinati, impossibili o di un altro formato vengono ignorati", () => {
    const a = boot();
    a.run(auto + 'selectMode("expedition"); startGame(); startExpedition(4242); __play("expchoice", 240 * 200); chooseExpCard(0);');
    const good = JSON.parse(a.store().ctcRun);
    const bad = { formato: { v: 2 }, livello: { level: 3 }, monete: { coins: 10 }, carta: { picks: ["b_boh"] }, prototipo: { picks: ["constructor"] }, carte: { picks: [] }, punti: { score: "abc" }, vento: { wind: [] }, settore: { sector: 9 }, tempo: { time: null }, seme: { seed: 0 } };
    const taken = Object.entries(bad).filter(([, p]) => boot({ ctcRun: JSON.stringify({ ...good, ...p }) }).run("!!loadRunSave()")).map(([k]) => k);
    const junk = ["{", "null", "[]", "5"].filter((x) => boot({ ctcRun: x }).run("!!loadRunSave() || resumeRun()"));
    const reset = boot({ ctcRun: JSON.stringify(good) });
    const has = reset.run("!!loadRunSave()");
    reset.run("resetData()");
    return [has && !taken.length && !junk.length && !reset.store().ctcRun, { valida: has, accettati: taken, junk, dopoReset: !!reset.store().ctcRun }];
  });

  // ==== LIVELLI ====
  const winRun = (g, level) => g.run(`settings.expLevel = ${level}; selectMode("expedition"); startGame(); startExpedition(3); state = "playing"; exped.sector = 3; exped.phase = "boss"; expWin(); for (let i = 0; i < 700; i++) update(STEP);`);
  test("Esploratore: si può vincere, ma niente skin, titoli, obiettivo, XP del Re o record della Spedizione", () => {
    const g = boot();
    winRun(g, -1);
    const e = JSON.parse(g.run("JSON.stringify({ level: exped.level, exped: stats.exped, x: stats.expx, best: stats.best.expedition, king: skinUnlocked(SKINS.find((s) => s.boss)), ach: !!stats.ach.king_slayer, titles: expTitleIds(), max: expMaxLevel(), xp: stats.xp })"));
    return [e.level === -1 && e.exped.wins === 0 && e.exped.runs === 0 && e.x.xWins === 1 && e.x.xRuns === 1 && e.x.xBest >= 300 && e.best === 0 && !e.king && !e.ach && !e.titles.length && e.max === 0 && e.xp < 100, e];
  });
  test("Ascensione: si sblocca un livello alla volta, un titolo ciascuno, i malus si sommano dentro i limiti", () => {
    const g = boot();
    const locked = g.run("settings.expLevel = 5; expLevelChosen()");
    const steps = [];
    for (let l = 0; l <= 5; l++) {
      winRun(g, l);
      steps.push(g.run("[exped.level, expMaxLevel(), stats.expx.asc, expTitleIds().filter((i) => i.startsWith('asc')).length].join('/')"));
    }
    const mal = [0, 1, 2, 3, 4, 5].map((l) => g.run(`(() => { startExpedition(3, ${l}); return [expBatSpeedMul(), expBadMul(), bossMaxHp(), +expPowerChance(0.06).toFixed(3), +bossWarnTime(CONFIG.bossDiveWarn).toFixed(3)].join("/"); })()`));
    g.run('startExpedition(3, 5); exped.picks = ["p_greed", "p_haste"]');
    const lim = g.run("[expBatSpeedMul() <= EXP_LIMITS.batSpeedMul, (() => { coinsCaught = 224; stage = 8; feverTimer = 5; return effBadChance() < 0.9; })()]");
    const neutral = g.run('selectMode("classic"); startGame(); exped.level = 5; [expBatSpeedMul(), expBadMul(), bossMaxHp(), expPowerChance(1), expSoft()].join("/")');
    return [locked === 0 && steps.join(" ") === "0/1/0/0 1/2/1/1 2/3/2/2 3/4/3/3 4/5/4/4 5/5/5/5" && new Set(mal).size === 6 && lim.every(Boolean) && neutral === "1/1/120/1/false", { locked, steps, mal, neutral }];
  });
  test("Schermata della Spedizione: START la apre, frecce cambiano livello, Invio riprende o inizia, Esc torna", () => {
    const g = boot();
    g.run('selectMode("expedition"); goToMenu()');
    g.key("keydown", "Enter");
    const open = g.run("state");
    g.key("keydown", "ArrowLeft");
    const lvl = g.run("expLevelChosen()");
    g.key("keydown", "ArrowRight");
    g.key("keydown", "ArrowRight");
    const top = g.run("expLevelChosen()");
    g.key("keydown", "Escape");
    const back = g.run("state");
    g.run(auto);
    g.key("keydown", "Enter");
    g.key("keydown", "Enter");
    const started = g.run("[state, mode, exped.level].join()");
    g.run('startExpedition(4242); __play("expchoice", 240 * 200); chooseExpCard(1); goToMenu();');
    g.key("keydown", "Enter");
    g.key("keydown", "Enter");
    const resumed = g.run("[state, exped.seed, exped.sector].join()");
    const other = g.run('goToMenu(); selectMode("classic"); playSelected(); [state, mode, !!loadRunSave()].join()');
    return [open === "expsetup" && lvl === -1 && top === 0 && back === "menu" && started === "countdown,expedition,0" && resumed === "countdown,4242,1" && other === "countdown,classic,true", { open, lvl, top, back, started, resumed, other }];
  });
  test("Ritorno alla 2.0.1 e aggiornamento: un profilo 2.0.1 si carica uguale, i campi nuovi partono da zero", () => {
    const g = boot({ ctcStats: JSON.stringify(profile) });
    const s = JSON.parse(g.run("JSON.stringify(stats)"));
    const diff = Object.keys(profile).filter((k) => !["missions", "codex"].includes(k) && JSON.stringify(s[k]) !== JSON.stringify(profile[k])); // missioni e Codex si completano da soli già dalla 2.0.1
    const kept = !diff.length;
    return [kept && s.schema === 4 && JSON.stringify(s.expx) === JSON.stringify({ xRuns: 0, xWins: 0, xBest: 0, asc: 0 }) && g.run("expMaxLevel()") === 1 && !g.store().ctcStatsCorrupt, { diff, expx: s.expx }];
  });
};

if (require.main === module) {
  let bad = 0, n = 0;
  module.exports((name, ok, ev) => {
    n++;
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}  |  ${String(ev).slice(0, 600)}`);
  });
  console.log(bad ? `\n== ${bad} FALLITI su ${n} ==` : `\n== TUTTI I ${n} SUPERATI ==`);
  process.exit(bad ? 1 : 0);
}
