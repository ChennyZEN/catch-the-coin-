/* [v1.9.4] Fotografia del comportamento ("trace").
   Carica il gioco come lo carica index.html (stessi file, stesso ordine), gioca partite
   ripetibili con semi fissi e registra a ogni frame: stato della partita, oggetti in campo,
   personaggio, Dash, frenesia e TUTTE le chiamate di disegno sul canvas. Alla fine registra
   i salvataggi (localStorage). Serve a dimostrare che una riorganizzazione del codice non
   cambia nulla: due cartelle con lo stesso comportamento danno le stesse impronte.

   Uso:
     node tools/trace.js                     impronte della cartella corrente
     node tools/trace.js --root <cartella>   impronte di un'altra cartella (es. la base)
     node tools/trace.js --compare <cartella> confronta la cartella corrente con un'altra
                                             (exit 1 alla prima differenza, con il frame)
   Non scrive file e non tocca i report di bilanciamento. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const args = process.argv.slice(2);
const argVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

// ---- file del gioco, nell'ordine di index.html ----
function gameFiles(root) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const out = [];
  const re = /<script\s+src="([^"?]+)/g; // solo l'attributo src dei tag <script> del nostro index.html
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

// ---- numeri casuali e data fissi ----
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const FIXED_NOW = Date.UTC(2026, 11, 18, 12, 0, 0);
class FixedDate extends Date {
  constructor(...a) {
    if (a.length) super(...a);
    else super(FIXED_NOW);
  }
  static now() {
    return FIXED_NOW;
  }
}

// ---- canvas che registra ogni chiamata ----
function round(v) {
  return typeof v === "number" ? Math.round(v * 1000) / 1000 : v;
}
function makeRecorder(sink) {
  const grad = { addColorStop: (...a) => sink("grad.stop", a) };
  const props = {};
  return new Proxy(props, {
    get(t, p) {
      if (typeof p !== "string") return undefined;
      if (p === "canvas") return { width: 480, height: 640 };
      if (p === "createLinearGradient" || p === "createRadialGradient" || p === "createPattern")
        return (...a) => (sink(p, a), grad);
      if (p === "measureText") return (s) => (sink(p, [s]), { width: String(s).length * 7 });
      if (p === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
      if (p in t) return t[p];
      return (...a) => sink(p, a);
    },
    set(t, p, v) {
      t[p] = v;
      sink("=" + String(p), [v]);
      return true;
    }
  });
}

function loadInto(root, preStore, sinkRef) {
  const { makeContext } = require(path.join(root, "tests", "harness.js"));
  const ctx = makeContext(preStore);
  ctx.Date = FixedDate;
  const canvas = ctx.document.getElementById("game");
  const rec = makeRecorder((name, a) => sinkRef.fn(name, a));
  canvas.getContext = () => rec;
  // stub dei pulsanti/elementi con contesto 2D (anteprime skin, Codex)
  const origCreate = ctx.document.createElement;
  ctx.document.createElement = (tag) => {
    const e = origCreate(tag);
    if (String(tag).toLowerCase() === "canvas") e.getContext = () => rec;
    return e;
  };
  for (const f of gameFiles(root)) {
    vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  }
  return ctx;
}

function ser(v) {
  return JSON.stringify(v, (k, x) => {
    if (typeof x === "number") return round(x);
    if (x && typeof x === "object" && x.constructor && x.constructor.name === "FakeImage") return "img";
    if (typeof x === "function") return "fn";
    return x;
  });
}

// ---- partite ----
const SCENARIOS = [
  { id: "classic-pointer-dash", mode: "classic", seed: 11, seconds: 150, hz: 60, input: "pointer", dash: true },
  { id: "classic-keys", mode: "classic", seed: 12, seconds: 150, hz: 144, input: "keys", dash: false },
  { id: "daily-keys-dash", mode: "daily", seed: 13, seconds: 150, hz: 60, input: "keys", dash: true },
  { id: "daily-30hz", mode: "daily", seed: 13, seconds: 120, hz: 30, input: "pointer", dash: false },
  { id: "time", mode: "time", seed: 14, seconds: 100, hz: 60, input: "pointer", dash: true },
  { id: "zen", mode: "zen", seed: 15, seconds: 120, hz: 60, input: "keys", dash: true },
  { id: "practice", mode: "practice", seed: 16, seconds: 60, hz: 60, input: "pointer", dash: true },
  { id: "menu-cycles", mode: "classic", seed: 17, seconds: 40, hz: 60, input: "pointer", dash: false, cycles: 6 }
];

function key(ctx, type, k) {
  ctx.emit(type, { key: k, code: k, repeat: false, preventDefault() {}, target: { tagName: "BODY" } });
}

function runScenario(root, sc) {
  const sinkRef = { fn: () => {} };
  Math.random = mulberry32(sc.seed);
  const pre = { ctcSettings: JSON.stringify({ dash: sc.dash, welcomeDone: true, lang: "en" }) };
  const ctx = loadInto(root, pre, sinkRef);
  const ev = (src) => vm.runInContext(src, ctx);
  const frames = [];
  let h = crypto.createHash("sha1");
  sinkRef.fn = (name, a) => h.update(name + ser(a) + ";");
  const frameMs = 1000 / sc.hz;
  let tm = 0;
  const loop = () => {
    const fn = ctx.__rafQueue[ctx.__rafQueue.length - 1];
    ctx.__rafQueue.length = 0;
    tm += frameMs;
    fn(tm);
  };
  const snap = () =>
    ser(
      ev(`({s:state,m:mode,sc:score,st:stage,c:coinsCaught,fm:feverMeter,ft:feverTimer,
        p:[player.x,player.y,player.vx],it:items.map(i=>[i.x,i.y,i.kind,i.bad?1:0]),
        d:typeof dash==="object"?[dash.t,dash.cd,dash.count]:0,cd:countdown,gt:gameTime})`)
    );
  const endFrame = () => {
    h.update(snap());
    frames.push(h.digest("hex").slice(0, 16));
    h = crypto.createHash("sha1");
  };
  // menu iniziale (benvenuto saltato)
  for (let i = 0; i < 10; i++) {
    loop();
    endFrame();
  }
  const cycles = sc.cycles || 1;
  for (let c = 0; c < cycles; c++) {
    if (sc.mode === "practice") ev("startPractice()");
    else {
      ev(`selectMode(${JSON.stringify(sc.mode)})`);
      key(ctx, "keydown", "Enter");
      key(ctx, "keyup", "Enter");
    }
    const maxFrames = Math.round(sc.seconds * sc.hz);
    let held = null;
    for (let f = 0; f < maxFrames; f++) {
      const st = ev("state");
      if (st === "gameover" || st === "menu") break;
      if (st === "playing") {
        // giocatore semplice e deterministico (stesso dello harness dei test)
        const tgt = ev(`(() => {
          const p = player, cx = p.x + p.w / 2; let threat = null, coin = null;
          for (const it of items) { if (it.delay > 0) continue; const icx = it.x + it.size / 2, dy = p.y - it.y;
            if (it.bad) { if (dy > 0 && dy < 260 && Math.abs(icx - cx) < (p.w + it.size) * 0.9 && (!threat || dy < threat.dy)) threat = { dx: icx - cx, dy }; }
            else if (dy > -40 && dy < 480) { const d = Math.abs(icx - cx); if (!coin || d < coin.d) coin = { x: icx, d }; } }
          let t = threat ? cx + (threat.dx > 0 ? -160 : 160) : coin ? coin.x : cx;
          return Math.max(p.w / 2, Math.min(480 - p.w / 2, t)) - cx; })()`);
        if (sc.input === "pointer") {
          const p = ev("[player.x + player.w / 2, view.s, view.ox]");
          const x = (p[0] + tgt) * p[1] + p[2];
          ctx.document.getElementById("game")._ev?.pointermove?.({ clientX: x, clientY: 600 });
        } else {
          const want = Math.abs(tgt) < 6 ? null : tgt < 0 ? "ArrowLeft" : "ArrowRight";
          if (want !== held) {
            if (held) key(ctx, "keyup", held);
            if (want) key(ctx, "keydown", want);
            held = want;
          }
        }
        if (sc.dash && f % 97 === 50) {
          key(ctx, "keydown", "x");
          key(ctx, "keyup", "x");
        }
        if (f === 900 && sc.id !== "practice") {
          key(ctx, "keydown", "p"); // pausa e ripresa
          key(ctx, "keyup", "p");
          for (let i = 0; i < 20; i++) {
            loop();
            endFrame();
          }
          key(ctx, "keydown", "p");
          key(ctx, "keyup", "p");
        }
      }
      loop();
      endFrame();
    }
    if (held) key(ctx, "keyup", held);
    // fine: lascia finire la caduta e torna al menu
    for (let i = 0; i < 240 && ev("state") === "dying"; i++) {
      loop();
      endFrame();
    }
    if (sc.mode === "practice") ev("leavePractice()");
    else if (ev("state") !== "gameover") ev("finishGame()");
    for (let i = 0; i < 5; i++) {
      loop();
      endFrame();
    }
    ev("goToMenu()");
    for (let i = 0; i < 5; i++) {
      loop();
      endFrame();
    }
  }
  const store = {};
  for (const [k, v] of ctx.localStorage._store) store[k] = v;
  return { frames, store: ser(store), files: gameFiles(root) };
}

function traceAll(root) {
  const out = {};
  for (const sc of SCENARIOS) out[sc.id] = runScenario(root, sc);
  return out;
}

const here = path.resolve(argVal("--root") || path.join(__dirname, ".."));
const other = argVal("--compare");
const a = traceAll(here);
if (!other) {
  for (const [id, r] of Object.entries(a)) {
    const all = crypto.createHash("sha1").update(r.frames.join("") + r.store).digest("hex").slice(0, 12);
    console.log(`${id.padEnd(22)} frames ${String(r.frames.length).padStart(6)}  impronta ${all}`);
  }
  process.exit(0);
}
const b = traceAll(path.resolve(other));
let bad = 0;
for (const id of Object.keys(a)) {
  const x = a[id], y = b[id];
  const n = Math.max(x.frames.length, y.frames.length);
  let first = -1;
  for (let i = 0; i < n; i++)
    if (x.frames[i] !== y.frames[i]) {
      first = i;
      break;
    }
  const sameStore = x.store === y.store;
  if (first < 0 && sameStore) console.log(`OK   ${id.padEnd(22)} ${x.frames.length} frame identici, salvataggi identici`);
  else {
    bad++;
    console.log(
      `DIFF ${id.padEnd(22)} ` +
        (first >= 0 ? `primo frame diverso: ${first} (di ${x.frames.length}/${y.frames.length})` : "frame identici") +
        (sameStore ? "" : ", salvataggi diversi")
    );
  }
}
console.log(bad ? `${bad} partite diverse` : "Comportamento identico in tutte le partite");
process.exit(bad ? 1 : 0);
