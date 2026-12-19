/* Harness Node per eseguire game.js + progress.js (+ options.js e welcome.js dalla v1.7.2) senza browser.
   Stub del DOM minimale ma funzionale; il game loop viene pilotato manualmente
   a dt fisso (60 fps) con un piccolo "giocatore automatico" deterministico. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");

/* ---------- DOM stub ---------- */
function makeClassList(el) {
  const set = new Set();
  return {
    add: (...c) => c.forEach((x) => set.add(x)),
    remove: (...c) => c.forEach((x) => set.delete(x)),
    toggle: (c, force) => {
      const want = force === undefined ? !set.has(c) : !!force;
      want ? set.add(c) : set.delete(c);
      return want;
    },
    contains: (c) => set.has(c),
    toString: () => [...set].join(" "),
  };
}
function makeElement(tagName, id) {
  const el = {
    tagName: (tagName || "div").toUpperCase(),
    id: id || "",
    children: [],
    style: { setProperty() {}, },
    dataset: {},
    classList: null,
    textContent: "",
    innerHTML: "",
    value: "",
    type: "",
    alt: "",
    src: "",
    onerror: null,
    onclick: null,
    addEventListener(type, fn) { (this._ev ||= {})[type] = fn; },
    removeEventListener() {},
    appendChild(c) { this.children.push(c); return c; },
    append(...c) { this.children.push(...c); },
    blur() {},
    focus() {},
    select() {},
    click() { this._ev?.click?.(); },
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 640 }),
  };
  el.classList = makeClassList(el);
  return el;
}

const elementsById = new Map();
function byId(id) {
  if (!elementsById.has(id)) elementsById.set(id, makeElement("div", id));
  return elementsById.get(id);
}

function makeContext(preStore) {
  // canvas 2d context: no-op totale, gradienti finti
  const grad = { addColorStop() {} };
  const ctx2d = new Proxy(
    {},
    {
      get(t, p) {
        if (p === "createLinearGradient" || p === "createRadialGradient") return () => grad;
        if (p === "measureText") return () => ({ width: 0 });
        if (typeof p === "string") return t[p] !== undefined ? t[p] : () => {};
        return () => {};
      },
      set(t, p, v) { t[p] = v; return true; },
    }
  );
  const canvas = makeElement("canvas", "game");
  canvas.width = 480;
  canvas.height = 640;
  canvas.getContext = () => ctx2d;

  const store = new Map(Object.entries(preStore || {}));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    _store: store,
  };

  const documentStub = {
    getElementById: (id) => (id === "game" ? canvas : byId(id)),
    createElement: (tag) => makeElement(tag),
    querySelectorAll(sel) {
      // serve un minimo di realismo per i pulsanti: classi vuote vanno bene
      if (sel === ".mode-btn")
        return ["classic", "daily", "time", "zen"].map((m) => {
          const b = makeElement("button");
          b.dataset.mode = m;
          return b;
        });
      if (sel === ".lang-btn") {
        return ["en", "it", "es", "de", "fr"].map((l) => { const b = makeElement("button"); b.dataset.lang = l; return b; });
      }
      if (sel === ".vol-music" || sel === ".vol-sfx") return [makeElement("input"), makeElement("input")];
      return [];
    },
    querySelector: () => makeElement("span"),
    addEventListener() {},
    documentElement: { lang: "en", style: { setProperty() {} } },
    hidden: false,
    fullscreenElement: null,
    body: makeElement("body"),
  };

  const rafQueue = [];
  class FakeImage {
    constructor() { this.loaded = false; this.width = 100; this.height = 100; }
  }
  class FakeAudio {
    constructor() { this.loop = false; this.volume = 1; this.paused = true; this.failed = false; this.playbackRate = 1; this.currentTime = 0; }
    addEventListener() {}
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Math,
    JSON,
    Date,
    Promise,
    Number,
    String,
    Array,
    Object,
    Infinity,
    NaN,
    isNaN,
    parseInt,
    parseFloat,
    Map,
    Set,
    Proxy,
    RegExp,
    Error,
    TextEncoder, // [v1.7.2] per esporta/importa (options.js)
    TextDecoder,
    btoa,
    atob,
    document: documentStub,
    localStorage,
    Image: FakeImage,
    Audio: FakeAudio,
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    __rafQueue: rafQueue,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  const listeners = new Map();
  sandbox.addEventListener = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
  };
  sandbox.removeEventListener = (name, fn) => listeners.get(name)?.delete(fn);
  sandbox.emit = (name, event = {}) => {
    for (const fn of listeners.get(name) || []) fn(event);
  };
  sandbox.globalThis = sandbox;
  sandbox.location = { search: "", hostname: "test.local", protocol: "http:", top: sandbox };
  sandbox.navigator = { language: "en-US" };
  sandbox.matchMedia = () => ({ matches: false });
  sandbox.performance = { now: () => 0 };
  vm.createContext(sandbox);
  return sandbox;
}

// [v1.7.2] files: quali file facoltativi caricare dopo il nucleo (predefinito: tutti, come in index.html)
// [v1.9.4] il nucleo e l'ordine vengono da index.html (tools/game-files.js)
const { coreFiles, EXTRA_FILES } = require("../tools/game-files.js");
function loadGame(preStore, files) {
  const ctx = makeContext(preStore);
  for (const name of coreFiles(ROOT).concat(files || EXTRA_FILES)) {
    const src = fs.readFileSync(path.join(ROOT, name), "utf8");
    vm.runInContext(src, ctx, { filename: name });
  }
  // esporta gli interni per il driver
  const hook = vm.runInContext(
    `({
      get state(){return state}, set state(v){state=v},
      get mode(){return mode},
      get score(){return score},
      get stage(){return stage},
      get coinsCaught(){return coinsCaught},
      get lives(){return lives},
      get items(){return items},
      get player(){return player},
      get stats(){return stats},
      get run(){return run},
      get streak(){return streak},
      get feverMeter(){return feverMeter},
      get feverTimer(){return feverTimer},
      get countdown(){return countdown},
      get displayScore(){return displayScore},
      startGame, selectMode, resetGame, syncScreens, update, draw, finishGame, saveStats,
      CONFIG, MODES,
      setTargetX: (v) => { targetX = v; },
      spawnItem, makeItem, useRng, registerGraze, todayKey, levelInfoProxy: () => 0,
      localStorage
    })`,
    ctx
  );
  hook.ctx = ctx;
  hook.rafQueue = ctx.__rafQueue;
  return hook;
}

/* giocatore automatico deterministico:
   - se un pipistrello scende verso il giocatore e si sovrappone orizzontalmente, schiva
   - altrimenti va verso la moneta/oro più vicina */
function aiStep(h) {
  const p = h.player;
  const cx = p.x + p.w / 2;
  let threat = null;
  let bestCoin = null;
  for (const it of h.items) {
    if (it.delay > 0) continue;
    const icx = it.x + it.size / 2;
    if (it.bad) {
      const dy = p.y - it.y;
      if (dy > 0 && dy < 260) {
        const overlapX = Math.abs(icx - cx) < (p.w + it.size) * 0.9;
        if (overlapX && (!threat || dy < threat.dy)) threat = { dx: icx - cx, dy };
      }
    } else {
      const dy = p.y - it.y;
      if (dy > -40 && dy < 480) {
        const d = Math.abs(icx - cx);
        if (!bestCoin || d < bestCoin.d) bestCoin = { x: icx, d };
      }
    }
  }
  let target;
  if (threat) {
    target = cx + (threat.dx > 0 ? -160 : 160);
    target = Math.max(p.w / 2, Math.min(480 - p.w / 2, target));
  } else if (bestCoin) {
    target = bestCoin.x;
  } else {
    target = cx;
  }
  h.setTargetX(target - p.w / 2);
}

const FRAME_MS = 1000 / 60;
function runGame(h, maxSeconds, modeName) {
  if (modeName) h.selectMode(modeName);
  h.resetGame();
  h.startGame();
  let tm = 0;
  const loop = h.rafQueue[0];
  const ser = { score: [], stage: 0 };
  while (h.state !== "gameover" && tm / 1000 < maxSeconds) {
    tm += FRAME_MS;
    if (h.state === "playing") aiStep(h);
    loop(tm);
    if (h.stage > ser.stage) ser.stage = h.stage;
  }
  return {
    finalState: h.state,
    seconds: tm / 1000,
    score: h.score,
    coins: h.run ? h.run.coins : 0,
    maxStageSeen: ser.stage + 1,
    stats: JSON.parse(JSON.stringify(h.stats)),
  };
}

module.exports = { loadGame, runGame, aiStep, makeContext };
