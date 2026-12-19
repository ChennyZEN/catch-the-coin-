/* Catch the Coin - sfondi a tema e pavimento al neon
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- SFONDI A TEMA ----
const STALACTITES = Array.from({ length: 9 }, (_, i) => ({
  x: i * 56 + Math.random() * 20,
  w: 24 + Math.random() * 22,
  h: 30 + Math.random() * 60
}));
const STARS = Array.from({ length: 40 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  r: 1 + Math.random() * 1.5,
  p: Math.random() * 6.28
}));
const RAIN = Array.from({ length: 45 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 500 + Math.random() * 300,
  l: 10 + Math.random() * 12
}));
// [v1.9.2] Fuoco: braci che salgono; Ghiaccio: neve che scende e ghiaccioli in alto
const EMBERS = Array.from({ length: 34 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 40 + Math.random() * 70,
  r: 1.5 + Math.random() * 2,
  p: Math.random() * 6.28
}));
const SNOW = Array.from({ length: 40 }, () => ({
  x: Math.random() * 480,
  y: Math.random() * 640,
  s: 35 + Math.random() * 45,
  r: 1 + Math.random() * 2,
  p: Math.random() * 6.28
}));
const ICICLES = Array.from({ length: 12 }, (_, i) => ({
  x: i * 41 + Math.random() * 14,
  w: 12 + Math.random() * 14,
  h: 24 + Math.random() * 46
}));
let lavaGrad = null; // creato una volta sola

// [audit] i gradienti non cambiano mai: si creano una volta sola invece che a ogni frame
const THEME_GRADS = [];
function themeGradient(idx) {
  if (THEME_GRADS[idx]) return THEME_GRADS[idx];
  const g = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  if (idx === 0) {
    g.addColorStop(0, "#10002b");
    g.addColorStop(0.55, "#240046");
    g.addColorStop(1, "#3c096c");
  } else if (idx === 1) {
    g.addColorStop(0, "#03045e");
    g.addColorStop(0.6, "#10002b");
    g.addColorStop(1, "#240046");
  } else if (idx === 2) {
    g.addColorStop(0, "#1b1b2f");
    g.addColorStop(0.6, "#2d2a4a");
    g.addColorStop(1, "#3a3358");
  } else if (idx === 3) {
    // [v1.9.2] Fuoco: brace scura in alto, rosso-arancio verso il basso
    g.addColorStop(0, "#1a0005");
    g.addColorStop(0.55, "#3d0710");
    g.addColorStop(1, "#6a1a08");
  } else {
    // [v1.9.2] Ghiaccio: blu notte in alto, azzurro freddo verso il basso
    g.addColorStop(0, "#020b26");
    g.addColorStop(0.6, "#0b2a4a");
    g.addColorStop(1, "#1d4f6e");
  }
  THEME_GRADS[idx] = g;
  return g;
}

function drawTheme(idx, alpha) {
  if (idx === 5) return drawCastle(alpha); // [v2.0.0] arena del Re dei Pipistrelli
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = themeGradient(idx);
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  if (idx === 0) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    for (const s of STALACTITES) {
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x + s.w, 0);
      ctx.lineTo(s.x + s.w / 2, s.h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (idx === 1) {
    ctx.fillStyle = "#fff";
    for (const s of STARS) {
      ctx.globalAlpha = alpha * (0.4 + 0.6 * Math.abs(Math.sin(gameTime * 1.5 + s.p)));
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#f1e9c6";
    ctx.beginPath();
    ctx.arc(400, 90, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#03045e";
    ctx.beginPath();
    ctx.arc(412, 82, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (idx === 2) {
    ctx.strokeStyle = "rgba(180, 200, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const tilt = windCur * 0.04; // [v1.7.0] la pioggia si inclina con il vento
    for (const r of RAIN) {
      const y = (r.y + gameTime * r.s) % (FIELD_H + 20);
      ctx.moveTo(r.x, y);
      ctx.lineTo(r.x - 3 + tilt, y + r.l);
    }
    ctx.stroke();
    if (!REDUCED && Math.sin(gameTime * 0.9) * Math.sin(gameTime * 2.3) > 0.93) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    }
  } else if (idx === 3) {
    // [v1.9.2] Fuoco: bagliore di lava sul fondo e braci che salgono (solo scenario, nessuna regola)
    if (!lavaGrad) {
      lavaGrad = ctx.createLinearGradient(0, FIELD_H * 0.7, 0, FIELD_H);
      lavaGrad.addColorStop(0, "rgba(255, 90, 20, 0)");
      lavaGrad.addColorStop(1, "rgba(255, 110, 30, 0.28)");
    }
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(0, FIELD_H * 0.7, FIELD_W, FIELD_H * 0.3);
    for (const e of EMBERS) {
      const y = FIELD_H - ((FIELD_H - e.y + gameTime * e.s) % (FIELD_H + 20));
      const x = e.x + (REDUCED ? 0 : Math.sin(gameTime * 1.3 + e.p) * 8);
      ctx.globalAlpha = alpha * (0.35 + 0.45 * Math.abs(Math.sin(gameTime * 2 + e.p)));
      ctx.fillStyle = e.r > 2.6 ? "#ffd166" : "#ff6b35";
      ctx.fillRect(x, y, e.r, e.r);
    }
    ctx.globalAlpha = alpha;
  } else {
    // [v1.9.2] Ghiaccio: ghiaccioli in alto, neve che scende piano, brina sul fondo (solo scenario)
    ctx.fillStyle = "rgba(200, 235, 255, 0.14)";
    for (const s of ICICLES) {
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x + s.w, 0);
      ctx.lineTo(s.x + s.w / 2, s.h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#e8f7ff";
    for (const f of SNOW) {
      const y = (f.y + gameTime * f.s) % (FIELD_H + 10);
      const x = f.x + (REDUCED ? 0 : Math.sin(gameTime * 0.8 + f.p) * 12);
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillRect(x, y, f.r, f.r);
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(220, 245, 255, 0.07)";
    ctx.fillRect(0, FIELD_H - 26, FIELD_W, 26);
  }
  if (neonOn()) drawNeonFloor(idx, alpha); // [v1.9.0]
  ctx.restore();
}
// [v1.9.0] pavimento al neon: griglia in prospettiva, ferma e molto tenue, nel quinto basso del campo.
// Un colore per ambiente. Non si muove e resta sotto oggetti, segni a terra e personaggio.
const NEON_FLOOR = [
  "rgba(247, 37, 133, ",
  "rgba(76, 201, 240, ",
  "rgba(157, 78, 221, ",
  "rgba(255, 120, 40, ", // [v1.9.2] Fuoco
  "rgba(160, 230, 255, " // [v1.9.2] Ghiaccio
];
function drawNeonFloor(idx, alpha) {
  const top = FIELD_H * 0.8;
  const col = NEON_FLOOR[idx] || NEON_FLOOR[0];
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = col + "0.10)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -6; i <= 6; i++) {
    ctx.moveTo(FIELD_W / 2 + i * 22, top);
    ctx.lineTo(FIELD_W / 2 + i * 90, FIELD_H);
  }
  for (let k = 1; k <= 5; k++) {
    const y = top + (FIELD_H - top) * Math.pow(k / 5, 1.8);
    ctx.moveTo(0, y);
    ctx.lineTo(FIELD_W, y);
  }
  ctx.stroke();
  ctx.strokeStyle = col + "0.35)"; // orizzonte
  ctx.beginPath();
  ctx.moveTo(0, top);
  ctx.lineTo(FIELD_W, top);
  ctx.stroke();
}
function drawBackground() {
  if (themeFade < 1) drawTheme(prevTheme, 1);
  drawTheme(theme, themeFade);
}
