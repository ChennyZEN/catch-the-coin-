/* Catch the Coin - service worker (PWA) */
const VERSION = "2.2.0";
const CACHE = "catch-the-coin-" + VERSION;

const ASSETS = [
  "./",
  "index.html",
  "style.css",
  "src/core/canvas.js",
  "src/core/dom.js",
  "src/core/config.js",
  "src/core/i18n.js",
  "src/lang/es.js", // [v2.0.1] spagnolo
  "src/lang/de.js", // [v2.0.1] tedesco
  "src/lang/fr.js", // [v2.0.1] francese
  "src/core/state.js",
  "src/core/validate.js", // [v2.1.0] controllo dei salvataggi
  "src/core/storage.js",
  "src/core/rng.js",
  "src/game/rules.js", // [v2.1.0] regole pure
  "src/render/sprites.js",
  "src/audio/audio.js",
  "src/render/scenery.js",
  "src/game/difficulty.js",
  "src/game/actions.js",
  "src/game/waves.js",
  "src/modes/practice.js",
  "src/ui/menu.js",
  "src/modes/expedition.js", // [v2.0.0] Spedizione
  "src/modes/expedition-levels.js", // [v2.1.0] livelli
  "src/modes/expedition-save.js", // [v2.1.0] ripresa della corsa
  "src/render/effects.js",
  "src/game/spawn.js",
  "src/ui/buttons.js",
  "src/ui/pwa.js",
  "src/input/input.js",
  "src/game/dash.js",
  "src/game/boss.js", // [v2.0.0] Re dei Pipistrelli
  "src/game/guard.js", // [v2.2.0] la Sentinella
  "src/game/update.js",
  "src/render/items.js",
  "src/render/hud.js",
  "src/render/boss.js", // [v2.0.0] arena, boss e corruzione
  "src/render/scene.js",
  "game.js",
  "progress.js",
  "options.js",
  "welcome.js",
  "manifest.json",
  "Assets/player.png",
  "Assets/player_green.png",
  "Assets/player_pink.png",
  "Assets/player_neon.png", // [v1.9.2]
  "Assets/player_rainbow.png", // [v1.9.3]
  "Assets/player_void_eclipse.png", // [v2.2.0]
  "Assets/player_king.png", // [v2.0.0] skin del Re
  "Assets/boss_king.png", // [v2.0.0] Re dei Pipistrelli
  "Assets/boss_sentinel.png", // [v2.2.0] la Sentinella
  "Assets/bat_darter.png", // [v2.2.0] guizzo
  "Assets/coin.png",
  "Assets/bat.png",
  "Assets/music_menu.mp3",
  "Assets/music_game.mp3",
  "Assets/music_game2.mp3", // [v1.9.1] seconda traccia di gioco
  "Assets/music_boss1.mp3", // [v2.0.0] Re dei Pipistrelli, fase 1
  "Assets/music_boss2.mp3", // [v2.0.0] fase 2 (sotto il 25%)
  "Assets/icon-192.png",
  "Assets/icon-512.png",
  "Assets/icon-maskable-512.png",
  "Assets/exo2.woff2"
];

// Installazione: salva tutti i file nella cache della nuova versione
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // addAll è atomico: se manca una risorsa resta attivo il worker precedente.
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

// Attivazione: elimina le cache delle versioni precedenti
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => /^catch-the-coin-\d+\.\d+\.\d+$/.test(k) && k !== CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Le musiche vengono richieste "a pezzi" (Range): rispondiamo con la parte giusta del file in cache
async function rangedResponse(request, response) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") || "");
  if (!range || (!range[1] && !range[2])) return response;
  const buffer = await response.arrayBuffer();
  const total = buffer.byteLength;
  const suffix = range[1] === "";
  const start = suffix ? Math.max(0, total - Number(range[2])) : Number(range[1]);
  const end = suffix || !range[2] ? total - 1 : Math.min(Number(range[2]), total - 1);
  if (start > end || start >= total) {
    return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + total } });
  }
  return new Response(buffer.slice(start, end + 1), {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": response.headers.get("Content-Type") || "application/octet-stream",
      "Content-Range": "bytes " + start + "-" + end + "/" + total,
      "Content-Length": String(end - start + 1)
    }
  });
}

// Prima la cache, poi la rete. I parametri ?v=... e ?debug vengono ignorati nel confronto.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return request.headers.has("range") ? rangedResponse(request, cached) : cached;
      try {
        return await fetch(request);
      } catch (err) {
        if (request.mode === "navigate") {
          const fallback = await cache.match("index.html");
          if (fallback) return fallback;
        }
        return Response.error();
      }
    })()
  );
});
