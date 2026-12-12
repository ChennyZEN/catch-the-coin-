"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// Esegue il worker reale con una Cache Storage isolata e risposte HTTP di Node.
module.exports = async function testWorker(check) {
  const root = path.join(__dirname, "..");
  const scope = "https://example.test/coin/";
  const events = {};
  const name = "catch-the-coin-" + require("../package.json").version;
  const names = new Set(["other-app", "catch-the-coin-settings", "catch-the-coin-1.6.1", name]);
  let incomplete = true;
  let activated = false;
  let claimed = false;
  let files = [];
  const cache = {
    async addAll(requests) {
      files = requests.map((r) => r.url.slice(scope.length));
      if (incomplete) throw new Error("offline");
    },
    async match() {
      return new Response("0123456789");
    }
  };
  const ctx = {
    self: {
      registration: { scope },
      addEventListener(type, fn) { events[type] = fn; },
      skipWaiting() { activated = true; },
      clients: { claim() { claimed = true; } }
    },
    caches: {
      async keys() { return [...names]; },
      async delete(key) { return names.delete(key); },
      async open(key) {
        if (key !== name) throw new Error("Versione cache errata");
        return cache;
      }
    },
    Request: class extends Request {
      constructor(url, options) { super(new URL(url, scope), options); }
    },
    Response
  };
  vm.runInNewContext(fs.readFileSync(path.join(root, "sw.js"), "utf8"), ctx);
  function dispatch(type, request) {
    let result;
    const capture = (promise) => { result = promise; };
    events[type]({ request, waitUntil: capture, respondWith: capture });
    return result;
  }

  const failed = await dispatch("install").then(() => false, (err) => err.message === "offline");
  check("PWA: download incompleto blocca l'installazione", failed && !activated, "skipWaiting=" + activated);
  incomplete = false;
  await dispatch("install");
  await dispatch("activate");
  const present = files.every((file) => fs.existsSync(path.join(root, file)));
  check("PWA: risorse presenti e cache estranee conservate",
    present && files.includes("index.html") && files.includes("game.js") && activated && claimed &&
      names.has("other-app") && names.has("catch-the-coin-settings") && names.has(name) &&
      !names.has("catch-the-coin-1.6.1"), files.length + " risorse");

  const outside = dispatch("fetch", new Request("https://example.test/other/"));
  check("PWA: nessuna intercettazione fuori dal gioco", outside === undefined, scope);
  const audio = (range) => dispatch("fetch", new Request(scope + "Assets/music_menu.mp3",
    { headers: { Range: range } }));
  const suffix = await audio("bytes=-3");
  const middle = await audio("bytes=3-5");
  const invalid = await audio("bytes=10-");
  check("PWA: intervalli audio con suffisso, espliciti e non validi",
    suffix.status === 206 && suffix.headers.get("Content-Range") === "bytes 7-9/10" &&
      await suffix.text() === "789" && await middle.text() === "345" && invalid.status === 416,
    [suffix.status, middle.status, invalid.status].join("/"));
};
