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
