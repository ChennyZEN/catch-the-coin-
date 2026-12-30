/* [v2.2.0] Test di "Nuove minacce" (chiamati da tests/run.js; da solo: node tests/v220.js).
   Skin Void Eclipse, equità della Spedizione, guizzi, Sentinella, carte nuove, corse sospese.
   Ogni test stampa PASS/FAIL + evidenza misurata, come gli altri. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { makeContext } = require("./harness.js");
const { scriptFiles } = require("../tools/game-files.js");
const ROOT = path.join(__dirname, "..");
const SOURCES = scriptFiles(ROOT).map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]);
const NEW_CARDS = ["b_combo", "b_net", "b_eye", "b_spark", "b_window", "r_midas", "r_aegis", "p_pack"];

function boot(store) {
  const ctx = makeContext({ ctcSettings: JSON.stringify({ welcomeDone: true, lang: "it" }), ...(store || {}) });
  for (const [f, src] of SOURCES) vm.runInContext(src, ctx, { filename: f });
  const run = (code) => vm.runInContext(code, ctx);
  return {
    ctx, run,
    json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
    store: () => Object.fromEntries(ctx.localStorage._store)
  };
}
// Spedizione in gioco: settore, carte e livello scelti, campo vuoto e nessun oggetto in arrivo
function exped({ cards = [], sector = 1, level = 0, seed = 5, store } = {}) {
  const g = boot(store);
  g.run(`selectMode("expedition"); startGame(); startExpedition(${seed}, ${level}); state = "playing"; countdown = 0;
    exped.sector = ${sector}; exped.picks = ${JSON.stringify(cards)}; stage = ${sector * 3}; coinsCaught = stage * stageSizeNow();
    items = []; spawnTimer = -1e9;
    globalThis.go = (sec, each) => { for (let i = 0; i < sec * 240 && state !== "expchoice"; i++) { if (each) each(i); gameTime += STEP; update(STEP); } };
    globalThis.put = (kind) => { const it = makeItem(player.x + 10, kind); it.y = player.y + 4; items.push(it); return it; };`);
  return g;
}
// partita seguita passo passo da un "giocatore" con scudo sempre pronto che insegue le monete
const CHASE = `(() => { shield = true; const c = items.filter((o) => !o.bad && !(o.delay > 0) && o.y < player.y + 20).sort((a, b) => b.y - a.y)[0];
  targetX = c ? c.x + c.size / 2 - player.w / 2 : 215; })()`;

module.exports = function v220Tests(check) {
  const test = (name, fn) => {
    try {
      const [ok, ev] = fn();
      check(name, ok, typeof ev === "string" ? ev : JSON.stringify(ev));
    } catch (e) {
      check(name, false, String((e && e.stack) || e).split("\n").slice(0, 2).join(" "));
    }
  };

  // ==== SKIN ====
  test("Void Eclipse: si sblocca a 4000 monete una volta sola, è il prossimo traguardo dopo Rainbow, vale per il Guardaroba", () => {
    const g = boot();
    const r = g.json(`(() => {
      const s = SKINS.find((k) => k.id === "void_eclipse");
      selectMode("classic"); startGame();
      stats.coins = 3999; checkSkinUnlocks(); const before = skinUnlocked(s); const goal = CTC_PROGRESS.goals()[0];
      stats.coins = 4000; checkSkinUnlocks(); checkSkinUnlocks();
      const times = runSkins.filter((k) => k === s.id).length;
      const all = ACH.find((a) => a.id === "all_skins");
      const noKing = !!all.test(); stats.exped.wins = 1; const king = !!all.test(); stats.coins = 3999; const less = !!all.test();
      return { need: s.need, before, goal: goal.name + " " + goal.have + "/" + goal.need, times, noKing, king, less, order: SKINS.map((k) => k.id).join() };
    })()`);
    return [r.need === 4000 && !r.before && r.goal === "Void Eclipse 3999/4000" && r.times === 1 && !r.noKing && r.king && !r.less &&
      r.order === "default,green,pink,neon,rainbow,void_eclipse,king", r];
  });
  test("Void Eclipse: 4 fotogrammi da 0,24 s, ferma in pausa e con movimento ridotto; striscia mancante o sbagliata = personaggio base", () => {
    const g = boot();
    const r = g.json(`(() => {
      const id = "void_eclipse"; stats.coins = 4000; settings.skin = id;
      const missing = skinImg() === IMG.player;
      const make = document.createElement, cuts = [];
      document.createElement = (tag) => { const el = make(tag); if (tag === "canvas") el.getContext = () => ({ drawImage: (_, x) => cuts.push(x) }); return el; };
      const sheet = SKIN_IMG[id];
      sheet.width = 80; sheet.height = 21; sheet.onload(); const wrong = skinImg() === IMG.player && !SKIN_FRAMES[id];
      sheet.width = 84; sheet.onload();
      document.createElement = make;
      const f = SKIN_FRAMES[id];
      const seq = [0, 0.239, 0.24, 0.479, 0.48, 0.72, 0.959, 0.96].map((x) => { runTime = x; return f.indexOf(skinImg()); }).join("");
      const rainbow = [0, 0.99, 1, 6.99, 7].map((x) => { runTime = x; return rainbowIndex(); }).join("");
      selectMode("classic"); startGame(); countdown = 0; state = "playing"; runTime = 0.55; togglePause(); const a = skinImg(); update(STEP);
      return { missing, wrong, cuts: cuts.join(), seq, rainbow, paused: state === "paused" && a === skinImg() };
    })()`);
    const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
    const still = /prefers-reduced-motion/.test(css);
    return [r.missing && r.wrong && r.cuts === "0,21,42,63" && r.seq === "00112330" && r.rainbow === "00160" && r.paused && still, { ...r, still }];
  });
  test("Void Eclipse: solo estetica (stessa partita Classic, stesso personaggio, con e senza skin)", () => {
    const play = (skin) => {
      const g = boot();
      return g.run(`stats.coins = 4000; settings.skin = "${skin}"; Math.random = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
        selectMode("classic"); startGame(); countdown = 0; state = "playing";
        for (let i = 0; i < 240 * 60; i++) { ${CHASE}; update(STEP); }
        [score, run.coins, stage, spawnIndex, player.w, player.h, player.x.toFixed(4)].join("/")`);
    };
    const [a, b] = [play("default"), play("void_eclipse")];
    return [a === b && Number(a.split("/")[1]) > 20, `${a}  ${b}`];
  });

  // ==== EQUITÀ ====
  test("Pipistrelli veloci: 1,2 s tra avviso e arrivo anche con Ascensione e patto dell'avidità", () => {
    const rows = [[0, []], [0, ["p_greed"]], [1, []], [5, ["p_greed"]]].map(([level, cards]) =>
      exped({ level, cards, sector: 2 }).json(`(() => { coinsCaught = 200; const it = makeItem(100, "fast"); return [it.speedMul, it.delay, it.delay + (FIELD_H - 20) / (currentFall() * it.speedMul)]; })()`));
    return [rows.every(([, d, tot]) => d >= 0.6 - 1e-9 && tot >= 1.2 - 1e-9) && Math.abs(rows[0][1] - 0.6) < 1e-9, rows.map((r) => r.map((n) => +n.toFixed(4)))];
  });
  test("Ascensione IV e V: i power-up sono la metà anche con due carte Fortuna", () => {
    const g = exped();
    const r = g.json(`[3, 4, 5].map((l) => { startExpedition(3, l); return [0, 1, 2].map((n) => { exped.picks = Array(n).fill("b_luck"); return expPowerChance(0.06); }); })`);
    return [r[0].every((v, i) => Math.abs(r[1][i] - v / 2) < 1e-12 && Math.abs(r[2][i] - v / 2) < 1e-12) && Math.abs(r[0][2] - 0.12) < 1e-12, r];
  });
  test("Offerte: su 1000 semi e due scelte sempre 3 carte diverse con un patto; da Esploratore mai Scudo di scorta", () => {
    const g = exped();
    const r = g.json(`(() => {
      const out = { bad: 0, shieldX: 0, shieldN: 0, rareAfterGuard: 0, news: {} };
      for (let seed = 1; seed <= 1000; seed++) for (const level of [-1, 0]) {
        startExpedition(seed, level);
        for (let s = 0; s < 2; s++) {
          exped.sector = s; exped.choices = s;
          const ids = buildExpOffer();
          if (new Set(ids).size !== 3 || ids.filter((i) => EXP_CARD_BY_ID[i].type === "pact").length !== 1) out.bad++;
          if (ids.includes("b_shield")) level < 0 ? out.shieldX++ : out.shieldN++;
          if (s === 1 && EXP_CARD_BY_ID[ids[0]].type === "rare") out.rareAfterGuard++;
          for (const i of ids) if (EXP_CARD_BY_ID[i].since) out.news[i] = (out.news[i] || 0) + 1;
          exped.picks.push(ids[seed % 3]);
        }
      }
      return out;
    })()`);
    return [!r.bad && !r.shieldX && r.shieldN > 0 && r.rareAfterGuard === 2000 && NEW_CARDS.every((c) => r.news[c] > 50), r];
  });
  test("Ripresa: una scelta lasciata aperta con la v2.1.0 ritrova le stesse carte; dalla scelta dopo valgono le nuove", () => {
    // carte offerte dalla v2.1.0 (f65c116) agli stessi semi, prima scelta
    const OLD = JSON.parse(fs.readFileSync(path.join(__dirname, "v210-offers.json"), "utf8"));
    const bad = [];
    for (const [key, want] of Object.entries(OLD)) {
      const [level, seed] = key.split(":").map(Number);
      const a = exped({ level, seed, sector: 0 });
      a.run("spawnTimer = 0; stage = 3; coinsCaught = 3 * stageSizeNow(); openExpChoice()");
      const st = a.store();
      const save = JSON.parse(st.ctcRun);
      delete save.offerV;
      delete save.aegis; // campi che la v2.1.0 non scriveva
      const b = boot({ ...st, ctcRun: JSON.stringify(save), ctcStats: JSON.stringify({ schema: 4, exped: { wins: 1 }, expx: { asc: 5 } }) });
      const got = b.run("resumeRun() ? exped.offer.join() : 'non ripresa'");
      const c = boot(st);
      const now = c.run("resumeRun() ? exped.offer.join() : 'non ripresa'");
      b.run("chooseExpCard(0)");
      if (got !== want || now !== a.run("exped.offer.join()") || b.run("exped.offerV") !== 2) bad.push([key, got, want, now]);
    }
    return [!bad.length && Object.keys(OLD).length >= 20, { casi: Object.keys(OLD).length, bad }];
  });

  // ==== GUIZZO ====
  test("Guizzo: solo in Spedizione dal settore 2, mai col Re né con la Sentinella tra gli arrivi normali; altrove zero", () => {
    const g = exped();
    const count = (setup) => g.run(`${setup}; (() => { let n = 0; for (let i = 0; i < 3000; i++) { useRng(i + 1); if (pickBatKind() === "hop") n++; } return n; })()`);
    const r = {
      settore1: count("exped.sector = 0"), settore2: count("exped.sector = 1"), settore3: count("exped.sector = 2"),
      branco: count('exped.picks = ["p_pack"]'), esploratore: count("startExpedition(5, -1); exped.sector = 1"),
      boss: count("startExpedition(5, 0); exped.sector = 2; boss.on = true"),
      classic: count('boss.on = false; exped.sector = 2; mode = "classic"'), daily: count('mode = "daily"'), time: count('mode = "time"'), practice: count('mode = "practice"')
    };
    const near = (v, p) => Math.abs(v / 3000 - p) < 0.03;
    return [r.settore1 === 0 && near(r.settore2, 0.18) && near(r.settore3, 0.18) && near(r.branco, 0.36) && near(r.esploratore, 0.1) &&
      !r.boss && !r.classic && !r.daily && !r.time && !r.practice, r];
  });
  test("Guizzo: resta in campo, salta esattamente nella corsia segnata e finisce il salto ben sopra il personaggio, a ogni velocità", () => {
    const g = exped({ sector: 2 });
    const r = g.json(`(() => {
      let out = 0, wrong = 0, late = 1e9, sideJump = 0;
      for (let i = 0; i < 400; i++) {
        useRng(i + 1); coinsCaught = 75 + (i % 150);
        const it = makeItem(rnd() * (FIELD_W - 30), "hop");
        if (it.hopTo < 0 || it.hopTo > FIELD_W - 30 || Math.abs(Math.abs(it.hopTo - it.baseX) - CONFIG.hopDist) > 1e-9) out++;
        items = [it]; invuln = 1e9; let landed = null, prev = it.x;
        while (items.includes(it)) { update(STEP); sideJump = Math.max(sideJump, Math.abs(it.x - prev)); prev = it.x; if (landed === null && it.x === it.hopTo) landed = (player.y - it.y - it.size) / (currentFall() * it.speedMul); }
        if (landed === null) wrong++; else late = Math.min(late, landed);
      }
      return { out, wrong, late, sideJump };
    })()`);
    return [!r.out && !r.wrong && r.late > 0.35, { ...r, nota: "late = secondi che restano dopo il salto, nel caso peggiore" }];
  });
  test("Guizzo: la corsia sicura conta partenza e arrivo; con gli altri pipistrelli resta sempre una via libera", () => {
    const g = exped({ sector: 2 });
    const r = g.json(`(() => {
      const it = makeItem(200, "hop"); it.hopTo = 296;
      const [l, r] = batBlock(it); const bat = makeItem(200, "bat"); const [bl, br] = batBlock(bat);
      return { hop: [l, r], bat: [bl, br] };
    })()`);
    return [r.hop[0] === r.bat[0] && Math.abs(r.hop[1] - r.bat[1] - 96) < 1e-9, r];
  });

  // ==== SENTINELLA ====
  test("Sentinella: arriva alla fine del settore 2, prima della scelta; si batte con le monete; poi +50 punti e un dono raro", () => {
    const res = {};
    for (const level of [-1, 0, 5]) {
      const g = exped({ level, sector: 1, seed: 11 });
      g.run("stats.exped.wins = 1; stats.expx.asc = 5"); // livelli tutti sbloccati
      res[level] = g.json(`(() => {
        exped.picks = ["b_gold"]; exped.choices = 1; stage = 5; coinsCaught = 6 * stageSizeNow() - 1; put("coin"); update(STEP);
        const on = boss.on && boss.kind === "guard", hp = boss.max, choice = state;
        const frozen = coinsCaught; const steps = new Set(), atk = new Set(); let hops = 0, unsafe = 0, sec = 0; const seen = new WeakSet();
        let last = 0, bonus = 0;
        go(120, () => { ${CHASE}; if (!boss.on && last) { bonus = score - last; last = 0; } if (boss.on) last = score; spawnTimer = 0; steps.add(boss.step); if (boss.attack) atk.add(boss.attack); if (boss.on) sec += STEP;
          for (const it of items) if (!seen.has(it)) { seen.add(it); if (it.kind === "hop") hops++; } });
        return { on, hp, choice, state, frozen: coinsCaught === frozen, steps: [...steps].join(), atk: [...atk].sort().join(), hops, sec: +sec.toFixed(1),
          bonus, boss: boss.on, sector: exped.sector, rare: exped.offer.length === 3 && EXP_CARD_BY_ID[exped.offer[0]].type === "rare", saved: loadRunSave() && loadRunSave().phase };
      })()`);
    }
    const ok = Object.entries(res).every(([l, r]) => r.on && r.hp === (l === "-1" ? 16 : 26) && r.choice === "playing" && r.state === "expchoice" && r.frozen &&
      r.hops > 0 && !r.boss && r.bonus >= 50 && r.rare && r.saved === "choice" && r.atk === "swarm,volley" && !/dive|transition/.test(r.steps));
    return [ok, res];
  });
  test("Sentinella: non conta come il Re (né vittorie, né skin, né titoli, né fase 2, né musica del Re) e chi cade lo legge a fine corsa", () => {
    const g = exped({ sector: 1 });
    const r = g.json(`(() => {
      expStartGuard(); boss.hp = 3; boss.step = "gap"; bossDamage("gold", 100, 100); const pending = boss.pending;
      const music = boss.on && !bossIsGuard();
      startExpedition(5, 0); exped.sector = 1; expStartGuard(); boss.hp = 13; endRun("bat"); for (let i = 0; i < 700; i++) update(STEP);
      const lines = []; expSummaryLines(lines);
      return { pending, music, state, lines, exped: stats.exped, king: skinUnlocked(SKINS.find((s) => s.boss)), codexKing: !!stats.codex.boss_king, codexGuard: !!stats.codex.guard };
    })()`);
    return [r.pending === "defeat" && !r.music && r.state === "gameover" && r.exped.bosses === 0 && r.exped.wins === 0 && !r.king && !r.codexKing && r.codexGuard &&
      r.lines.some((l) => /Sentinella.*50%/.test(l)), r];
  });
  test("Sentinella: attacchi annunciati, uno per tipo prima di ogni finestra", () => {
    const g = exped({ sector: 1 });
    const r = g.json(`(() => {
      expStartGuard(); const log = []; let last = "", warned = [], t0 = 0;
      go(60, (i) => { boss.hp = boss.max; invuln = 1; const k = boss.step + (boss.attack ? ":" + boss.attack : ""); if (k !== last) { log.push(k); last = k; } });
      return log;
    })()`);
    const win = r.reduce((a, k) => (k === "window" ? [...a, 0] : a), []).length;
    const attacks = r.filter((k) => k === "warn:swarm" || k === "volley:volley").length;
    const seq = r.filter((k) => k === "warn:swarm" || k === "volley:volley" || k === "window").join(" ");
    return [win >= 2 && /^((warn:swarm volley:volley|volley:volley warn:swarm) window ?)+/.test(seq) && Math.abs(attacks - win * 2) <= 2, { win, attacks, seq }];
  });

  // ==== CARTE NUOVE ====
  test("Carte nuove: fuori dalla Spedizione e senza averle prese non cambiano nulla", () => {
    const g = exped();
    const code = `[expMissStreak(20), expNetPx(), expWarnAdd(), expWindowAdd(), comboStepNow(), coinPoints("coin"), coinPoints("gold"), bossWarnTime(CONFIG.bossWarn), bossWindowTime()].join("/")`;
    const none = g.run(`feverTimer = 5; ${code}`);
    const all = g.run(`exped.picks = ${JSON.stringify(NEW_CARDS)}; ${code}`);
    const classic = g.run(`mode = "classic"; ${code}`);
    return [none === classic && none.startsWith("0/0/0/0/5/1/5/") && all.startsWith("10/8/0.3/0.8/3/5/5/"), { none, all, classic }];
  });
  test("Mano ferma, Rete larga, Occhio di falco, Scintilla, Fiato corto: effetti misurati nel gioco vero", () => {
    const miss = (cards) => exped({ cards }).run('streak = 21; { const it = makeItem(player.x > 200 ? 0 : 440, "coin"); it.y = FIELD_H - 1; items.push(it); go(0.2); } streak');
    const side = (cards) => exped({ cards }).run(`{ let n = 0; for (let d = 0; d < 60; d++) { items = []; hitStop = 0; feverMeter = 0; player.x = targetX = 100; player.vx = 0; const it = makeItem(0, "coin"); it.x = it.baseX = player.x + player.w - 20 + d; it.y = player.y; items.push(it); const c = run.coins; update(STEP); if (run.coins > c) n = d; } n; }`);
    const batSide = (cards) => exped({ cards }).run(`{ let n = 0; for (let d = 0; d < 40; d++) { items = []; hitStop = 0; shield = true; player.x = targetX = 100; player.vx = 0; const it = makeItem(0, "bat"); it.x = it.baseX = player.x + player.w - 20 + d; it.y = player.y; items.push(it); update(STEP); if (!shield) n = d; } n; }`);
    const fast = (cards) => exped({ cards, sector: 2 }).run('makeItem(50, "fast").delay');
    const fever = (cards) => exped({ cards, sector: 0 }).run("feverMeter = 0.1; expStartBonus(); feverMeter");
    const r = {
      combo: [miss([]), miss(["b_combo"])], rete: [side([]), side(["b_net"]), side(["b_net", "b_net"])], reteBat: [batSide([]), batSide(["b_net", "b_net"])],
      avviso: [fast([]), fast(["b_eye"])], fever: [fever([]), fever(["b_spark"])]
    };
    return [r.combo.join() === "0,10" && r.rete[1] - r.rete[0] === 8 && r.rete[2] - r.rete[1] === 8 && r.reteBat[0] === r.reteBat[1] &&
      Math.abs(r.avviso[1] - r.avviso[0] - 0.3) < 1e-9 && r.fever.join() === "0.1,0.5", r];
  });
  test("Tocco d'oro e Patto del branco: 5 punti a moneta solo in Frenesia; combo ogni 3 monete", () => {
    const pts = (cards, fever) => exped({ cards }).run(`feverTimer = ${fever}; streak = 0; { const s = score; put("coin"); update(STEP); score - s; }`);
    const g = exped({ cards: ["p_pack"] });
    const mult = g.run("[2, 3, 5, 6, 9].map((n) => { streak = n; return comboMultiplier(); }).join()");
    const base = exped().run("[2, 3, 5, 6, 9].map((n) => { streak = n; return comboMultiplier(); }).join()");
    const r = { normale: [pts([], 0), pts([], 3)], midas: [pts(["r_midas"], 0), pts(["r_midas"], 3)], mult, base };
    return [r.midas[0] === r.normale[0] && r.midas[1] === r.normale[1] * 5 && mult === "1,2,2,3,4" && base === "1,1,2,2,2", r];
  });
  test("Egida: scudo subito, torna 20 s dopo la rottura, resta nella corsa sospesa; il patto del sangue la spegne", () => {
    const g = exped({ sector: 0 });
    const r = g.json(`(() => {
      exped.phase = "choice"; exped.offer = ["r_aegis"]; state = "expchoice"; shield = false; chooseExpCard(0); const now = shield;
      state = "playing"; countdown = 0; exped.pendingStage = false; items = []; spawnTimer = -1e9;
      put("bat"); update(STEP); const broken = !shield && state === "playing"; const t0 = exped.aegisT;
      go(19.9); const before = shield; go(0.2); const back = shield;
      exped.aegisT = 12; const cap = captureRun("sector").aegis;
      exped.picks.push("p_blood"); shield = false; go(0.1); const blood = [shield, exped.aegisT, expAvailable(EXP_CARD_BY_ID.r_aegis)];
      return { now, broken, t0, before, back, cap, blood };
    })()`);
    return [r.now && r.broken && r.t0 <= 20 && r.t0 > 19.9 && !r.before && r.back && r.cap === 12 && !r.blood[0] && r.blood[1] === 0 && !r.blood[2], r];
  });
  test("Carte: limiti rispettati con tutte le carte insieme (velocità, power-up, avvisi) a ogni livello", () => {
    const g = exped({ sector: 2 });
    const r = g.json(`(() => {
      const all = EXP_CARDS.flatMap((c) => Array(c.max).fill(c.id));
      return [-1, 0, 5].map((l) => { startExpedition(9, l); exped.sector = 2; exped.picks = all; stage = 8; coinsCaught = 200; feverTimer = 5;
        return [expPowerChance(0.06) <= EXP_LIMITS.powerChance, expBatSpeedMul() <= EXP_LIMITS.batSpeedMul, effBadChance() < 0.9, Number.isFinite(currentPlayerSpeed()), makeItem(10, "fast").delay < 2.5]; });
    })()`);
    return [r.flat().every(Boolean), r];
  });
  test("Testi: carte, guizzo e Sentinella tradotti in tutte e cinque le lingue; disegni senza errori", () => {
    const g = exped({ sector: 1 });
    const r = g.json(`(() => {
      const keys = EXP_CARDS.flatMap((c) => ["card_" + c.id, "cardd_" + c.id].concat(c.type === "pact" ? ["cardm_" + c.id] : []))
        .concat(["guard_name", "guard_hud", "guard_down", "batk_hops", "batk_chase", "bhint_guard", "bhint_hops", "bhint_gvolley", "bhint_chase", "exp_lost_guard", "cx_hop", "cxd_hop", "hint_hop", "cx_guard", "cxd_guard"]);
      const miss = LANGS.map((l) => { lang = l; return l + ":" + keys.filter((k) => t(k) === k).join("/"); });
      lang = "it"; let err = "";
      try { const h = makeItem(200, "hop"); h.y = 100; items = [h]; draw(); expStartGuard(); draw(); for (const s of ["gap", "warn", "swarm", "window", "dying"]) { boss.step = s; boss.attack = s === "gap" ? "" : "swarm"; draw(); } } catch (e) { err = String(e); }
      return { miss, err };
    })()`);
    return [r.miss.every((m) => m.endsWith(":")) && !r.err, r];
  });
};

if (require.main === module) {
  let bad = 0, n = 0;
  module.exports((name, ok, ev) => {
    n++;
    if (!ok) bad++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}  |  ${ev}`);
  });
  console.log(`\n${bad ? bad + " FALLITI" : "tutti passati"} su ${n}`);
  process.exitCode = bad ? 1 : 0;
}
