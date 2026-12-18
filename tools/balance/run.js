/* Catch the Coin - report di bilanciamento [v1.8.0]
   Avvio:  npm run balance         (completo, circa 5-10 minuti)
           npm run balance:quick   (veloce, circa 1-3 minuti: lo usano check.ps1 e il workflow)
           node tools/balance/run.js --check   (solo controllo del report salvato: check.ps1 e workflow)
   Opzioni: --quick  --out <cartella>  --no-save  --workers <n>
   Scrive balance-reports/vX.Y.Z.md e .json (X.Y.Z = versione in package.json).
   Esito: 0 = nessun BLOCCO (gli AVVISI non bloccano), 1 = almeno un BLOCCO,
          2 (solo --check) = report mancante o fatto su file del gioco diversi da quelli attuali. */
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { fork } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");

/* ---------- modalità lavoratore: gioca le partite che gli vengono date ---------- */
if (process.argv[2] === "--worker") {
  const { playOne } = require("./bot.js");
  process.on("message", (job) => {
    if (job === "stop") return process.exit(0);
    let res;
    try {
      res = playOne(job);
    } catch (e) {
      res = { ...job, crashed: String((e && e.stack) || e) };
    }
    process.send(res);
  });
  return;
}

const args = process.argv.slice(2);
const QUICK = args.includes("--quick");
const NO_SAVE = args.includes("--no-save");
const argVal = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const OUT = path.join(ROOT, argVal("--out", "balance-reports"));
const WORKERS = Math.max(1, Math.min(16, Number(argVal("--workers", 0)) || os.cpus().length || 2));
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const { BOT_VERSION } = require("./bot.js");

/* Impronta dei file che decidono il gioco (fine riga normalizzati: CRLF e LF danno lo stesso valore).
   Il report la salva; --check la confronta per sapere se il report è ancora valido. */
function gameHash() {
  const hash = require("crypto").createHash("sha1");
  // [v1.9.4] i file del gioco vengono da index.html (moduli compresi), più il bot
  for (const f of require("../game-files.js").scriptFiles(ROOT).concat(["tools/balance/bot.js"])) {
    const p = path.join(ROOT, f);
    hash.update(f + "\n" + (fs.existsSync(p) ? fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n") : "-") + "\n");
  }
  return hash.digest("hex").slice(0, 16);
}

if (args.includes("--check")) {
  const file = path.join(OUT, `v${VERSION}.json`);
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  if (!fs.existsSync(file)) {
    console.log(`Manca ${rel}: avvia "npm run balance" (circa 5-10 minuti) e salva il report con il rilascio.`);
    process.exit(2);
  }
  const rep = JSON.parse(fs.readFileSync(file, "utf8"));
  if (rep.gameHash !== gameHash()) {
    console.log(`${rel} è stato fatto su file del gioco diversi da quelli attuali: rifai "npm run balance".`);
    process.exit(2);
  }
  console.log(`${rel}: ${rep.block.length} blocchi, ${rep.warn.length} avvisi.`);
  for (const b of rep.block) console.log("  BLOCCO: " + b);
  for (const w of rep.warn) console.log("  AVVISO: " + w);
  process.exit(rep.block.length ? 1 : 0);
}

/* Semi fissi: ogni versione gioca le stesse partite, così i numeri si confrontano */
const PLAN = QUICK
  ? [
      { skill: "principiante", mode: "classic", n: 100, base: 10000, capSec: 600 },
      { skill: "medio", mode: "classic", n: 50, base: 20000, capSec: 600 },
      { skill: "esperto", mode: "classic", n: 16, base: 30000, capSec: 600 }
    ]
  : [
      { skill: "principiante", mode: "classic", n: 400, base: 10000, capSec: 900 },
      { skill: "medio", mode: "classic", n: 200, base: 20000, capSec: 900 },
      { skill: "esperto", mode: "classic", n: 60, base: 30000, capSec: 900 },
      { skill: "ottimo", mode: "classic", n: 20, base: 60000, capSec: 900 },
      { skill: "medio", mode: "time", n: 100, base: 40000, capSec: 200 },
      { skill: "medio", mode: "zen", n: 100, base: 50000, capSec: 200 }
    ];
// stessa Daily a frame rate diversi: con il passo fisso deve dare la stessa partita
const FPS_JOBS = [30, 60, 144].map((fps) => ({
  skill: "medio", mode: "daily", seed: 777, fps, capSec: 120, tag: "fps"
}));

function jobs() {
  const out = [];
  for (const p of PLAN)
    for (let i = 0; i < p.n; i++)
      out.push({ skill: p.skill, mode: p.mode, seed: p.base + i, capSec: p.capSec, fps: 60 });
  // le partite lunghe per prime: i lavoratori finiscono insieme
  const w = { ottimo: 4, esperto: 3, medio: 2, principiante: 1 };
  out.sort((a, b) => w[b.skill] - w[a.skill]);
  return FPS_JOBS.concat(out);
}

function runAll(list) {
  return new Promise((resolve) => {
    const results = [];
    let next = 0;
    let done = 0;
    const started = Date.now();
    const n = Math.min(WORKERS, list.length);
    for (let k = 0; k < n; k++) {
      const w = fork(__filename, ["--worker"], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
      const give = () => {
        if (next < list.length) w.send(list[next++]);
        else w.send("stop");
      };
      w.on("message", (r) => {
        results.push(r);
        done++;
        if (done % 50 === 0 || done === list.length)
          process.stdout.write(`  ${done}/${list.length} partite (${Math.round((Date.now() - started) / 1000)} s)\n`);
        if (done === list.length) resolve(results);
        give();
      });
      give();
    }
  });
}

/* ---------- metriche ---------- */
const q = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN;
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0);

function classicMetrics(g) {
  const deaths = g.filter((x) => x.death);
  const enc = {}, wd = {};
  for (const x of g) {
    for (const w of x.waves) enc[w] = (enc[w] || 0) + 1;
    if (x.death && x.death.wave) wd[x.death.wave] = (wd[x.death.wave] || 0) + 1;
  }
  const causes = {};
  for (const d of deaths) {
    const k = d.death.wave ? "wave_" + d.death.wave : "bat_" + d.death.kind;
    causes[k] = (causes[k] || 0) + 1;
  }
  const expMin = (k) => g.reduce((s, x) => s + x.exp[k], 0) / 60;
  const dIn = (fn) => deaths.filter((x) => fn(x.death)).length;
  const secs = g.map((x) => x.seconds);
  return {
    games: g.length,
    capped: g.filter((x) => x.capped).length,
    secMedian: q(secs, 0.5),
    secP25: q(secs, 0.25),
    secP75: q(secs, 0.75),
    under30: pct(secs.filter((s) => s < 30).length, g.length),
    stageMedian: q(g.map((x) => x.stage), 0.5),
    reach: Object.fromEntries([2, 3, 5, 10, 15].map((s) => [s, pct(g.filter((x) => x.stage >= s).length, g.length)])),
    scoreMedian: q(g.map((x) => x.score), 0.5),
    feversPerGame: +mean(g.map((x) => x.fevers)).toFixed(2),
    shieldsPerGame: +mean(g.map((x) => x.shieldSaves)).toFixed(2),
    causes: Object.fromEntries(Object.entries(causes).map(([k, v]) => [k, pct(v, deaths.length)])),
    waveDeath: Object.fromEntries(Object.keys(enc).sort().map((w) => [w, { deaths: wd[w] || 0, seen: enc[w], rate: pct(wd[w] || 0, enc[w]) }])),
    hazard: {
      normal: +(dIn((d) => !d.wave && !d.gust && !d.night && !d.fever) / Math.max(1e-9, expMin("normal"))).toFixed(3),
      wave: +(dIn((d) => d.wave) / Math.max(1e-9, expMin("wave"))).toFixed(3),
      gust: +(dIn((d) => d.gust) / Math.max(1e-9, expMin("gust"))).toFixed(3),
      night: +(dIn((d) => d.night) / Math.max(1e-9, expMin("night"))).toFixed(3),
      fever: +(dIn((d) => d.fever) / Math.max(1e-9, expMin("fever"))).toFixed(3)
    },
    deaths: deaths.length,
    unescapable: deaths.filter((x) => !x.death.escapable1).length
  };
}

/* ---------- regole: BLOCCO, AVVISO, suggerimenti ---------- */
const WAVE_NAMES = { wall: "Muro", stairs: "Scale", arrow: "Freccia", snake: "Serpente", pincer: "Tenaglia", checker: "Scacchiera" };
function rules(M, prev, fpsInfo, crashes) {
  const block = [], warn = [], tips = [];
  for (const sk in M.classic) {
    if (M.classic[sk].unescapable > 0)
      block.push(`${sk}: ${M.classic[sk].unescapable} morti senza via di fuga (trappola impossibile).`);
  }
  if (!fpsInfo.same) block.push(`La stessa Daily dà partite diverse a 30/60/144 Hz: ${fpsInfo.text}.`);
  if (crashes.length) block.push(`${crashes.length} partite simulate si sono interrotte per un errore: ${crashes[0]}`);

  const P = M.classic.principiante, E = M.classic.esperto, Me = M.classic.medio;
  if (P && (P.secMedian < 55 || P.secMedian > 100)) {
    warn.push(`Principiante: durata mediana ${P.secMedian} s (obiettivo 55-100 s).`);
    tips.push(P.secMedian < 55
      ? "Partite brevi per i principianti: valuta `itemSpeed` più basso o un'ondata iniziale più lenta (`waveRowTime[0]`)."
      : "Partite lunghe per i principianti: valuta `badStart` o `badRamp` più alti.");
  }
  if (P) for (const [w, v] of Object.entries(P.waveDeath)) {
    if (v.seen >= 20 && v.rate > 30) {
      warn.push(`Ondata ${WAVE_NAMES[w] || w}: mortalità Principiante ${v.rate}% (oltre il 30%).`);
      tips.push(`${WAVE_NAMES[w] || w}: falla comparire più tardi (\`PATTERNS.${w}.from\`) o rallenta le righe del suo livello (\`waveRowTime\`).`);
    }
  }
  if (E) {
    const fast = E.causes.bat_fast || 0;
    if (fast > 55) {
      warn.push(`Esperto: ${fast}% delle morti per pipistrelli veloci (oltre il 55%): fase avanzata solo di riflessi.`);
      tips.push("Allunga `fastWarnTotal` o riduci `fallGainLate`, compensando con più densità (`badLate`, `spawnMin`).");
    }
    if (E.stageMedian < 10) {
      warn.push(`Esperto: stage mediano ${E.stageMedian} (sotto 10): sfida troppo alta.`);
      tips.push("Riduci la crescita tardiva (`fallGainLate`) o la densità (`badLate`).");
    }
    // nel report veloce il limite di tempo è più basso (600 s): conta solo lo stage
    if (E.stageMedian > 40 || (!QUICK && E.capped / E.games > 0.5)) {
      warn.push(`Esperto: stage mediano ${E.stageMedian}, ${Math.round((100 * E.capped) / E.games)}% di partite al limite di tempo: sfida troppo bassa.`);
      tips.push("Aumenta la densità tardiva (`badLate`, `spawnMin`) o la crescita della caduta.");
    }
  }
  if (prev && prev.metrics && prev.metrics.classic) {
    for (const sk of ["principiante", "medio", "esperto"]) {
      const a = prev.metrics.classic[sk], b = M.classic[sk];
      if (!a || !b || prev.quick !== QUICK) continue;
      const ch = (b.secMedian - a.secMedian) / a.secMedian;
      if (Math.abs(ch) > 0.25)
        warn.push(`${sk}: durata mediana ${a.secMedian} s → ${b.secMedian} s (${ch > 0 ? "+" : ""}${Math.round(ch * 100)}% rispetto alla v${prev.version}).`);
    }
  }
  if (Me && Me.reach[2] < 80) warn.push(`Medio: solo il ${Me.reach[2]}% arriva alla prima ondata.`);
  return { block, warn, tips };
}

function previousReport() {
  if (!fs.existsSync(OUT)) return null;
  // stesso tipo di report (veloce o completo), versione precedente a quella attuale
  const re = QUICK ? /^v(\d+)\.(\d+)\.(\d+)-quick\.json$/ : /^v(\d+)\.(\d+)\.(\d+)\.json$/;
  const key = (f) => f.match(re).slice(1, 4).map(Number);
  const cur = VERSION.split(".").map(Number);
  const older = (k) => k[0] - cur[0] || k[1] - cur[1] || k[2] - cur[2];
  const files = fs.readdirSync(OUT).filter((f) => re.test(f) && older(key(f)) < 0);
  files.sort((a, b) => {
    const x = key(a), y = key(b);
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
  if (!files.length) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(OUT, files[files.length - 1]), "utf8"));
  } catch (e) {
    return null;
  }
}

function md(rep, prev) {
  const L = [];
  const M = rep.metrics.classic;
  const esito = rep.block.length ? "BLOCCO" : rep.warn.length ? "AVVISI" : "OK";
  L.push(`# Report di bilanciamento v${rep.version}${rep.quick ? " (veloce)" : ""}`, "");
  L.push(`${rep.date} · robot v${rep.botVersion} · ${rep.games} partite simulate in ${rep.seconds} s · **Esito: ${esito}**`, "");
  L.push("Generato da `npm run balance" + (rep.quick ? ":quick" : "") + "`. I profili del robot sono ipotesi sui riflessi umani: contano soprattutto i confronti tra versioni e tra situazioni.", "");
  if (rep.block.length) L.push("## BLOCCHI", "", ...rep.block.map((x) => "- " + x), "");
  L.push("## Avvisi", "", ...(rep.warn.length ? rep.warn.map((x) => "- " + x) : ["- Nessuno."]), "");
  L.push("## Suggerimenti per le prossime versioni", "", ...(rep.tips.length ? rep.tips.map((x) => "- " + x) : ["- Nessuno."]), "");
  const skills = Object.keys(M);
  const P = prev && prev.metrics && prev.metrics.classic;
  const cell = (sk, f, unit = "") => {
    const v = f(M[sk]);
    const pv = P && P[sk] && prev.quick === rep.quick ? f(P[sk]) : null;
    return pv === null || pv === undefined ? `${v}${unit}` : `${v}${unit} (${pv}${unit})`;
  };
  L.push("## Classic", "", P ? `Tra parentesi: v${prev.version}.` : "", "");
  L.push("| | " + skills.join(" | ") + " |", "|---|" + skills.map(() => "---").join("|") + "|");
  const row = (name, f, unit) => L.push(`| ${name} | ` + skills.map((sk) => cell(sk, f, unit)).join(" | ") + " |");
  row("Partite", (m) => m.games);
  row("Durata mediana", (m) => m.secMedian, " s");
  row("Metà centrale", (m) => `${m.secP25}-${m.secP75}`, " s");
  row("Sotto i 30 s", (m) => m.under30, "%");
  row("Stage mediano", (m) => m.stageMedian);
  row("Arriva allo stage 2 / 3 / 5 / 10", (m) => `${m.reach[2]} / ${m.reach[3]} / ${m.reach[5]} / ${m.reach[10]}`, "%");
  row("Punti (mediana)", (m) => m.scoreMedian);
  row("Frenesie per partita", (m) => m.feversPerGame);
  row("Al limite di tempo", (m) => m.capped);
  row("Morti per pipistrello veloce", (m) => m.causes.bat_fast || 0, "%");
  row("Morti senza via di fuga", (m) => m.unescapable);
  L.push("", "### Mortalità delle ondate (morti / ondate incontrate)", "");
  L.push("| Ondata | " + skills.join(" | ") + " |", "|---|" + skills.map(() => "---").join("|") + "|");
  for (const w of Object.keys(WAVE_NAMES))
    L.push(`| ${WAVE_NAMES[w]} | ` + skills.map((sk) => {
      const v = M[sk].waveDeath[w];
      return v ? `${v.rate}% (${v.deaths}/${v.seen})` : "-";
    }).join(" | ") + " |");
  L.push("", "### Morti al minuto per situazione", "");
  L.push("| Situazione | " + skills.join(" | ") + " |", "|---|" + skills.map(() => "---").join("|") + "|");
  for (const [k, name] of [["normal", "Normale"], ["wave", "Ondata"], ["gust", "Vento"], ["night", "Notte"], ["fever", "Frenesia"]])
    L.push(`| ${name} | ` + skills.map((sk) => M[sk].hazard[k]).join(" | ") + " |");
  if (rep.metrics.other.length) {
    L.push("", "## Time Attack e Zen (Medio)", "", "| Modalità | Partite | Punti mediana | Monete mediana |", "|---|---|---|---|");
    for (const o of rep.metrics.other) L.push(`| ${o.mode} | ${o.games} | ${o.scoreMedian} | ${o.coinsMedian} |`);
  }
  L.push("", "## Stessa Daily a 30, 60 e 144 Hz", "", rep.fps.same ? "Identica: " + rep.fps.text : "**Diversa**: " + rep.fps.text, "");
  return L.join("\n") + "\n";
}

(async () => {
  const started = Date.now();
  const list = jobs();
  console.log(`Bilanciamento v${VERSION}${QUICK ? " (veloce)" : ""}: ${list.length} partite con ${WORKERS} processi...`);
  const res = await runAll(list);
  const crashes = res.filter((r) => r.crashed || r.errors).map((r) => r.crashed || `errori nella partita ${r.seed}`);
  const ok = res.filter((r) => !r.crashed);
  const fpsRuns = ok.filter((r) => r.mode === "daily" && r.seed === 777).sort((a, b) => a.fps - b.fps);
  const sig = (r) => `${r.score}/${r.coins}/${r.stage}/${r.spawned}/${r.trace}`;
  const fps = {
    same: fpsRuns.length === 3 && new Set(fpsRuns.map(sig)).size === 1,
    text: fpsRuns.map((r) => `${r.fps} Hz = ${r.score} punti, ${r.coins} monete, ${r.spawned} oggetti (impronta ${r.trace})`).join("; ")
  };
  const metrics = { classic: {}, other: [] };
  for (const sk of ["principiante", "medio", "esperto", "ottimo"]) {
    const g = ok.filter((r) => r.mode === "classic" && r.skill === sk);
    if (g.length) metrics.classic[sk] = classicMetrics(g);
  }
  for (const m of ["time", "zen"]) {
    const g = ok.filter((r) => r.mode === m);
    if (g.length) metrics.other.push({ mode: m, games: g.length, scoreMedian: q(g.map((x) => x.score), 0.5), coinsMedian: q(g.map((x) => x.coins), 0.5) });
  }
  const prev = previousReport();
  const r = rules(metrics, prev, fps, crashes);
  const rep = {
    version: VERSION, quick: QUICK, botVersion: BOT_VERSION, gameHash: gameHash(), date: new Date().toISOString().slice(0, 10),
    games: res.length, seconds: Math.round((Date.now() - started) / 1000), fps, metrics, ...r
  };
  const text = md(rep, prev);
  if (!NO_SAVE) {
    fs.mkdirSync(OUT, { recursive: true });
    const name = `v${VERSION}${QUICK ? "-quick" : ""}`;
    fs.writeFileSync(path.join(OUT, name + ".md"), text);
    fs.writeFileSync(path.join(OUT, name + ".json"), JSON.stringify(rep, null, 1) + "\n");
    console.log(`Report: ${path.relative(ROOT, path.join(OUT, name + ".md"))}`);
  }
  console.log(`Esito: ${rep.block.length ? "BLOCCO" : rep.warn.length ? "AVVISI" : "OK"} (${rep.block.length} blocchi, ${rep.warn.length} avvisi)`);
  for (const b of rep.block) console.log("  BLOCCO: " + b);
  for (const w of rep.warn) console.log("  AVVISO: " + w);
  process.exit(rep.block.length ? 1 : 0);
})();
