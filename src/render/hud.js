/* Catch the Coin - HUD a icone
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- [v1.7.2] HUD A ICONE ----
// testo dell'HUD: con "Alto contrasto" ha un bordo scuro spesso
function hudText(text, x, y, color) {
  if (settings.contrast) {
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#000";
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
// anello che si svuota in senso orario (frac da 1 a 0)
function hudRing(cx, cy, r, frac, color) {
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (frac <= 0) return;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac));
  ctx.stroke();
}
// fulmine della Frenesia (usato anche dal Codex)
function drawBolt(c, cx, cy, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(cx + r * 0.15, cy - r * 0.7);
  c.lineTo(cx - r * 0.45, cy + r * 0.1);
  c.lineTo(cx - r * 0.02, cy + r * 0.1);
  c.lineTo(cx - r * 0.15, cy + r * 0.7);
  c.lineTo(cx + r * 0.45, cy - r * 0.1);
  c.lineTo(cx + r * 0.02, cy - r * 0.1);
  c.closePath();
  c.fill();
}
function hudIcons() {
  const list = [];
  if (feverActive())
    list.push({
      kind: "fever",
      color: "#ffb703",
      frac: feverTimer / feverDuration(), // [v2.0.0]
      caption: feverTimer.toFixed(1),
      expiring: bonusExpiring("fever") // [v1.8.3]
    });
  const mult = comboMultiplier();
  if (mult > 1)
    list.push({
      kind: "combo",
      color: "#ffd60a",
      // anello = monete verso il moltiplicatore successivo (pieno al massimo)
      frac: mult >= CONFIG.comboMax ? 1 : (streak % comboStepNow()) / comboStepNow(),
      caption: String(streak),
      mult
    });
  if (shield) list.push({ kind: "shield", color: powerColor("shield"), frac: 1, pulse: true });
  else if (exped.aegisT > 0)
    // [v2.2.0] "Egida": lo scudo sta tornando, l'anello si riempie
    list.push({
      kind: "shield",
      color: "rgba(76, 201, 240, 0.45)",
      frac: 1 - exped.aegisT / CONFIG.expAegisTime,
      caption: exped.aegisT.toFixed(0)
    });
  if (magnetTimer > 0)
    list.push({
      kind: "magnet",
      color: powerColor("magnet"),
      frac: magnetTimer / magnetDuration(),
      caption: magnetTimer.toFixed(1),
      expiring: bonusExpiring("magnet") // [v1.8.3]
    });
  if (slowTimer > 0)
    list.push({
      kind: "slow",
      color: powerColor("slow"),
      frac: slowTimer / slowDuration(),
      caption: slowTimer.toFixed(1),
      expiring: bonusExpiring("slow") // [v1.8.3]
    });
  // [v1.9.2] Dash: anello pieno e scritta quando è pronto, anello che si riempie durante il recupero
  if (dashOn()) {
    const ready = dash.t <= 0 && dash.cd <= 0;
    list.push({
      kind: "dash",
      color: ready ? NEON.cyan : "rgba(76, 201, 240, 0.45)",
      frac: dash.t > 0 ? 0 : 1 - dash.cd / CONFIG.dashCooldown,
      caption: ready ? t("dash") : dash.cd.toFixed(1)
    });
  }
  if (!soundOn) list.push({ kind: "muted", color: "rgba(255, 255, 255, 0.7)", frac: 0 });
  return list;
}
// [v1.8.3] triangolo di pericolo con punto esclamativo: accompagna sempre il testo degli avvisi vitali
function drawDangerIcon(cx, cy, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx + 11, cy + 9);
  ctx.lineTo(cx - 11, cy + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#10002b";
  ctx.fillRect(cx - 1.5, cy - 4, 3, 7);
  ctx.fillRect(cx - 1.5, cy + 4.5, 3, 3);
  ctx.restore();
}
function drawHudIcons() {
  const r = 13;
  const y = 52;
  let x = 10 + r + 2;
  ctx.save();
  ctx.textAlign = "center";
  for (const ic of hudIcons()) {
    ctx.fillStyle = settings.contrast ? "#000" : "rgba(16, 0, 43, 0.75)";
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = ic.pulse ? 0.6 + 0.4 * Math.sin(gameTime * 6) : 1;
    // [v1.8.3] bonus in scadenza: anello bianco che lampeggia (fisso con "movimento ridotto")
    const blinkOn = ic.expiring && (REDUCED || Math.sin(gameTime * 16) > 0);
    hudRing(x, y, r + 2, ic.frac, blinkOn ? "#ffffff" : ic.color);
    ctx.globalAlpha = 1;
    if (ic.kind === "shield" || ic.kind === "magnet" || ic.kind === "slow") {
      drawPowerIcon(ctx, ic.kind, x, y, r * 1.05);
    } else if (ic.kind === "fever") {
      drawBolt(ctx, x, y, r * 0.85, ic.color);
    } else if (ic.kind === "combo") {
      ctx.font = uiFont(13);
      ctx.fillStyle = ic.color;
      ctx.fillText("x" + ic.mult, x, y + 5);
    } else if (ic.kind === "dash") {
      // [v1.9.2] doppia freccia ">>" nella direzione dell'ultimo movimento
      ctx.strokeStyle = ic.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const o of [-4, 3]) {
        const d = dash.face;
        ctx.moveTo(x + (o - 3) * d, y - 6);
        ctx.lineTo(x + (o + 3) * d, y);
        ctx.lineTo(x + (o - 3) * d, y + 6);
      }
      ctx.stroke();
    } else if (ic.kind === "muted") {
      // altoparlante barrato
      ctx.fillStyle = ic.color;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 3);
      ctx.lineTo(x - 3, y - 3);
      ctx.lineTo(x + 2, y - 8);
      ctx.lineTo(x + 2, y + 8);
      ctx.lineTo(x - 3, y + 3);
      ctx.lineTo(x - 7, y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 8);
      ctx.lineTo(x + 8, y - 8);
      ctx.stroke();
    }
    if (ic.caption) {
      ctx.font = uiFont(11);
      hudText(ic.caption, x, y + r + 15, ic.expiring ? "#ffffff" : ic.color); // [v1.8.3]
    }
    x += r * 2 + 12;
  }
  ctx.restore();
}
