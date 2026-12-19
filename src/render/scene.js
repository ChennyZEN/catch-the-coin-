/* Catch the Coin - disegno della scena
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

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
  drawBoss(); // [v2.0.0] sotto i pipistrelli: le traiettorie restano sempre visibili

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

  const ghosts = bossCorrupting() && bossFxFull(); // [v2.0.0] monete "corrotte" nella fase 2
  for (const it of items) {
    if (ghosts) drawCoinGhost(it);
    drawItem(it);
  }
  if (settings.aids) drawGroundMarks(); // [v1.8.0]

  const flicker = invuln > 0 && Math.sin(gameTime * 40) < 0;
  if (!playerHidden && !flicker) {
    const breathe = Math.sin(gameTime * 3) * 0.025;
    const sx = 1 - breathe * 0.5 - player.pop * 0.08;
    const sy = 1 + breathe + player.pop * 0.15;
    const skin = currentSkin();
    const skinId = skin.id;
    const neonSkin = skinId === "neon" || skinId === "rainbow" || skinId === "king"; // [v1.9.2] la skin Neon ha un alone (non con effetti ridotti)
    if (skinId === "neon") neonGlow(dash.t > 0 ? NEON.cyan : NEON.pink, 10);
    else if (skinId === "king") {
      drawKingAura(); // [v2.0.0] aura nera della skin del Re, con il bordo rosso
      neonGlow("#b0001e", 10);
    } else if (neonSkin) neonGlow(RAINBOW[rainbowIndex()], 10); // [v1.9.3] alone del colore attuale
    // [v2.0.0] la skin del Re è più alta (la corona sta sopra la testa): la hitbox non cambia
    const extra = skin.extraTop ? (player.h * skin.extraTop) / 21 : 0;
    drawSpriteFx(
      skinImg(),
      player.x,
      player.y - (player.h * (sy - 1)) / 2 - extra,
      player.w,
      player.h + extra,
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
  drawBossWarnings(); // [v2.0.0] sopra il buio: gli avvisi del boss si vedono sempre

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
  else hudText(bossGlitchText(t("points") + ": " + Math.round(displayScore)), 10, 27, NEON.gold); // [v2.0.0]
  neonGlowOff();
  ctx.textAlign = "right";
  hudText(
    t("speed") + ": x" + (currentPlayerSpeed() / CONFIG.playerSpeed).toFixed(1),
    FIELD_W - 10,
    27,
    "#4cc9f0"
  );
  if (mode === "practice" && !practice.boss) {
    // [v1.9.1] ripetizioni superate e Perfect Dodge della sessione, sotto lo stage (a destra c'è la pausa)
    ctx.textAlign = "center";
    ctx.font = uiFont(13);
    hudText(t("pr_clears") + " " + practice.clears + " · PD " + practice.perfect, FIELD_W / 2, 46, "#ffffff");
  }

  // [v1.8.3] stage sempre visibile: al centro in Classic e Daily, sotto il tempo nelle modalità a tempo
  if (boss.on) drawBossHud(); // [v2.0.0] nome e resistenza del Re al posto dello stage
  else if (mode === "practice" && practice.boss) {
    // [v2.0.0] conto alla rovescia dell'Allenamento del boss: nessuno stage da mostrare
  } else if (mode === "expedition") {
    // [v2.0.0] settore e stage dentro il settore
    const per = CONFIG.expStagesPerSector;
    ctx.textAlign = "center";
    ctx.font = uiFont(15);
    const sub = exped.phase === "run" ? " · " + ((stage % per) + 1) + "/" + per : "";
    hudText(t("exp_sector") + " " + Math.min(exped.sector + 1, CONFIG.expSectors) + sub, FIELD_W / 2, 26, "#ffffff");
  } else {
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
  // [v2.0.0] col boss in campo i messaggi scendono sotto il Re e la sua barra degli attacchi
  const toastY = boss.on ? 372 : hudIcons().length ? 104 : 64; // [v1.7.2] sotto le icone dell'HUD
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
    // [v2.0.0] col boss in campo lo striscione scende sotto il Re (che occupa la parte alta)
    const bannerY = boss.on ? 330 : 146;
    ctx.font = uiFont(32);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(bannerText, FIELD_W / 2, bannerY);
    neonGlow(NEON.pink, 12); // [v1.9.0] bagliore solo sul titolo, non sugli avvisi di pericolo
    ctx.fillStyle = NEON.gold;
    ctx.fillText(bannerText, FIELD_W / 2, bannerY);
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

  drawCorruption(); // [v2.0.0] fase 2: la corruzione copre anche l'interfaccia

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
  // [v2.0.0] fase 2 del boss: anche il pulsante di pausa (HTML) trema e si arrossa
  const corruptUi = inGame && bossCorrupting() && bossFxFull();
  if (corruptUi !== corruptBody && document.body) {
    corruptBody = corruptUi;
    document.body.classList.toggle("boss-corrupt", corruptUi);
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

let corruptBody = false; // [v2.0.0]
// [v2.0.0] aura della skin del Re: fumo nero attorno al personaggio (spenta con qualità bassa)
function drawKingAura() {
  if (lowFx) return;
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + gameTime * 1.3;
    const r = 9 + 3 * Math.sin(gameTime * 3 + i);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = i % 3 === 0 ? "#3a0014" : "#000";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * player.w * 0.52, cy + Math.sin(a) * player.h * 0.5, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
