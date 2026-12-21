/* [v2.0.0] Test della Spedizione e del Re dei Pipistrelli (chiamati da tests/run.js).
   Ogni test stampa PASS/FAIL + evidenza misurata, come gli altri. */
"use strict";
const vm = require("vm");
const { loadGame } = require("./harness.js");

module.exports = function expeditionTests(check) {
  const run = (h, code) => vm.runInContext(code, h.ctx);
  const loop = (h, frames, fps = 60) => {
    const f = h.rafQueue[h.rafQueue.length - 1];
    let tm = run(h, "globalThis.__tm || 0");
    for (let i = 0; i < frames; i++) {
      tm += 1000 / fps;
      f(tm);
    }
    run(h, `globalThis.__tm = ${tm}`);
  };
  // porta una Spedizione fino al gioco vero (dopo il conto alla rovescia)
  const startExp = (seed) => {
    const h = loadGame();
    h.selectMode("expedition");
    h.startGame();
    run(h, `startExpedition(${seed})`);
    loop(h, 60 * 4);
    return h;
  };

  /* 1. Stessa corsa (seme + scelte) = stesso risultato a 30, 60 e 144 Hz.
     [v2.1.0] seme 12 al posto di 11: con le carte corrette l'11 finisce prima del Re, e il test vuole anche lo scontro */
  {
    const { playExpedition } = require("../tools/balance/expedition.js");
    const runs = [60, 30, 144].map((fps) => playExpedition({ skill: "esperto", seed: 12, fps, policy: "random" }));
    const same = runs.every((r) => r.trace === runs[0].trace && r.score === runs[0].score && r.seconds === runs[0].seconds && r.picks.join() === runs[0].picks.join());
    check("Spedizione: stessa corsa a 30/60/144 Hz (seme, carte, punti, durata)",
      same && runs.every((r) => !r.errors) && runs[0].reachedBoss,
      runs.map((r) => `${r.fps}Hz ${r.won ? "vinta" : "persa"} ${r.seconds}s ${r.score}pt ${r.trace} [${r.picks}]`).join(" | "));
  }

  /* 2. Fuori dalla Spedizione le carte non fanno nulla (le altre modalità restano identiche) */
  {
    const h = loadGame();
    h.selectMode("classic");
    h.startGame();
    const ev = run(h, `
      exped.picks = EXP_CARDS.flatMap((c) => Array(c.max).fill(c.id));
      ({ speed: expSpeedMul(), spawn: expSpawnMul(), gold: expGoldMul(), power: expPowerChance(1),
         noShield: expNoShield(), bat: expBatSpeedMul(), score: expScoreMul(), fever: expFeverChargeMul(),
         dark: expDark(), wind: expWindAlways(), calm: expCalmAdd(), graze: expGrazeAdd(),
         fd: feverDuration() === CONFIG.feverTime, md: magnetDuration() === CONFIG.magnetTime,
         sd: slowDuration() === CONFIG.slowTime, mr: magnetRadiusMul(), second: expSecondWind(0, 0) })`);
    const neutral = ev.speed === 1 && ev.spawn === 1 && ev.gold === 1 && ev.power === 1 && !ev.noShield && ev.bat === 1 &&
      ev.score === 1 && ev.fever === 1 && !ev.dark && !ev.wind && ev.calm === 0 && ev.graze === 0 && ev.fd && ev.md && ev.sd &&
      ev.mr === 1 && !ev.second;
    check("Spedizione: carte senza effetto nelle altre modalità", neutral, JSON.stringify(ev));
  }

  /* 3. Tutte le carte insieme, al massimo: i limiti tengono e la partita gira senza errori */
  {
    const h = startExp(5);
    const ev = run(h, `
      exped.picks = EXP_CARDS.flatMap((c) => Array(c.max).fill(c.id));
      ({ speed: expSpeedMul(), goldCap: expGoldCap(1), power: expPowerChance(CONFIG.powerupChance || 0.05),
         fever: feverDuration(), magnet: magnetRadiusMul(), L: EXP_LIMITS })`);
    let err = null;
    try {
      loop(h, 60 * 40);
    } catch (e) {
      err = String(e);
    }
    const ok = ev.speed <= ev.L.speedMul + 1e-9 && ev.goldCap <= ev.L.goldChance + 1e-9 && ev.power <= ev.L.powerChance + 1e-9 &&
      ev.fever <= ev.L.feverTime + 1e-9 && ev.magnet <= ev.L.magnetMul + 1e-9 && !err;
    check("Spedizione: tutte le carte al massimo restano nei limiti, 40 s senza errori", ok,
      `velocità x${ev.speed.toFixed(2)}, oro ${ev.goldCap}, bonus ${ev.power.toFixed(3)}, frenesia ${ev.fever}s, magnete x${ev.magnet}, errore=${err}`);
  }

  /* 4. Scelta della carta: il gioco è fermo, i tasti non scelgono due volte, l'offerta è sempre di 3 carte diverse */
  {
    const h = startExp(9);
    run(h, "items = []; coinsCaught = CONFIG.expStagesPerSector * CONFIG.expStageSize - 1; exped.phase = 'run';");
    run(h, "expSectorClear(); exped.clearT = 0;");
    loop(h, 60 * 3);
    const st = run(h, "state");
    const before = run(h, "JSON.stringify([runTime, items.length, player.x])");
    loop(h, 120);
    const after = run(h, "JSON.stringify([runTime, items.length, player.x])");
    const offer = run(h, "exped.offer.slice()");
    run(h, "chooseExpCard(0); chooseExpCard(1);");
    const picks = run(h, "exped.picks.slice()");
    check("Spedizione: durante la scelta il gioco è fermo, offerta di 3 carte diverse, una sola carta presa",
      st === "expchoice" && before === after && offer.length === 3 && new Set(offer).size === 3 && picks.length === 1,
      `stato=${st}, fermo=${before === after}, offerta=${offer}, prese=${picks}`);
  }

  /* 5. Morte durante la transizione di fase: game over pulito, nessuna vittoria, nessuna skin */
  {
    const h = startExp(3);
    let err = null;
    try {
      run(h, "exped.sector = 2; exped.phase = 'boss'; startBoss(1); boss.step = 'window'; boss.t = 2;");
      run(h, "boss.hp = Math.floor(boss.max * CONFIG.bossPhase2) + 1; bossDamage('coin', 240, 500)");
      loop(h, 20);
      const step = run(h, "boss.step");
      run(h, "invuln = 0; shield = 0; endRun('bat')");
      loop(h, 60 * 4);
      const ev = run(h, `({ step: ${JSON.stringify(step)}, state, won: exped.won, wins: stats.exped.wins, runs: stats.exped.runs,
        king: runSkins.includes("king"), ach: !!(stats.ach && stats.ach.king_slayer) })`);
      check("Boss: morte durante la transizione di fase = sconfitta pulita",
        ev.step === "transition" && ev.state === "gameover" && !ev.won && ev.wins === 0 && ev.runs === 1 && !ev.king && !ev.ach,
        JSON.stringify(ev));
    } catch (e) {
      err = String(e && e.stack);
      check("Boss: morte durante la transizione di fase = sconfitta pulita", false, err);
    }
  }

  /* 6. Vittoria: una sola ricompensa per esito (skin la prima volta, conteggi giusti) */
  {
    const h = startExp(4);
    run(h, "exped.sector = 2; exped.phase = 'boss'; startBoss(2); boss.step = 'window'; boss.t = 2;");
    run(h, "boss.hp = 1; bossDamage('coin', 240, 500)");
    loop(h, 60 * 8);
    const first = run(h, `({ state, won: exped.won, wins: stats.exped.wins, runs: stats.exped.runs, king: runSkins.filter((s) => s === "king").length,
      unlocked: skinUnlocked(SKINS.find((s) => s.id === "king")), ach: runUnlocked.includes("king_slayer"), titles: expTitleIds() })`);
    // seconda vittoria: nessuna nuova skin, nessun doppione
    h.startGame();
    run(h, "startExpedition(8)");
    loop(h, 60 * 4);
    run(h, "exped.sector = 2; exped.phase = 'boss'; startBoss(2); boss.step = 'window'; boss.t = 2;");
    run(h, "boss.hp = 1; bossDamage('coin', 240, 500)");
    loop(h, 60 * 8);
    const second = run(h, `({ state, wins: stats.exped.wins, runs: stats.exped.runs, king: runSkins.filter((s) => s === "king").length,
      ach: runUnlocked.includes("king_slayer") })`);
    check("Boss: vittoria = 1 vittoria, skin Re e obiettivo solo la prima volta",
      first.state === "gameover" && first.won && first.wins === 1 && first.runs === 1 && first.king === 1 && first.unlocked && first.ach &&
        first.titles.includes("regicide") && second.wins === 2 && second.runs === 2 && second.king === 0 && !second.ach,
      JSON.stringify({ first, second }));
  }

  /* 7. Allenamento del boss: niente salvato (record, Spedizione, monete, skin), niente Dash */
  {
    const h = loadGame();
    const snap = () => run(h, "JSON.stringify({ best: stats.best, exped: stats.exped, coins: stats.coins, games: stats.games, ach: stats.ach, codex: Object.keys(stats.codex).length })");
    run(h, "stats.codex.boss_king = true"); // il Codex si sblocca anche in Allenamento: lo escludiamo dal confronto
    const before = snap();
    run(h, "startBossPractice(1)");
    loop(h, 60 * 4);
    const dash = run(h, "[mode, practice.boss, dashMode()]");
    run(h, "boss.step = 'window'; boss.t = 2; boss.hp = 1; bossDamage('coin', 240, 500)");
    loop(h, 60 * 8);
    const ev = run(h, "({ state, won: practice.bossWon, king: runSkins.includes('king') })");
    const after = snap();
    check("Allenamento del boss: nulla di salvato, Dash spento, si torna all'Allenamento",
      before === after && ev.state === "practice" && ev.won && !ev.king && dash[0] === "practice" && dash[1] === 1 && dash[2] === false,
      `invariato=${before === after}, ${JSON.stringify(ev)}, dash=${JSON.stringify(dash)}`);
  }

  /* 8. Dash mai disponibile in Spedizione, anche se attivo nelle impostazioni */
  {
    const h = startExp(2);
    const ev = run(h, "settings.dash = true; ({ mode, on: dashOn(), mode2: dashMode() })");
    check("Spedizione: il Dash non è disponibile (anche con l'impostazione attiva)", ev.mode === "expedition" && !ev.on && !ev.mode2, JSON.stringify(ev));
  }

  /* 9. Salvataggi: un salvataggio v1.9.4 (senza Spedizione) si carica, dati sporchi vengono ripuliti */
  {
    const old = { schema: 4, best: { classic: 120, timeattack: 40, zen: 0, daily: 0 }, coins: 500, games: 12, codex: {}, ach: {} };
    const h = loadGame({ ctcStats: JSON.stringify(old), ctcSettings: JSON.stringify({ welcomeDone: true }) });
    const a = run(h, "({ best: stats.best.expedition, exped: stats.exped, coins: stats.coins, classic: stats.best.classic })");
    const dirty = run(h, `cleanExped({ runs: -3, sectors: "x", bosses: 2.7, wins: 1e12, bestWin: -9, pactWin: 99 })`);
    const ok = a.best === 0 && a.exped.runs === 0 && a.exped.wins === 0 && a.coins === 500 && a.classic === 120 &&
      Object.values(dirty).every((v) => Number.isFinite(v) && v >= 0 && Number.isInteger(v)) && dirty.runs === 0;
    check("Salvataggi: una partita v1.9.4 si carica con Spedizione a zero, valori sporchi ripuliti", ok, JSON.stringify({ a, dirty }));
  }
};
