/* Catch the Coin - disegno di oggetti, vento, notte e frenesia
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- DISEGNO ----
function drawWarningMark(cx) {
  if (Math.sin(gameTime * 20) < 0) return;
  ctx.save();
  ctx.fillStyle = batTint("fast"); // [v1.7.2] arancione con "Daltonici"
  ctx.beginPath();
  ctx.moveTo(cx, 6);
  ctx.lineTo(cx + 14, 32);
  ctx.lineTo(cx - 14, 32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = uiFont(18);
  ctx.textAlign = "center";
  ctx.fillText("!", cx, 29);
  ctx.restore();
}

function drawPowerup(it) {
  const cx = it.x + it.size / 2;
  const cy = it.y + it.size / 2 + Math.sin(gameTime * 4 + it.phase) * 3;
  const r = it.size / 2;
  const color = powerColor(it.kind);
  ctx.save();
  setGlow(color, 12 + 6 * Math.sin(gameTime * 6 + it.phase));
  ctx.fillStyle = "rgba(16, 0, 43, 0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -gameTime * 24;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  drawPowerIcon(ctx, it.kind, cx, cy, r);
  ctx.restore();
}
// [v1.7.2] disegno del simbolo del power-up, usato anche dall'HUD e dal Codex (c = contesto)
function drawPowerIcon(c, kind, cx, cy, r) {
  const color = powerColor(kind);
  c.lineWidth = 2;
  c.strokeStyle = "#fff";
  c.fillStyle = color;
  if (kind === "shield") {
    c.beginPath();
    c.moveTo(cx, cy - r * 0.55);
    c.lineTo(cx + r * 0.5, cy - r * 0.3);
    c.lineTo(cx + r * 0.5, cy + r * 0.05);
    c.quadraticCurveTo(cx + r * 0.45, cy + r * 0.5, cx, cy + r * 0.65);
    c.quadraticCurveTo(cx - r * 0.45, cy + r * 0.5, cx - r * 0.5, cy + r * 0.05);
    c.lineTo(cx - r * 0.5, cy - r * 0.3);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (kind === "magnet") {
    c.lineWidth = 4;
    c.strokeStyle = color;
    c.beginPath();
    c.arc(cx, cy - r * 0.05, r * 0.42, Math.PI, 0);
    c.lineTo(cx + r * 0.42, cy + r * 0.5);
    c.moveTo(cx - r * 0.42, cy - r * 0.05);
    c.lineTo(cx - r * 0.42, cy + r * 0.5);
    c.stroke();
    c.strokeStyle = "#fff";
    c.beginPath();
    c.moveTo(cx - r * 0.42, cy + r * 0.3);
    c.lineTo(cx - r * 0.42, cy + r * 0.5);
    c.moveTo(cx + r * 0.42, cy + r * 0.3);
    c.lineTo(cx + r * 0.42, cy + r * 0.5);
    c.stroke();
  } else {
    c.beginPath();
    c.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx, cy - r * 0.38);
    c.moveTo(cx, cy);
    c.lineTo(cx + r * 0.28, cy + r * 0.12);
    c.stroke();
  }
}

// [v2.2.0] guizzo: la corsia d'arrivo è segnata dall'inizio con un cerchio tratteggiato e una freccia
// (forma e movimento, non solo colore). Il segno sparisce quando il salto è finito.
function drawHopMark(it) {
  if (it.y >= CONFIG.hopStart + CONFIG.hopLen) return;
  const y = it.y + it.size / 2;
  const from = it.x + it.size / 2;
  const to = it.hopTo + it.size / 2;
  const dir = Math.sign(it.hopTo - it.baseX);
  ctx.save();
  ctx.strokeStyle = batTint("hop");
  ctx.fillStyle = batTint("hop");
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.9;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(to, y, it.size * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  if (Math.abs(to - from) > it.size * 1.3) {
    ctx.beginPath();
    ctx.moveTo(from + dir * it.size * 0.65, y);
    ctx.lineTo(to - dir * it.size * 0.95, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(to - dir * it.size * 0.6, y);
    ctx.lineTo(to - dir * it.size * 0.95, y - 6);
    ctx.lineTo(to - dir * it.size * 0.95, y + 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawItem(it) {
  if (it.delay > 0) {
    drawWarningMark(it.x + it.size / 2);
    return;
  }
  if (it.power) {
    drawPowerup(it);
    return;
  }

  if (it.kind === "gold") {
    const cx = it.x + it.size / 2;
    const cy = it.y + it.size / 2;
    ctx.save();
    setGlow("#ffd60a", 12 + 6 * Math.sin(gameTime * 6 + it.phase));
    const spin = 0.4 + 0.6 * Math.abs(Math.cos(gameTime * 4 + it.phase));
    drawSpriteFx(IMG.coin, it.x, it.y, it.size, it.size, "#ffd60a", spin, 1);
    ctx.restore();
    if (!lowFx) {
      ctx.fillStyle = "#fff6a8";
      for (let k = 0; k < 2; k++) {
        const a = gameTime * 3 + k * Math.PI + it.phase;
        ctx.fillRect(
          cx + Math.cos(a) * it.size * 0.7 - 1.5,
          cy + Math.sin(a) * it.size * 0.55 - 1.5,
          3,
          3
        );
      }
    }
    return;
  }

  if (it.kind === "coin") {
    const spin = 0.35 + 0.65 * Math.abs(Math.cos(gameTime * 6 + it.phase));
    drawSpriteFx(IMG.coin, it.x, it.y, it.size, it.size, "#ffd60a", spin, 1);
    const gl = Math.sin(gameTime * 5 + it.phase * 3);
    if (!lowFx && gl > 0.94)
      drawGlint(it.x + it.size * 0.72, it.y + it.size * 0.25, 2 + (gl - 0.94) * 80);
    return;
  }

  const flap = 1 + 0.15 * Math.sin(gameTime * (it.kind === "fast" ? 24 : 16) + it.phase);
  let rot = Math.sin(it.age * 6 + it.phase) * 0.12;
  if (it.kind === "zig") rot += Math.cos(it.age * 3.2 + it.phase) * 0.35;

  if (it.kind === "hop") drawHopMark(it);
  ctx.save();
  if (it.kind === "fast" && !lowFx) {
    for (let i = 3; i >= 1; i--) {
      ctx.globalAlpha = 0.28 / i;
      drawSpriteFx(IMG.bat, it.x, it.y - 9 * i, it.size, it.size, batTint("fast"), 1, flap, rot);
    }
    ctx.globalAlpha = 1;
  }
  if (it.kind === "zig") setGlow(batTint("zig"), 10);
  if (it.kind === "fast") setGlow(batTint("fast"), 12);
  if (it.kind === "hop") setGlow(batTint("hop"), 10);
  drawSpriteFx(it.kind === "hop" ? IMG.darter : IMG.bat, it.x, it.y, it.size, it.size, "#f72585", 1, flap, rot);
  // [v1.7.2] "Daltonici": un'onda sotto lo zig-zag (il veloce ha già scia e segnale "!")
  if (settings.colorblind && it.kind === "zig") {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = batTint("zig");
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const wx = it.x + (it.size * k) / 8;
      const wy = it.y + it.size + 4 + Math.sin(k * 1.6 + gameTime * 8) * 2.5;
      if (k === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  // [v1.7.2] "Alto contrasto": anello chiaro intorno ai pipistrelli (sotto il buio della Notte)
  if (settings.contrast) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(it.x + it.size / 2, it.y + it.size / 2, it.size * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// [v1.7.0] vento: frecce di avviso e strisce durante la raffica
function drawWind() {
  if (windState === "idle") return;
  const strong = windState === "gust";
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#cfe3ff";
  ctx.lineWidth = 4;
  ctx.globalAlpha = strong ? 0.5 : 0.45 + 0.3 * Math.sin(gameTime * 14);
  const baseX = windDir > 0 ? 36 : FIELD_W - 36;
  for (const y of [250, 330]) {
    for (let i = 0; i < 3; i++) {
      const x = baseX + windDir * (i * 26);
      ctx.beginPath();
      ctx.moveTo(x - windDir * 10, y - 18);
      ctx.lineTo(x + windDir * 6, y);
      ctx.lineTo(x - windDir * 10, y + 18);
      ctx.stroke();
    }
  }
  if (strong) {
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 9; i++) {
      const y = (i * 71 + gameTime * 40) % FIELD_H;
      const x = (gameTime * 900 * windDir + i * 97) % (FIELD_W + 160);
      const xx = windDir > 0 ? x - 80 : FIELD_W - x + 80;
      ctx.beginPath();
      ctx.moveTo(xx, y);
      ctx.lineTo(xx + windDir * 60, y);
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = 0.9;
    ctx.font = uiFont(18);
    ctx.textAlign = "center";
    ctx.fillStyle = "#cfe3ff";
    ctx.fillText(t("wind"), FIELD_W / 2, 120);
    const ww = ctx.measureText(t("wind")).width; // [v1.8.3] icona di pericolo accanto al testo
    drawDangerIcon(FIELD_W / 2 - ww / 2 - 18, 114, "#cfe3ff");
  }
  ctx.restore();
}

// [v1.7.0] notte: buio attorno al personaggio, ma tutto resta leggibile grazie agli aloni
// [audit] gradienti della notte in cache (centrati in 0,0): si spostano con translate
// e l'intensità (nightAmt) si applica con globalAlpha. Stesso risultato, meno lavoro per frame.
const NIGHT_GRADS = {};
function nightGradient(R) {
  const key = "dark" + R;
  if (!NIGHT_GRADS[key]) {
    const g = ctx.createRadialGradient(0, 0, R * 0.45, 0, 0, R);
    g.addColorStop(0, "rgba(3, 4, 40, 0)");
    g.addColorStop(1, "rgba(3, 4, 40, " + CONFIG.nightDark + ")");
    NIGHT_GRADS[key] = g;
  }
  return NIGHT_GRADS[key];
}
function haloGradient(col, rad) {
  const key = col + "/" + rad;
  if (!NIGHT_GRADS[key]) {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rad);
    g.addColorStop(0, "rgba(" + col + ", 0.75)");
    g.addColorStop(1, "rgba(" + col + ", 0)");
    NIGHT_GRADS[key] = g;
  }
  return NIGHT_GRADS[key];
}
function drawNight() {
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  const R = CONFIG.nightLight * (feverActive() ? 1.25 : 1);
  const a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * nightAmt;
  ctx.translate(cx, cy);
  ctx.fillStyle = nightGradient(R);
  ctx.fillRect(-40 - cx, -40 - cy, FIELD_W + 80, FIELD_H + 80);
  ctx.translate(-cx, -cy);

  for (const it of items) {
    if (it.delay > 0) continue;
    const x = it.x + it.size / 2;
    const y = it.y + it.size / 2;
    let col = "255, 214, 10";
    if (it.bad) col = it.kind === "zig" ? "155, 240, 0" : it.kind === "hop" ? "255, 159, 28" : "255, 40, 80";
    else if (it.power) col = "200, 160, 255";
    const rad = it.bad ? 18 : 15;
    ctx.translate(x, y);
    ctx.fillStyle = haloGradient(col, rad);
    ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
    ctx.translate(-x, -y);
  }
  ctx.globalAlpha = a0;
}

// [v1.7.0] barra della frenesia in alto e bordi dorati
let feverBarGrad = null; // [audit] creati una volta sola
let feverEdgeGrad = null;
function drawFeverUI() {
  const w = FIELD_W;
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fillRect(0, 0, w, 6);
  if (feverMeter > 0) {
    if (!feverBarGrad) {
      feverBarGrad = ctx.createLinearGradient(0, 0, w, 0);
      feverBarGrad.addColorStop(0, "#ffd60a");
      feverBarGrad.addColorStop(1, "#f72585");
    }
    ctx.fillStyle = feverBarGrad;
    ctx.fillRect(0, 0, w * feverMeter, 6);
    if (!feverActive() && feverMeter > 0.85 && Math.sin(gameTime * 14) > 0) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.fillRect(0, 0, w * feverMeter, 6);
    }
  }
  if (feverActive()) {
    const a = 0.18 + 0.08 * Math.sin(gameTime * 10);
    if (!feverEdgeGrad) {
      feverEdgeGrad = ctx.createRadialGradient(
        w / 2,
        FIELD_H / 2,
        FIELD_H * 0.35,
        w / 2,
        FIELD_H / 2,
        FIELD_H * 0.75
      );
      feverEdgeGrad.addColorStop(0, "rgba(255, 214, 10, 0)");
      feverEdgeGrad.addColorStop(1, "rgba(255, 160, 0, 1)");
    }
    // l'intensità che pulsa (a) passa da globalAlpha invece di ricreare il gradiente
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * a;
    ctx.fillStyle = feverEdgeGrad;
    ctx.fillRect(0, 0, w, FIELD_H);
    ctx.globalAlpha = a0;
  }
}

// [v1.8.0] aiuto visivo: un segno luminoso a terra, sotto i pipistrelli che stanno per arrivare
// all'altezza del personaggio (ultimi 0,8 s). Aiuta tutti allo stesso modo: non cambia le regole.
function drawGroundMarks() {
  const fall = currentFall() * slowCur;
  const y = player.y + player.h + 4;
  for (const it of items) {
    if (!it.bad || it.delay > 0) continue;
    const dy = player.y - (it.y + it.size);
    const tArr = dy / (fall * it.speedMul);
    if (tArr <= 0 || tArr > 0.8) continue;
    const k = 1 - tArr / 0.8;
    const cx = (it.kind === "hop" ? it.hopTo : it.x) + it.size / 2; // [v2.2.0] dove arriverà davvero
    const col = batTint(it.kind);
    // colonna di luce che sale dal suolo: si vede anche con la coda dell'occhio
    if (!lowFx) {
      const g = ctx.createLinearGradient(0, y - 44, 0, y);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, col);
      ctx.globalAlpha = 0.15 + 0.35 * k;
      ctx.fillStyle = g;
      ctx.fillRect(cx - it.size * 0.4, y - 44, it.size * 0.8, 44);
    }
    ctx.globalAlpha = 0.45 + 0.55 * k;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, y, it.size * (0.4 + 0.25 * k), 4 + 2 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
const FEVER_BANNER_Y = 252; // [audit] era 300; [v1.8.0] scritte nel terzo alto, più piccole
