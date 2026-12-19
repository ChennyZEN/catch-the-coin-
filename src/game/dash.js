/* Catch the Coin - Dash
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- [v1.9.2] DASH (meccanica ufficiale dalla v1.9.4, recupero di 5 s) ----
// Scatto orizzontale controllabile. Acceso di default (si spegne nelle Impostazioni); vale solo in Classic, Daily e
// Allenamento. Nessuna invulnerabilità e nessun salto: il personaggio percorre la distanza a passi
// di logica (240/s) e le collisioni sono controllate a ogni passo. Durata e recupero sono in tempo
// di gioco (fermi in pausa). Un solo scatto per pressione: il tasto tenuto non ne genera altri.
function dashMode() {
  // [v2.0.0] mai in Spedizione né nell'Allenamento del boss (decisione dell'utente)
  if (mode === "practice" && practice.boss) return false;
  return mode === "classic" || mode === "daily" || mode === "practice";
}
function dashOn() {
  return settings.dash && dashMode();
}
function dashReady() {
  return dashOn() && dash.t <= 0 && dash.cd <= 0;
}
function requestDash() {
  if (state === "playing" && dashOn()) dash.want = true;
}
function resetDash() {
  dash.t = 0;
  dash.cd = 0;
  dash.dir = 1;
  dash.face = 1;
  dash.want = false;
  dash.moved = false;
  dash.count = 0;
}
// direzione dello scatto: tasti premuti, poi il dito/mouse, poi l'ultima direzione di movimento
function dashDirection(keyDir) {
  if (keyDir !== 0) return keyDir;
  if (targetX !== null && Math.abs(targetX - player.x) > 4) return Math.sign(targetX - player.x);
  return dash.face;
}
// un passo di scatto; restituisce true se lo scatto ha mosso il personaggio
function updateDash(dt, keyDir) {
  dash.moved = false;
  if (dash.cd > 0) dash.cd = Math.max(0, dash.cd - dt);
  if (dash.want) {
    dash.want = false;
    if (state === "playing" && dashReady()) {
      dash.dir = dashDirection(keyDir);
      dash.t = CONFIG.dashTime;
      dash.count++;
      SFX.dash();
      vibrate(15);
    }
  }
  if (dash.t <= 0) return false;
  const used = Math.min(dt, dash.t);
  dash.t -= dt;
  player.x += dash.dir * (CONFIG.dashDist / CONFIG.dashTime) * used + windCur * dt;
  let hitEdge = false;
  if (player.x < 0) {
    player.x = 0;
    hitEdge = true;
  } else if (player.x > FIELD_W - player.w) {
    player.x = FIELD_W - player.w;
    hitEdge = true;
  }
  if (hitEdge) dash.t = 0; // contro il bordo lo scatto finisce (il recupero parte comunque)
  if (dash.t <= 0) {
    dash.t = 0;
    dash.cd = CONFIG.dashCooldown;
    player.vx = hitEdge ? 0 : dash.dir * currentPlayerSpeed() * 0.5;
    if (targetX !== null) targetX = player.x; // il dito fermo non riporta indietro il personaggio
  }
  dash.moved = true;
  player.lean += (dash.dir * 0.3 - player.lean) * Math.min(1, dt * 20);
  if (!lowFx && !REDUCED && Math.random() < dt * 90)
    particles.push({
      x: player.x + player.w / 2 - dash.dir * player.w * 0.4,
      y: player.y + 6 + Math.random() * (player.h - 12),
      vx: -dash.dir * 60,
      vy: 0,
      g: 0,
      life: 0.22,
      max: 0.22,
      size: 3,
      color: NEON.cyan
    });
  return true;
}
