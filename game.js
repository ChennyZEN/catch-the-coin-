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
      frac: feverTimer / CONFIG.feverTime,
      caption: feverTimer.toFixed(1),
      expiring: bonusExpiring("fever") // [v1.8.3]
    });
  const mult = comboMultiplier();
  if (mult > 1)
    list.push({
      kind: "combo",
      color: "#ffd60a",
      // anello = monete verso il moltiplicatore successivo (pieno al massimo)
      frac: mult >= CONFIG.comboMax ? 1 : (streak % CONFIG.comboStep) / CONFIG.comboStep,
      caption: String(streak),
      mult
    });
  if (shield) list.push({ kind: "shield", color: powerColor("shield"), frac: 1, pulse: true });
  if (magnetTimer > 0)
    list.push({
      kind: "magnet",
      color: powerColor("magnet"),
      frac: magnetTimer / CONFIG.magnetTime,
      caption: magnetTimer.toFixed(1),
      expiring: bonusExpiring("magnet") // [v1.8.3]
    });
  if (slowTimer > 0)
    list.push({
      kind: "slow",
      color: powerColor("slow"),
      frac: slowTimer / CONFIG.slowTime,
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

function drawScene() {
  drawBackground();
  if (settings.contrast) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)"; // [v1.7.2] "Alto contrasto": sfondo più scuro
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  ctx.save();
  const sm = shakeMul(); // [v1.7.2] impostazione "Scuotimento"
  if (sm > 0 && punch > 0) {
    const z = 1 + punch * 0.05 * sm;
    ctx.translate(FIELD_W / 2, FIELD_H / 2);
    ctx.scale(z, z);
    ctx.translate(-FIELD_W / 2, -FIELD_H / 2);
  }
  if (shake > 0 && sm > 0) {
    ctx.translate((Math.random() - 0.5) * shake * 2 * sm, (Math.random() - 0.5) * shake * 2 * sm);
  }

  drawWind();

  if (wavePending && mode !== "zen") {
    const colW = FIELD_W / CONFIG.waveColumns;
    const cx = waveGap * colW + colW / 2;
    const bob = REDUCED ? 0 : Math.sin(gameTime * 10) * 4; // [v1.8.3] fermo con "movimento ridotto"
    // [v1.8.3] con le icone dell'HUD la freccia del varco scende sotto di loro: non viene mai coperta
    const ay = hudIcons().length ? 92 : 60;
    ctx.fillStyle = "rgba(76, 201, 240, 0.12)";
    ctx.fillRect(waveGap * colW, 0, colW, FIELD_H);
    ctx.fillStyle = "rgba(76, 201, 240, 0.85)";
    ctx.beginPath();
    ctx.moveTo(cx - 14, ay + bob);
    ctx.lineTo(cx + 14, ay + bob);
    ctx.lineTo(cx, ay + 24 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // [v1.8.3] scintille e anelli sotto i pipistrelli: il feedback non copre mai una traiettoria
  // anelli degli sfiori
  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.max);
    ctx.strokeStyle = "#7df9ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  for (const it of items) drawItem(it);
  if (settings.aids) drawGroundMarks(); // [v1.8.0]

  const flicker = invuln > 0 && Math.sin(gameTime * 40) < 0;
  if (!playerHidden && !flicker) {
    const breathe = Math.sin(gameTime * 3) * 0.025;
    const sx = 1 - breathe * 0.5 - player.pop * 0.08;
    const sy = 1 + breathe + player.pop * 0.15;
    const skinId = currentSkin().id;
    const neonSkin = skinId === "neon" || skinId === "rainbow"; // [v1.9.2] la skin Neon ha un alone (non con effetti ridotti)
    if (skinId === "neon") neonGlow(dash.t > 0 ? NEON.cyan : NEON.pink, 10);
    else if (neonSkin) neonGlow(RAINBOW[rainbowIndex()], 10); // [v1.9.3] alone del colore attuale
    drawSpriteFx(
      skinImg(),
      player.x,
      player.y - (player.h * (sy - 1)) / 2,
      player.w,
      player.h,
      "#4cc9f0",
      sx,
      sy,
      player.lean
    );
    if (neonSkin) neonGlowOff();
  }
  if (!playerHidden && shield) {
    ctx.strokeStyle = "rgba(76, 201, 240, " + (0.6 + 0.4 * Math.sin(gameTime * 6)) + ")";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x + player.w / 2, player.y + player.h / 2, player.w * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (shards.length) drawShards();

  if (nightAmt > 0.02) drawNight();

  // [v1.8.3] scritte "+N": restano leggibili sopra la notte, ma diventano trasparenti
  // quando passano sopra un pipistrello, così la sua traiettoria si vede sempre
  ctx.font = uiFont(18);
  ctx.textAlign = "center";
  for (const tx of popups) {
    const a = Math.max(0, tx.life / tx.max);
    ctx.globalAlpha = popupOverBat(tx) ? a * 0.3 : a;
    ctx.fillStyle = tx.color;
    ctx.fillText(tx.text, tx.x, tx.y);
  }
  ctx.globalAlpha = 1;

  if (DEBUG) {
    ctx.lineWidth = 1;
    const pb = box(player.x, player.y, player.w, player.h, CONFIG.playerHitbox);
    ctx.strokeStyle = "#00ff88";
    ctx.strokeRect(pb.x, pb.y, pb.w, pb.h);
    ctx.strokeStyle = "rgba(125, 249, 255, 0.5)";
    ctx.strokeRect(pb.x - CONFIG.grazeDist, pb.y, pb.w + CONFIG.grazeDist * 2, pb.h); // zona di sfioro
    for (const it of items) {
      const b = box(it.x, it.y, it.size, it.size, it.bad ? batHitboxNow() : CONFIG.coinHitbox);
      ctx.strokeStyle = it.bad ? "#ff0044" : "#00ffff";
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
  }
  ctx.restore();

  drawFeverUI();

  // HUD (non trema)
  ctx.font = uiFont(20);
  ctx.textAlign = "left";
  neonGlow(NEON.gold, 8); // [v1.9.0] punteggio con un leggero bagliore
  // [v1.9.1] in Allenamento al posto dei punti c'è il nome della sessione
  if (mode === "practice") hudText(t("practice"), 10, 27, NEON.cyan);
  else hudText(t("points") + ": " + Math.round(displayScore), 10, 27, NEON.gold);
  neonGlowOff();
  ctx.textAlign = "right";
  hudText(
    t("speed") + ": x" + (currentPlayerSpeed() / CONFIG.playerSpeed).toFixed(1),
    FIELD_W - 10,
    27,
    "#4cc9f0"
  );
  if (mode === "practice") {
    // [v1.9.1] ripetizioni superate e Perfect Dodge della sessione, sotto lo stage (a destra c'è la pausa)
    ctx.textAlign = "center";
    ctx.font = uiFont(13);
    hudText(t("pr_clears") + " " + practice.clears + " · PD " + practice.perfect, FIELD_W / 2, 46, "#ffffff");
  }

  // [v1.8.3] stage sempre visibile: al centro in Classic e Daily, sotto il tempo nelle modalità a tempo
  {
    const timed = mode === "time" || mode === "zen";
    ctx.textAlign = "center";
    ctx.font = timed ? uiFont(12) : uiFont(16);
    hudText(t("stage") + " " + (stage + 1), FIELD_W / 2, timed ? 44 : 26, "#ffffff");
  }

  if (mode === "time" || mode === "zen") {
    const sec = Math.ceil(timeLeft);
    const urgent = mode === "time" && sec <= 10 && Math.sin(gameTime * 10) > 0;
    ctx.textAlign = "center";
    ctx.font = uiFont(22);
    hudText(
      t("time") + " " + Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"),
      FIELD_W / 2,
      27,
      urgent ? "#ff4d6d" : "#ffffff"
    );
  }

  // [v1.7.2] Frenesia, combo, power-up e muto come icone con timer circolare
  drawHudIcons();

  ctx.font = uiFont(14);
  ctx.textAlign = "left";
  let ly = 100;
  const line = (text, color) => {
    ctx.fillStyle = color;
    ctx.fillText(text, 10, ly);
    ly += 18;
  };
  if (DEBUG) {
    ctx.font = "12px monospace";
    line(
      "mode " +
        mode +
        "  stage " +
        (stage + 1) +
        "  coins " +
        coinsCaught +
        "  items " +
        items.length,
      "#fff"
    );
    line("frame " + frameAvg.toFixed(1) + " ms  lowFx " + lowFx, "#fff");
    line(
      "fever " + feverMeter.toFixed(2) + "  graze " + run.grazes + "  chain " + grazeChain,
      "#fff"
    );
    line(
      "bad " +
        effBadChance().toFixed(2) +
        "  spawn " +
        currentSpawnInterval().toFixed(2) +
        "s  fall " +
        Math.round(currentFall()),
      "#fff"
    );
    line(
      "pattern " +
        (wavePlan ? wavePlan.id : "-") +
        "  wind " +
        windState +
        " " +
        Math.round(windCur),
      "#fff"
    );
  }

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = uiFont(15);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#10002b";
  const toastY = hudIcons().length ? 104 : 64; // [v1.7.2] sotto le icone dell'HUD
  // [v1.8.3] priorità: con un avviso vitale in corso i messaggi informativi aspettano il loro turno
  (dangerAlert() ? [] : toasts.slice(0, 2)).forEach((ts, i) => {
    const y = toastY + i * 22;
    ctx.globalAlpha = Math.min(1, ts.life);
    ctx.strokeText(ts.text, FIELD_W / 2, y);
    ctx.fillStyle = ts.color || "#ffd60a"; // [v1.7.2] i suggerimenti hanno un colore proprio
    ctx.fillText(ts.text, FIELD_W / 2, y);
  });
  ctx.globalAlpha = 1;

  if (slowTimer > 0 || slowCur < 0.98) {
    ctx.fillStyle =
      "rgba(157, 78, 221, " +
      0.1 * (1 - (slowCur - CONFIG.slowFactor) / (1 - CONFIG.slowFactor)) +
      ")";
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  if (flash > 0) {
    ctx.fillStyle = "rgba(247, 37, 133, " + flash * (REDUCED ? 0.2 : 0.45) + ")";
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  // scritta FEVER! [audit] a y=300: non si sovrappone più al nome dell'ondata (y=232)
  if (feverFlash > 0) {
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.globalAlpha = Math.min(1, feverFlash / 0.4);
    ctx.font = uiFont(44); // [v1.8.0] era 56px
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(t("fever_banner"), FIELD_W / 2, FEVER_BANNER_Y);
    neonGlow(NEON.pink, 16); // [v1.9.0]
    ctx.fillStyle = NEON.gold;
    ctx.fillText(t("fever_banner"), FIELD_W / 2, FEVER_BANNER_Y);
    neonGlowOff();
    ctx.globalAlpha = 1;
  }

  // striscione dello stage con nome dell'ondata
  if (bannerTimer > 0) {
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    // [v1.8.0] striscione più in alto e più piccolo (prima 40px a y=170): il centro resta libero
    ctx.font = uiFont(32);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(bannerText, FIELD_W / 2, 146);
    neonGlow(NEON.pink, 12); // [v1.9.0] bagliore solo sul titolo, non sugli avvisi di pericolo
    ctx.fillStyle = NEON.gold;
    ctx.fillText(bannerText, FIELD_W / 2, 146);
    neonGlowOff();
    // [v1.8.3] con "movimento ridotto" l'avviso resta fisso invece di lampeggiare
    if (wavePending && (REDUCED || Math.sin(gameTime * 14) > 0)) {
      const zen = mode === "zen";
      const msg = zen ? t("coin_shower") : t("warning_wave");
      ctx.font = uiFont(19);
      ctx.strokeText(msg, FIELD_W / 2, 176);
      ctx.fillStyle = zen ? "#ffd60a" : "#ff4d6d";
      ctx.fillText(msg, FIELD_W / 2, 176);
      if (!zen) {
        const mw = ctx.measureText(msg).width; // [v1.8.3] icona + testo
        drawDangerIcon(FIELD_W / 2 - mw / 2 - 18, 170, "#ff4d6d");
      }
    }
    if (wavePending && !(mode === "zen") && wavePlan) {
      ctx.font = uiFont(16);
      ctx.lineWidth = 5;
      ctx.strokeText(t("pat_" + wavePlan.id), FIELD_W / 2, 199);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(t("pat_" + wavePlan.id), FIELD_W / 2, 199);
    }
  }

  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  if (state === "countdown") {
    const n = Math.ceil(countdown);
    const frac = countdown - (n - 1);
    ctx.font = uiFont(Math.round(80 + 40 * frac));
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(n, FIELD_W / 2, FIELD_H / 2);
    neonGlow(NEON.cyan, 18); // [v1.9.0]
    ctx.fillStyle = "#fff";
    ctx.fillText(n, FIELD_W / 2, FIELD_H / 2);
    neonGlowOff();
  } else if (goFlash > 0) {
    ctx.globalAlpha = Math.min(1, goFlash / 0.3);
    ctx.font = uiFont(90);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(t("go"), FIELD_W / 2, FIELD_H / 2);
    neonGlow(NEON.pink, 18); // [v1.9.0]
    ctx.fillStyle = NEON.gold;
    ctx.fillText(t("go"), FIELD_W / 2, FIELD_H / 2);
    neonGlowOff();
    ctx.globalAlpha = 1;
  }
}

// [v1.8.0] fuori dal campo: lo scenario continua, più scuro (con qualità bassa un colore pieno)
function drawSurround(inGame) {
  if (view.ox < 1 && view.oy < 1) return;
  const d = view.dpr;
  if (lowFx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0b0019";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  const c = Math.max(view.w / FIELD_W, view.h / FIELD_H);
  ctx.setTransform(
    d * c,
    0,
    0,
    d * c,
    (d * (view.w - FIELD_W * c)) / 2,
    (d * (view.h - FIELD_H * c)) / 2
  );
  if (inGame) drawBackground();
  else drawTheme(0, 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "rgba(6, 0, 18, 0.62)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
function draw() {
  const inGame =
    state === "countdown" || state === "playing" || state === "paused" || state === "dying";
  const d = view.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawSurround(inGame);
  ctx.setTransform(d * view.s, 0, 0, d * view.s, d * view.ox, d * view.oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FIELD_W, FIELD_H);
  ctx.clip();
  if (inGame) drawScene();
  else drawTheme(0, 1); // sotto i menu (prima era lo sfondo CSS del canvas)
  ctx.restore();
  // [v1.9.2] pulsante DASH: attenuato durante lo scatto e il recupero (cambia classe solo se serve)
  const cooling = !(dash.t <= 0 && dash.cd <= 0);
  if (el.dashBtn && cooling !== dashCooling) {
    dashCooling = cooling;
    el.dashBtn.classList.toggle("cooling", cooling);
  }
  if (view.ox >= 1 || view.oy >= 1) {
    // bordo sottile del campo: i limiti del gioco restano chiari
    // [v1.9.0] linea al neon: più visibile, con bagliore verso l'esterno (fuori dal campo)
    ctx.save();
    ctx.strokeStyle = neonOn() ? "rgba(76, 201, 240, 0.7)" : "rgba(76, 201, 240, 0.45)";
    ctx.lineWidth = 2 / view.s;
    neonGlow(NEON.cyan, 6);
    ctx.strokeRect(-1 / view.s, -1 / view.s, FIELD_W + 2 / view.s, FIELD_H + 2 / view.s);
    neonGlowOff();
    ctx.restore();
  }
}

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
