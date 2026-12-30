/* Catch the Coin - [v2.0.0] bot della Spedizione e del Re dei Pipistrelli
   Gioca corse complete della Spedizione con i profili del bot di bilanciamento (bot.js),
   sceglie le carte con una regola riproducibile e controlla:
   - esito (vittoria, settore o fase del boss in cui cade), durate, carte scelte;
   - morti senza via di fuga (oracolo di bot.js, con il corpo del boss in picchiata);
   - stati senza uscita (corsa ferma oltre il tetto di tempo) ed errori;
   - ricompense: una sola vittoria contata per corsa vinta.
   Uso:
     node tools/balance/expedition.js                 report completo (stampa a schermo)
     node tools/balance/expedition.js --quick         poche corse
     node tools/balance/expedition.js --json <file>   salva anche i risultati grezzi
   [v2.1.0] Livelli: Esploratore (-1), Normale (0), Ascensione 1-5. Confronto prima/dopo con gli
   stessi semi: tools/balance/expedition-study.js.
   Non scrive nei report di bilanciamento storici. */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { fork } = require("child_process");
const { loadGame, mulberry32, makeBot, escapable } = require("./bot.js");

const CAP = 1200; // s: una corsa più lunga di così è considerata bloccata

// il bot vede la picchiata come una fila di pipistrelli che arrivano all'altezza del personaggio
// esattamente quando finisce l'avviso (durante la picchiata restano fermi lì)
function diveHazards(h, fall) {
  const b = h.boss;
  if (!b.on || b.attack !== "dive" || (b.step !== "warn" && b.step !== "dive")) return [];
  const C = h.CONFIG;
  const half = (h.BOSS_W * C.bossDiveHitbox) / 2;
  const x0 = (b.step === "warn" ? b.diveX : b.x) - half;
  const p = h.player;
  const out = [];
  for (let x = x0 - 10; x <= x0 + half * 2 - 20; x += 14) {
    out.push({
      kind: "bat", bad: true, power: false, size: 30, x, baseX: x, amp: 0, age: 0, phase: 0, delay: 0,
      y: p.y - 4 - (b.step === "warn" ? fall * Math.max(0, b.t) : 0),
      speedMul: b.step === "warn" ? 1 : 0, pseudo: true
    });
  }
  return out;
}

function playExpedition(opts) {
  const { skill, seed, fps = 60, policy = "random", practiceBoss = 0, cap = CAP, level = 0 } = opts;
  const h = loadGame();
  const x = vmGet(h, `({
    get practiceWon(){return practice.bossWon},
    get boss(){return boss}, get exped(){return exped}, get mode(){return mode},
    get coinsCaught(){return coinsCaught}, get invuln(){return invuln}, get shield(){return shield},
    get stats(){return stats}, chooseExpCard, startExpedition, startBossPractice, BOSS_W,
    expOffer: () => exped.offer.slice(), EXP_CARD_BY_ID })`);
  h.math.random = mulberry32(seed);
  const rng = mulberry32(seed ^ 0x51ed270b);
  const hb = Object.create(h);
  Object.defineProperty(hb, "items", {
    get: () => h.items.concat(diveHazards({ boss: x.boss, BOSS_W: x.BOSS_W, player: h.player, CONFIG: h.CONFIG }, h.currentFall() * h.slowCur))
  });
  hb.boss = x.boss;
  const bot = makeBot(skill, mulberry32(seed ^ 0x9e3779b9));
  const hz = Math.round(1 / h.STEP);
  const buf = [];
  let death = null;
  let before = null;
  const phaseAt = { start: 0, boss: null, p2: null, guard: null, guardEnd: null }; // [v2.2.0] + Sentinella
  // impronta della corsa (per il test della frequenza dei frame)
  const seen = new WeakSet();
  let trace = 2166136261;
  const mix = (str) => { for (let i = 0; i < str.length; i++) trace = Math.imul(trace ^ str.charCodeAt(i), 16777619) >>> 0; };
  h.ctx.__pre = (dt) => {
    if (h.state !== "playing") { before = null; return; }
    bot.step(hb, dt);
    before = h.items.filter((it) => it.bad);
  };
  h.ctx.__post = () => {
    for (const it of h.items) {
      if (seen.has(it)) continue;
      seen.add(it);
      mix(`${it.kind}:${it.x.toFixed(2)}:${Math.round(h.runTime * hz)}|`);
    }
    const b = x.boss;
    const guard = b.on && b.kind === "guard"; // [v2.2.0] la Sentinella non conta come il Re
    if (guard && phaseAt.guard === null) phaseAt.guard = h.runTime;
    if (!b.on && phaseAt.guard !== null && phaseAt.guardEnd === null) phaseAt.guardEnd = h.runTime;
    if (b.on && !guard && phaseAt.boss === null) phaseAt.boss = h.runTime;
    if (b.on && b.phase === 2 && phaseAt.p2 === null) phaseAt.p2 = h.runTime;
    if (!before) return;
    const bh = 30 * h.batBox(), bo = (30 - bh) / 2;
    const bats = h.items.filter((it) => it.bad && it.delay <= 0).map((it) => [it.x + bo, it.x + bo + bh, it.y + bo, it.y + bo + bh]);
    if (b.on && b.step === "dive") {
      const w = x.BOSS_W * h.CONFIG.bossDiveHitbox, hh = (x.BOSS_W * 58 / 62) * h.CONFIG.bossDiveHitbox;
      bats.push([b.x - w / 2, b.x + w / 2, b.y + b.diveY - hh / 2, b.y + b.diveY + hh / 2]);
    }
    buf.push({ px: h.player.x, v: h.currentPlayerSpeed(), wind: h.windCur, bats });
    if (buf.length > hz * 3) buf.shift();
    if (h.state === "dying" && h.ctx.__endReason === "bat" && !death) {
      death = {
        where: guard ? "guard" : b.on ? "boss" + b.phase : "sector" + (x.exped.sector + 1),
        attack: b.on ? b.attack || b.step : null,
        stage: h.stage + 1,
        t: +h.runTime.toFixed(2),
        escapable1: escapable(buf, hz, 1.0, h),
        escapable2: escapable(buf, hz, 2.0, h)
      };
    }
  };
  h.ctx.__endReason = null;
  if (practiceBoss) {
    x.startBossPractice(practiceBoss);
  } else {
    h.selectMode("expedition");
    h.startGame();
    x.startExpedition(seed >>> 0 || 1, level); // seme della corsa = seme della prova (riproducibile)
  }
  const frameMs = 1000 / fps;
  let tm = 0, frames = 0, errors = 0, firstError = null;
  const picks = [];
  const offers = []; // [v2.1.0] carte proposte a ogni scelta
  // [v2.1.0] le vittorie da Esploratore si contano a parte (stats.expx)
  const winCount = () => x.stats.exped.wins + ((x.stats.expx && x.stats.expx.xWins) || 0);
  const winsBefore = winCount();
  const SPEED_CARDS = ["b_swift", "p_haste"];
  const neutral = (offer) => Math.max(0, offer.findIndex((id) => !SPEED_CARDS.includes(id)));
  while (h.state !== "gameover" && !(practiceBoss && h.state === "practice") && h.runTime < cap) {
    if (h.state === "expchoice") {
      const offer = x.expOffer();
      let i = 0;
      if (policy === "random") i = Math.floor(rng() * offer.length);
      else if (policy === "pacts") i = Math.max(0, offer.findIndex((id) => x.EXP_CARD_BY_ID[id].type === "pact"));
      else if (policy === "first") i = 0;
      else if (policy === "neutral") i = neutral(offer); // prima carta che non tocca la velocità
      else if (policy.startsWith("card:")) {
        // una carta precisa se c'è, altrimenti quella neutra
        i = offer.indexOf(policy.slice(5));
        if (i < 0) i = neutral(offer);
      }
      offers.push(offer);
      picks.push(offer[i]);
      x.chooseExpCard(i);
    }
    tm += frameMs;
    try {
      h.loop(tm);
    } catch (e) {
      errors++;
      if (!firstError) firstError = String(e && e.stack || e).split("\n").slice(0, 3).join(" | ");
      if (errors > 3) break;
    }
    if (++frames % 600 === 0) h.ctx.__rafQueue.length = 0;
  }
  const b = x.boss;
  return {
    seed, skill, fps, policy, level, practiceBoss, tag: opts.tag || null,
    seconds: +h.runTime.toFixed(2),
    capped: h.runTime >= cap,
    won: practiceBoss ? !!x.practiceWon : x.exped.won,
    winsAdded: winCount() - winsBefore,
    sector: x.exped.sector + 1,
    reachedBoss: phaseAt.boss !== null,
    reachedP2: phaseAt.p2 !== null,
    bossAt: phaseAt.boss, p2At: phaseAt.p2, guardAt: phaseAt.guard, guardEnd: phaseAt.guardEnd,
    bossHp: b.max ? Math.ceil((b.hp / b.max) * 100) : null,
    score: h.score, picks, offers,
    trace: trace.toString(16),
    death, errors, firstError
  };
}
function vmGet(h, code) { return require("vm").runInContext(code, h.ctx); }

/* ---------- lavoratori paralleli ---------- */
if (process.argv[2] === "--worker") {
  process.on("message", (job) => {
    if (job === "stop") return process.exit(0);
    let res;
    try { res = playExpedition(job); } catch (e) { res = { ...job, crashed: String(e && e.stack || e) }; }
    process.send(res);
  });
  return;
}
module.exports = { playExpedition };
if (require.main !== module) return;

const args = process.argv.slice(2);
const quick = args.includes("--quick");
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const N = quick ? { principiante: 6, medio: 6, esperto: 6, ottimo: 4 } : { principiante: 60, medio: 60, esperto: 40, ottimo: 20 };
const jobs = [];
let s = 1;
for (const [skill, n] of Object.entries(N)) for (let i = 0; i < n; i++) jobs.push({ skill, seed: 7000 + s++, policy: i % 3 === 0 ? "pacts" : "random" });
// stesse corse a 30, 60 e 144 Hz: devono dare la stessa partita
for (let i = 0; i < (quick ? 2 : 6); i++) for (const fps of [30, 60, 144]) jobs.push({ skill: "esperto", seed: 9100 + i, fps, policy: "random", tag: "hz" });
// boss da solo (Allenamento): fase 1 e fase 2
for (let i = 0; i < (quick ? 4 : 30); i++) for (const ph of [1, 2]) jobs.push({ skill: i % 2 ? "medio" : "esperto", seed: 9500 + i, practiceBoss: ph, tag: "boss" });

const workers = Math.max(1, Math.min(os.cpus().length, 4));
const results = [];
let next = 0;
const t0 = Date.now();
console.log(`Spedizione: ${jobs.length} corse con ${workers} processi...`);
for (let w = 0; w < workers; w++) {
  const child = fork(__filename, ["--worker"]);
  const feed = () => {
    if (next >= jobs.length) return child.send("stop");
    child.send(jobs[next++]);
  };
  child.on("message", (r) => {
    results.push(r);
    if (results.length % 20 === 0) console.log(`  ${results.length}/${jobs.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
    feed();
  });
  child.on("exit", () => { if (results.length === jobs.length && !finished) finish(); });
  feed();
}
let finished = false;
function pct(a, b) { return b ? ((100 * a) / b).toFixed(1) + "%" : "-"; }
function median(v) { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }
function finish() {
  finished = true;
  const runs = results.filter((r) => !r.tag && !r.crashed);
  const out = [];
  const blocks = [], warns = [];
  out.push(`# Spedizione v${require("../../package.json").version} - bot (${runs.length} corse, ${Math.round((Date.now() - t0) / 1000)} s)`);
  out.push("");
  out.push("| profilo | corse | arrivano al Re | fase 2 | vittorie | durata vittoria (mediana) | settore di caduta più comune |");
  out.push("|---|---|---|---|---|---|---|");
  for (const skill of Object.keys(N)) {
    const r = runs.filter((x) => x.skill === skill);
    const wins = r.filter((x) => x.won);
    const fall = {};
    for (const x of r.filter((x) => !x.won)) { const k = x.death ? x.death.where : x.capped ? "bloccata" : "?"; fall[k] = (fall[k] || 0) + 1; }
    const top = Object.entries(fall).sort((a, b) => b[1] - a[1])[0];
    out.push(`| ${skill} | ${r.length} | ${pct(r.filter((x) => x.reachedBoss).length, r.length)} | ${pct(r.filter((x) => x.reachedP2).length, r.length)} | ${pct(wins.length, r.length)} | ${wins.length ? median(wins.map((x) => x.seconds)).toFixed(0) + " s" : "-"} | ${top ? top[0] + " (" + top[1] + ")" : "-"} |`);
  }
  const bossFights = runs.filter((x) => x.reachedBoss);
  const bossDur = bossFights.filter((x) => x.won).map((x) => x.seconds - x.bossAt);
  out.push("");
  out.push(`Scontro con il Re (corse vinte): durata mediana ${bossDur.length ? median(bossDur).toFixed(0) + " s" : "-"}.`);
  // [v2.2.0] Sentinella: quanti la incontrano, quanti la battono, quanto dura
  const g = runs.filter((x) => x.guardAt !== null);
  const gWin = g.filter((x) => x.guardEnd !== null);
  out.push(`Sentinella: battuta ${pct(gWin.length, g.length)} delle volte (${gWin.length}/${g.length}), durata mediana ${gWin.length ? median(gWin.map((x) => x.guardEnd - x.guardAt)).toFixed(0) + " s" : "-"}.`);
  // controlli
  // [v2.0.1] la durata di una corsa vinta deve restare fra 5 e 7 minuti (obiettivo della 2.0; il bot non conta
  // il tempo delle due scelte di carte, quindi un giocatore vero ci mette un po' di più)
  const winSec = runs.filter((x) => x.won).map((x) => x.seconds);
  if (winSec.length && (median(winSec) < 300 || median(winSec) > 420))
    warns.push(`durata mediana delle corse vinte ${median(winSec).toFixed(0)} s, fuori da 300-420 s (5-7 minuti)`);
  out.push(`Corse vinte (tutti i profili): durata mediana ${winSec.length ? median(winSec).toFixed(0) + " s" : "-"} (obiettivo 300-420 s).`);
  const crashed = results.filter((r) => r.crashed || r.errors);
  if (crashed.length) blocks.push(`${crashed.length} corse con errori: ${crashed[0].crashed || crashed[0].firstError}`);
  const capped = results.filter((r) => r.capped);
  if (capped.length) blocks.push(`${capped.length} corse bloccate oltre ${CAP} s (seme ${capped[0].seed}, ${capped[0].skill})`);
  const noEscape = results.filter((r) => r.death && !r.death.escapable2 && !r.death.escapable1);
  if (noEscape.length) blocks.push(`${noEscape.length} morti senza via di fuga: ${noEscape.slice(0, 5).map((r) => r.seed + "@" + r.death.where + "/" + r.death.attack + " t=" + r.death.t).join(", ")}`);
  const badWins = runs.filter((r) => r.winsAdded !== (r.won ? 1 : 0));
  if (badWins.length) blocks.push(`${badWins.length} corse con un conteggio di vittorie sbagliato`);
  const hz = results.filter((r) => r.tag === "hz");
  const bySeed = {};
  for (const r of hz) (bySeed[r.seed] ||= []).push(r);
  const hzBad = Object.values(bySeed).filter((v) => new Set(v.map((r) => r.trace + "/" + r.score + "/" + r.seconds)).size !== 1);
  out.push(`Frequenza dei frame: ${Object.keys(bySeed).length} corse a 30/60/144 Hz, ${hzBad.length ? hzBad.length + " DIVERSE" : "tutte identiche"}.`);
  if (hzBad.length) blocks.push(`stessa corsa diversa a 30/60/144 Hz (seme ${Object.keys(bySeed).find((k) => hzBad.includes(bySeed[k]))})`);
  const bossRuns = results.filter((r) => r.tag === "boss");
  for (const ph of [1, 2]) {
    const r = bossRuns.filter((x) => x.practiceBoss === ph && !x.crashed);
    const d = {};
    for (const x of r) if (x.death) d[x.death.attack] = (d[x.death.attack] || 0) + 1;
    out.push(`Allenamento del boss, fase ${ph}: ${r.length} scontri, vinti ${pct(r.filter((x) => x.won).length, r.length)}, morti per attacco ${JSON.stringify(d)}.`);
  }
  const picks = {};
  for (const r of runs) for (const p of r.picks) picks[p] = (picks[p] || 0) + 1;
  out.push(`Carte scelte: ${Object.entries(picks).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + v).join(", ")}.`);
  out.push("");
  out.push(blocks.length ? "BLOCCHI:\n- " + blocks.join("\n- ") : "Nessun blocco.");
  if (warns.length) out.push("AVVISI:\n- " + warns.join("\n- "));
  console.log(out.join("\n"));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ results, report: out.join("\n") }, null, 1));
  process.exitCode = blocks.length ? 1 : 0;
}
