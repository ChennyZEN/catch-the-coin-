/*
  Catch the Coin by ChennyZEN
  Grafica: Kenney.nl (CC0) - pacchetto Platformer Art Pixel
  Musica menu: "Crystal Cave (song18)" - The Cynic Project / pixelsphere.org (CC0)
  Musica di gioco: "Enchanted Tiki 86" - cynicmusic.com (CC0)
  Musica di gioco 2: "Neon Overdrive" - ChennyZEN, creata con Google Lyria 4 (IA) [v1.9.1]
  Musica del boss: "The Hollow Protocol" / "The Hollow Protocol (Corrupted)" - ChennyZEN, create con Google Lyria 4 (IA) [v2.0.0]

  [v1.9.4] Modularizzazione: il codice che stava tutto qui è diviso nei file di src/,
  caricati da index.html PRIMA di questo file e in quest'ordine (l'ordine conta):
    src/core/    canvas, dom, config, i18n, state, validate, storage, rng  (base: dati e utilità)
    src/render/  sprites, scenery, effects, items, hud, scene     (solo disegno)
    src/audio/   audio                                            (effetti sonori e musica)
    src/game/    rules (calcoli puri), difficulty, actions, waves, spawn, dash, boss, guard, update  (regole e simulazione)
    src/modes/   practice, expedition (+ -levels, -save)                              (Allenamento, Spedizione)
    src/ui/      menu, buttons, pwa                               (schermate e pulsanti)
  [v2.0.0] src/render/boss.js (arena, Re, avvisi, corruzione) viene dopo hud.js;
  src/modes/expedition.js viene dopo src/ui/menu.js (usa ACH e i riepiloghi del menu).
    src/input/   input                                            (tastiera, mouse, touch)
  Sono script classici (non moduli ES): condividono le variabili globali, quindi le funzioni
  di un file possono usare quelle di un altro quando vengono CHIAMATE, ma il codice che gira
  subito al caricamento può usare solo ciò che è definito nei file precedenti.
  Qui restano solo il ciclo di gioco (un solo orologio, un solo ciclo attivo) e l'avvio.
  Dopo i file del gioco arrivano progress.js, options.js e welcome.js (facoltativi).
  Per aggiungere un file: tag <script> in index.html + voce in sw.js (un test lo controlla).
*/

// ---- GAME LOOP ----
// [v1.8.0] passo fisso: la logica avanza sempre di STEP secondi, il disegno a ogni frame
let last = 0;
let acc = 0;
function loop(tm) {
  const raw = tm - last;
  last = tm;
  trackFrame(raw);
  acc += Math.min(Math.max(raw, 0) / 1000, 0.25); // massimo 0,25 s di recupero per frame
  while (acc >= STEP) {
    gameTime += STEP;
    update(STEP);
    acc -= STEP;
  }
  syncMusic();
  syncScreens();
  draw();
  requestAnimationFrame(loop);
}

// ---- AVVIO ----
resetGame();
applyLang();
requestAnimationFrame(loop);
