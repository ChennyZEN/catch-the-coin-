/* Catch the Coin - [v2.1.0] studio della Spedizione: stessi semi, prima e dopo una modifica
   1. 30 semi comuni (801-830) per ciascuno dei 4 profili, scelta delle carte "random" riproducibile;
   2. semi 17 e 36 (offrono Piedi leggeri e Patto della fretta alla prima scelta) con tre scelte
      diverse (Piedi leggeri, Fretta, carta neutra) a 30, 60 e 144 Hz.
   Uso:
     node tools/balance/expedition-study.js --json <file> [--level <-1..5>] [--root <cartella>]
     node tools/balance/expedition-study.js --diff <prima.json> <dopo.json>
   --root gioca un'altra copia del gioco (deve avere lo stesso tools/balance/expedition.js).
   Riporta sempre i denominatori. Non scrive nei report storici. */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { fork } = require("child_process");

const args = process.argv.slice(2);
const val = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const SKILLS = ["principiante", "medio", "esperto", "ottimo"];
const median = (v) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const frac = (a, b) => `${a}/${b}` + (b ? ` (${Math.round((100 * a) / b)}%)` : "");
const secs = (v) => (v === null ? "-" : v.toFixed(0) + " s");

function profileTable(rows) {
  const out = [
    "| profilo | partenze | morti sett. 1 | morti sett. 2 | Sentinella: battuta / incontrata (durata) | morti sett. 3 | arrivi al Re | fase 2 | vittorie / partenze | vittorie / arrivi al Re | durata vittorie (mediana) | scontro vinto (mediana) | blocchi |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|"
  ];
  for (const skill of SKILLS) {
    const r = rows.filter((x) => x.skill === skill && x.tag === "seeds");
    if (!r.length) continue;
    const wins = r.filter((x) => x.won);
    const at = (w) => r.filter((x) => x.death && x.death.where === w).length;
    const boss = r.filter((x) => x.reachedBoss).length;
    // [v2.2.0] i file precedenti non hanno questi dati
    const met = r.filter((x) => x.guardAt != null);
    const beat = met.filter((x) => x.guardEnd != null);
    out.push(
      `| ${skill} | ${r.length} | ${at("sector1")} | ${at("sector2")} | ${met.length ? frac(beat.length, met.length) + ", " + secs(median(beat.map((x) => x.guardEnd - x.guardAt))) : "-"} | ${at("sector3")} | ${frac(boss, r.length)} | ` +
        `${frac(r.filter((x) => x.reachedP2).length, r.length)} | ${frac(wins.length, r.length)} | ${frac(wins.length, boss)} | ` +
        `${secs(median(wins.map((x) => x.seconds)))} | ${secs(median(wins.map((x) => x.seconds - x.bossAt)))} | ` +
        `${r.filter((x) => x.capped || x.errors || x.crashed).length} |`
    );
  }
  return out;
}
function hzTable(rows) {
  const out = ["| seme | prima carta | esito (30/60/144 Hz) | punti | durata | carte | traccia | uguali |", "|---|---|---|---|---|---|---|---|"];
  let bad = 0;
  for (const seed of [17, 36])
    for (const policy of ["card:b_swift", "card:p_haste", "neutral"]) {
      const r = rows.filter((x) => x.tag === "hz" && x.seed === seed && x.policy === policy).sort((a, b) => a.fps - b.fps);
      if (!r.length) continue;
      const same = new Set(r.map((x) => [x.score, x.seconds, x.picks.join(), x.trace, x.won].join("/"))).size === 1;
      if (!same) bad++;
      out.push(`| ${seed} | ${r[0].picks[0] || "-"} | ${r.map((x) => (x.won ? "vinta" : x.death ? x.death.where : "?")).join(" / ")} | ${r[0].score} | ${r[0].seconds} s | ${r[0].picks.join(", ")} | ${r[0].trace} | ${same ? "sì" : "NO"} |`);
    }
  return { out, bad };
}
function diffTable(a, b) {
  const key = (x) => x.skill + "#" + x.seed;
  const A = new Map(a.filter((x) => x.tag === "seeds").map((x) => [key(x), x]));
  const out = ["| profilo | coppie | stesse carte | stessa corsa | carte diverse | vittorie prima | vittorie dopo | perse→vinte | vinte→perse |", "|---|---|---|---|---|---|---|---|---|"];
  for (const skill of SKILLS) {
    const pairs = b.filter((x) => x.tag === "seeds" && x.skill === skill && A.has(key(x))).map((x) => [A.get(key(x)), x]);
    if (!pairs.length) continue;
    const sameCards = pairs.filter(([x, y]) => x.picks.join() === y.picks.join());
    out.push(
      `| ${skill} | ${pairs.length} | ${sameCards.length} | ${sameCards.filter(([x, y]) => x.trace === y.trace && x.score === y.score).length} | ${pairs.length - sameCards.length} | ` +
        `${pairs.filter(([x]) => x.won).length} | ${pairs.filter(([, y]) => y.won).length} | ${pairs.filter(([x, y]) => !x.won && y.won).length} | ${pairs.filter(([x, y]) => x.won && !y.won).length} |`
    );
  }
  return out;
}

if (args.includes("--diff")) {
  const i = args.indexOf("--diff");
  const [a, b] = [args[i + 1], args[i + 2]].map((f) => JSON.parse(fs.readFileSync(f, "utf8")).results);
  console.log(["## Prima", ...profileTable(a), "", "## Dopo", ...profileTable(b), "", "## Coppie con lo stesso seme", ...diffTable(a, b), "", "## Semi 17 e 36, prima", ...hzTable(a).out, "", "## Semi 17 e 36, dopo", ...hzTable(b).out].join("\n"));
  process.exit(0);
}

const root = path.resolve(val("--root", path.join(__dirname, "..", "..")));
const level = Number(val("--level", 0));
const [from, to] = val("--seeds", "801-830").split("-").map(Number);
const only = val("--skills", SKILLS.join()).split(",");
const jobs = [];
for (const skill of only) for (let seed = from; seed <= to; seed++) jobs.push({ skill, seed, policy: "random", level, tag: "seeds" });
if (!args.includes("--no-hz"))
  for (const seed of [17, 36]) for (const policy of ["card:b_swift", "card:p_haste", "neutral"]) for (const fps of [30, 60, 144]) jobs.push({ skill: "esperto", seed, policy, fps, level, tag: "hz" });
// le corse lunghe per prime: i processi finiscono insieme
jobs.sort((a, b) => only.indexOf(b.skill) - only.indexOf(a.skill));
const results = [];
let next = 0;
const t0 = Date.now();
for (let w = 0; w < Math.min(4, os.cpus().length); w++) {
  const child = fork(path.join(root, "tools", "balance", "expedition.js"), ["--worker"]);
  const feed = () => (next < jobs.length ? child.send(jobs[next++]) : child.send("stop"));
  child.on("message", (r) => {
    results.push(r);
    feed();
    if (results.length === jobs.length) finish();
  });
  feed();
}
function finish() {
  results.sort((a, b) => a.skill.localeCompare(b.skill) || a.seed - b.seed || String(a.policy).localeCompare(b.policy) || a.fps - b.fps);
  const hz = hzTable(results);
  const stuck = results.filter((r) => r.capped || r.errors || r.crashed);
  const noEscape = results.filter((r) => r.death && !r.death.escapable1 && !r.death.escapable2);
  console.log([`# Studio Spedizione, livello ${level}, semi ${from}-${to} (${results.length} corse, ${Math.round((Date.now() - t0) / 1000)} s)`, "", ...profileTable(results), "", ...(hz.out.length > 2 ? hz.out : []), "",
    `Corse bloccate o con errori: ${stuck.length}${stuck.length ? " " + (stuck[0].crashed || stuck[0].firstError || stuck[0].seed) : ""}. Morti senza via di fuga: ${noEscape.length}. Configurazioni diverse tra 30/60/144 Hz: ${hz.bad}.`].join("\n"));
  const file = val("--json", null);
  if (file) fs.writeFileSync(file, JSON.stringify({ level, results }));
  process.exitCode = stuck.length || noEscape.length || hz.bad ? 1 : 0;
}
