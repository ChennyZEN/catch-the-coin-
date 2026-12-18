/* [v1.9.4] Studio del Dash: stesso bot e stessi semi del bot di bilanciamento, in Classic,
   senza Dash, con recupero 1,5 s (v1.9.2-v1.9.3) e con recupero 5 s (v1.9.4).
   Il bot usa il Dash "di emergenza": scatta quando un pipistrello sta per toccarlo, nella
   direzione in cui si sta già muovendo. Non cambia i file del gioco e non scrive report.
   Uso: node tools/balance/dash-study.js [partite per profilo, predefinito 40] (circa 7 minuti su 4 core). */
const { fork } = require("child_process");
const ROOT = require("path").join(__dirname, "..", "..");
const { playOne } = require(ROOT + "/tools/balance/bot.js");
const panic = (cd) => `
  CONFIG.dashCooldown = ${cd};
  { const _u2 = update; update = function (dt) {
      if (state === "playing" && dashReady()) {
        const p = player, pcx = p.x + p.w / 2, fall = currentFall() * slowCur;
        for (const it of items) {
          if (!it.bad || it.delay > 0) continue;
          const dy = p.y - (it.y + it.size);
          if (dy > -it.size && dy < fall * it.speedMul * 0.18 &&
              Math.abs(it.x + it.size / 2 - pcx) < (p.w + it.size) / 2) { requestDash(); break; }
        }
      }
      _u2(dt); }; }`;
const VARIANTS = { off: "settings.dash = false;", cd15: panic(1.5), cd5: panic(5) };
if (process.argv[2] === "--w") {
  process.on("message", (jobs) => {
    const out = jobs.map((j) => {
      const r = playOne({ skill: j.skill, seed: j.seed, variant: VARIANTS[j.v], mode: j.mode || "classic" });
      return { ...j, s: r.seconds, score: r.score, stage: r.stage };
    });
    process.send(out);
    process.exit(0);
  });
  return;
}
const N = +process.argv[2] || 40;
const jobs = [];
for (const v of Object.keys(VARIANTS))
  for (const skill of ["principiante", "medio", "esperto"])
    for (let i = 0; i < N; i++) jobs.push({ v, skill, seed: 1000 + i });
const W = Math.max(1, Math.min(8, require("os").cpus().length)), res = [];
let done = 0;
for (let w = 0; w < W; w++) {
  const c = fork(__filename, ["--w"]);
  c.send(jobs.filter((_, i) => i % W === w));
  c.on("message", (m) => { res.push(...m); if (++done === W) report(); });
}
function med(a) { a = a.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; }
function report() {
  for (const skill of ["principiante", "medio", "esperto"]) {
    const row = Object.keys(VARIANTS).map((v) => {
      const r = res.filter((x) => x.v === v && x.skill === skill);
      return `${v}: ${med(r.map((x) => x.s)).toFixed(0)} s / ${med(r.map((x) => x.score))} pt / stage ${med(r.map((x) => x.stage))}`;
    });
    console.log(skill.padEnd(13), row.join("  |  "));
  }
}
