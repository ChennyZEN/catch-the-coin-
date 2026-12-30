/* Catch the Coin - [v2.0.0] disegno del Re dei Pipistrelli, dell'arena e della corruzione
   Script classico (non modulo ES). Solo grafica: nessuna regola, nessun numero casuale del seme
   (qui si usa Math.random, che non tocca la Daily né la Spedizione).
   Accessibilità: con "Effetti del boss: ridotti", movimento ridotto o qualità bassa
   niente lampi dei fulmini, niente strappi dello schermo e corruzione leggera. */

const IMG_BOSS = loadImage("Assets/boss_king.png");
const IMG_GUARD = loadImage("Assets/boss_sentinel.png"); // [v2.2.0] la Sentinella
function bossFxFull() {
  return settings.bossFx && !REDUCED && !lowFx;
}

// ---- ARENA: castello gotico visto da fuori, fulmini continui ----
// la pioggia ha un generatore suo, fisso: al caricamento non consuma Math.random,
// così le altre modalità (e i loro effetti) restano identiche alla v1.9.4
const CASTLE_RAIN = (() => {
  const r = mulberry32(0xb055);
  return Array.from({ length: 60 }, () => ({
    x: r() * 520,
    y: r() * 640,
    s: 620 + r() * 260,
    l: 12 + r() * 14
  }));
})();
const CASTLE_WINDOWS = [
  [96, 330],
  [118, 300],
  [210, 250],
  [240, 214],
  [270, 250],
  [356, 300],
  [380, 330],
  [180, 360],
  [300, 360],
  [240, 320]
];
let castleSky = null;
let castleCache = null; // sagoma del castello disegnata una volta sola (se il canvas lo permette)
const bolts = []; // fulmini a schermo: { pts, life, max, big }
let boltTimer = 0,
  lastBoltTime = 0,
  skyFlash = 0;
function castleShape(c) {
  // rupe
  c.fillStyle = "#07030c";
  c.beginPath();
  c.moveTo(0, 520);
  c.lineTo(60, 470);
  c.lineTo(140, 455);
  c.lineTo(240, 440);
  c.lineTo(340, 455);
  c.lineTo(420, 470);
  c.lineTo(480, 505);
  c.lineTo(480, 640);
  c.lineTo(0, 640);
  c.closePath();
  c.fill();
  c.fillStyle = "#0d0616";
  const tower = (x, w, top, spire) => {
    c.fillRect(x, top, w, 470 - top);
    // merli
    for (let mx = x; mx < x + w; mx += 8) c.fillRect(mx, top - 6, 5, 6);
    if (spire) {
      c.beginPath();
      c.moveTo(x - 4, top - 6);
      c.lineTo(x + w / 2, top - spire);
      c.lineTo(x + w + 4, top - 6);
      c.closePath();
      c.fill();
    }
  };
  // mura
  c.fillRect(70, 350, 340, 120);
  for (let mx = 70; mx < 410; mx += 12) c.fillRect(mx, 342, 7, 8);
  tower(80, 50, 290, 70);
  tower(350, 50, 290, 70);
  tower(170, 40, 230, 60);
  tower(270, 40, 230, 60);
  tower(215, 50, 170, 110); // mastio centrale
  // portone ad arco
  c.fillStyle = "#020104";
  c.beginPath();
  c.moveTo(222, 470);
  c.lineTo(222, 420);
  c.quadraticCurveTo(240, 392, 258, 420);
  c.lineTo(258, 470);
  c.closePath();
  c.fill();
}
function drawCastle(alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (!castleSky) {
    castleSky = ctx.createLinearGradient(0, 0, 0, FIELD_H);
    castleSky.addColorStop(0, "#05010a");
    castleSky.addColorStop(0.5, "#160620");
    castleSky.addColorStop(0.8, "#2a0812");
    castleSky.addColorStop(1, "#0a0206");
  }
  ctx.fillStyle = castleSky;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  const corrupt = boss.corrupt || 0;
  const full = bossFxFull();
  // luna velata
  ctx.fillStyle = corrupt > 0.5 ? "#c9383f" : "#d8cfd8";
  ctx.globalAlpha = alpha * 0.85;
  ctx.beginPath();
  ctx.arc(372, 96, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = "#12051c";
  ctx.fillRect(300, 92, 150, 10);
  ctx.fillRect(330, 110, 120, 7);
  ctx.globalAlpha = alpha;

  // fulmini (dietro il castello): sempre qualcuno a schermo
  updateBolts();
  for (const b of bolts) drawBolt2(b, alpha);
  if (skyFlash > 0 && full) {
    ctx.fillStyle = "rgba(200, 180, 255, " + skyFlash * 0.14 + ")";
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  }

  // castello
  if (castleCache === null) {
    castleCache = false;
    try {
      const cv = document.createElement("canvas");
      if (cv.getContext) {
        cv.width = FIELD_W;
        cv.height = FIELD_H;
        const c2 = cv.getContext("2d");
        if (c2 && typeof c2.fillRect === "function") {
          castleShape(c2);
          castleCache = cv;
        }
      }
    } catch (e) {
      castleCache = false;
    }
  }
  if (castleCache) ctx.drawImage(castleCache, 0, 0, FIELD_W, FIELD_H);
  else castleShape(ctx);
  // finestre accese (rosse nella fase 2), un po' tremolanti
  for (let i = 0; i < CASTLE_WINDOWS.length; i++) {
    const [wx, wy] = CASTLE_WINDOWS[i];
    const fl = 0.65 + 0.35 * Math.abs(Math.sin(gameTime * 2.1 + i * 1.7));
    ctx.fillStyle =
      corrupt > 0.5 ? "rgba(255, 30, 50, " + fl + ")" : "rgba(255, 170, 60, " + fl + ")";
    ctx.beginPath();
    ctx.moveTo(wx - 4, wy + 10);
    ctx.lineTo(wx - 4, wy);
    ctx.quadraticCurveTo(wx, wy - 7, wx + 4, wy);
    ctx.lineTo(wx + 4, wy + 10);
    ctx.closePath();
    ctx.fill();
  }
  // pioggia
  ctx.strokeStyle = "rgba(170, 160, 220, 0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const r of CASTLE_RAIN) {
    const y = (r.y + gameTime * r.s) % (FIELD_H + 30);
    const x = (r.x - gameTime * 60) % 520;
    const xx = x < -20 ? x + 520 : x;
    ctx.moveTo(xx, y);
    ctx.lineTo(xx - 4, y + r.l);
  }
  ctx.stroke();
  // nebbia rossa in basso
  ctx.fillStyle = "rgba(120, 0, 20, " + (0.12 + corrupt * 0.12) + ")";
  ctx.fillRect(0, FIELD_H - 120, FIELD_W, 120);
  ctx.restore();
}
function newBolt(big) {
  const x0 = 20 + Math.random() * (FIELD_W - 40);
  const pts = [[x0, -10]];
  let x = x0,
    y = -10;
  const end = big ? 300 + Math.random() * 160 : 120 + Math.random() * 160;
  while (y < end) {
    y += 18 + Math.random() * 26;
    x += (Math.random() - 0.5) * 50;
    pts.push([x, y]);
  }
  const branch = [];
  if (pts.length > 3) {
    let [bx, by] = pts[2 + Math.floor(Math.random() * (pts.length - 3))];
    branch.push([bx, by]);
    for (let i = 0; i < 3; i++) {
      bx += (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 20);
      by += 16 + Math.random() * 18;
      branch.push([bx, by]);
    }
  }
  const life = big ? 0.32 : 0.55 + Math.random() * 0.5;
  return { pts, branch, life, max: life, big };
}
// i fulmini avanzano con l'orologio del gioco (fermi in pausa); con effetti ridotti cambiano piano
function updateBolts() {
  const dt = Math.max(0, Math.min(0.1, gameTime - lastBoltTime));
  lastBoltTime = gameTime;
  const full = bossFxFull();
  for (const b of bolts) b.life -= full ? dt : dt * 0.35;
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].life <= 0) bolts.splice(i, 1);
  skyFlash = Math.max(0, skyFlash - dt * 3);
  boltTimer -= dt;
  if (bolts.length < 2 || boltTimer <= 0) {
    // fulmine grande al massimo una volta ogni ~1,4 s (niente lampeggi rapidi)
    const big = full && boltTimer <= 0;
    bolts.push(newBolt(big));
    if (big) {
      skyFlash = 1;
      boltTimer = 1.4 + Math.random() * 2.2;
      if (state === "playing" && Math.random() < 0.5) SFX.thunder();
    } else if (boltTimer <= 0) boltTimer = 1.4 + Math.random() * 2.2;
  }
}
function drawBolt2(b, alpha) {
  const a = Math.max(0, b.life / b.max);
  const flick = bossFxFull() ? 0.6 + 0.4 * Math.abs(Math.sin(gameTime * 40 + b.pts[0][0])) : 0.8;
  ctx.save();
  ctx.globalAlpha = alpha * a * flick * (b.big ? 1 : 0.55);
  ctx.strokeStyle = boss.corrupt > 0.5 ? "#ff6b7a" : "#e8dcff";
  ctx.lineWidth = b.big ? 3 : 1.6;
  if (!lowFx) {
    ctx.shadowColor = boss.corrupt > 0.5 ? "#ff1a40" : "#9d7bff";
    ctx.shadowBlur = (b.big ? 18 : 8) * view.s * view.dpr;
  }
  ctx.beginPath();
  b.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (b.branch.length) {
    b.branch.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  }
  ctx.stroke();
  ctx.restore();
}

// ---- IL RE DEI PIPISTRELLI ----
// aura nera: ciuffi di fumo scuro che girano attorno al corpo, con un bordo rosso
function drawBossAura(cx, cy, w, h, strength) {
  if (lowFx) return;
  ctx.save();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + gameTime * (0.6 + (i % 3) * 0.15);
    const rr = 0.42 + 0.08 * Math.sin(gameTime * 2 + i);
    const x = cx + Math.cos(a) * w * rr;
    const y = cy + Math.sin(a) * h * rr * 0.8;
    const r = 18 + 10 * Math.sin(gameTime * 3 + i * 2);
    ctx.globalAlpha = 0.28 * strength;
    ctx.fillStyle = i % 4 === 0 ? "#3a0014" : "#000000";
    ctx.beginPath();
    ctx.arc(x, y, Math.max(6, r), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawBossSprite(c, img, cx, cy, w, h, flap) {
  c.save();
  c.translate(cx, cy);
  c.scale(1, flap);
  if (img.loaded) c.drawImage(img, -w / 2, -h / 2, w, h);
  else {
    c.fillStyle = "#000";
    c.fillRect(-w / 2, -h / 3, w, (h * 2) / 3);
  }
  c.restore();
}
function drawBoss() {
  if (!boss.on) return;
  const cx = boss.x;
  const cy = boss.y + boss.diveY;
  const guard = bossIsGuard(); // [v2.2.0] stesso disegno del Re, senza aura nera e con il bordo azzurro
  const img = guard ? IMG_GUARD : IMG_BOSS;
  const w = guard ? GUARD_W : BOSS_W,
    h = guard ? GUARD_H : BOSS_H;
  const tired = boss.step === "window";
  const flap = REDUCED
    ? 1
    : 1 - (tired ? 0.03 : 0.08) * Math.abs(Math.sin(gameTime * (tired ? 3 : 7)));
  const dying = boss.step === "dying";
  ctx.save();
  if (dying) ctx.globalAlpha = Math.max(0, boss.t / (guard ? CONFIG.guardDeath : CONFIG.bossDeath));
  if (!guard) drawBossAura(cx, cy, w, h, 1 + boss.corrupt * 0.5);
  // bordo rosso: il corpo nero resta leggibile sullo sfondo scuro
  if (!lowFx) {
    ctx.shadowColor = boss.hurt > 0 ? "#ffffff" : guard ? "#4cc9f0" : "#b0001e";
    ctx.shadowBlur = (boss.hurt > 0 ? 26 : 16) * view.s * view.dpr;
  }
  // fase 2: immagini fantasma rosse e azzurre spostate (corruzione)
  if (boss.corrupt > 0 && bossFxFull() && !dying) {
    const j = 3 + 4 * boss.corrupt * Math.abs(Math.sin(gameTime * 13));
    ctx.globalAlpha = 0.35;
    ctx.globalCompositeOperation = "lighter";
    drawBossSprite(ctx, IMG_BOSS, cx - j, cy, w, h, flap);
    drawBossSprite(ctx, IMG_BOSS, cx + j, cy + 1, w, h, flap);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = dying ? Math.max(0, boss.t / CONFIG.bossDeath) : 1;
  }
  drawBossSprite(ctx, img, cx, cy, w, h, flap);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  // lampo bianco quando una moneta lo colpisce
  if (boss.hurt > 0) {
    ctx.globalAlpha = Math.min(0.6, boss.hurt * 2.4);
    ctx.globalCompositeOperation = "lighter";
    drawBossSprite(ctx, img, cx, cy, w, h, flap);
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.restore();
  // finestra sicura: stelline dorate che girano sulla testa (è il momento di colpirlo)
  if (tired) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = gameTime * 4 + (i * Math.PI * 2) / 3;
      drawGlint(cx + Math.cos(a) * 46, cy - h * 0.48 + Math.sin(a) * 10, 7);
    }
    ctx.restore();
  }
}
// avvisi degli attacchi (sopra il buio del patto dell'ombra: si vedono sempre)
function drawBossWarnings() {
  if (!boss.on) return;
  if (boss.attack === "dive" && (boss.step === "warn" || boss.step === "dive")) {
    const half = (BOSS_W * CONFIG.bossDiveHitbox) / 2 + 4;
    const x0 = boss.diveX - half;
    const on = boss.step === "dive" || REDUCED || Math.sin(gameTime * 14) > -0.3;
    ctx.save();
    ctx.fillStyle = "rgba(255, 23, 68, " + (boss.step === "dive" ? 0.1 : on ? 0.22 : 0.12) + ")";
    ctx.fillRect(x0, 0, half * 2, FIELD_H);
    // bordi a strisce: la colonna si riconosce anche senza colori
    ctx.strokeStyle = "rgba(255, 77, 109, 0.9)";
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = REDUCED ? 0 : -gameTime * 60;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, FIELD_H);
    ctx.moveTo(x0 + half * 2, 0);
    ctx.lineTo(x0 + half * 2, FIELD_H);
    ctx.stroke();
    ctx.setLineDash([]);
    if (boss.step === "warn") {
      for (const y of [360, 470, 580]) drawDangerIcon(boss.diveX, y, "#ff4d6d");
      // freccia verso il basso
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.moveTo(boss.diveX - 16, 290);
      ctx.lineTo(boss.diveX + 16, 290);
      ctx.lineTo(boss.diveX, 318);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
// scritte e barra della resistenza in alto (al posto dello stage)
function bossLabel() {
  if (!boss.on) return "";
  if (boss.step === "warn" || (boss.step === "volley" && wavePending))
    return t(
      boss.attack === "dive"
        ? "batk_dive"
        : boss.attack === "swarm"
          ? bossIsGuard()
            ? "batk_hops" // [v2.2.0]
            : "batk_swarm"
          : "batk_volley"
    );
  if (boss.step === "window") return t(bossIsGuard() ? "batk_chase" : "batk_window");
  return "";
}
function drawBossHud() {
  if (!boss.on) return;
  const x = 150,
    w = 180,
    y = 31,
    hb = 10;
  const frac = boss.max ? boss.hp / boss.max : 0;
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = uiFont(13);
  hudText(
    bossGlitchText(t(bossIsGuard() ? "guard_hud" : "boss_hud")), // [v2.0.1] nome corto: in alto c'è poco spazio fra punti e velocità
    FIELD_W / 2,
    24,
    boss.phase === 2 ? "#ff4d6d" : "#ffffff"
  );
  ctx.fillStyle = settings.contrast ? "#000" : "rgba(16, 0, 43, 0.85)";
  ctx.fillRect(x - 2, y - 2, w + 4, hb + 4);
  ctx.fillStyle = boss.phase === 2 ? "#ff1744" : bossIsGuard() ? NEON.cyan : "#9d4edd";
  ctx.fillRect(x, y, w * frac, hb);
  // tacca del 25%: dove inizia la fase 2
  if (!bossIsGuard()) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + w * CONFIG.bossPhase2 - 1, y - 3, 2, hb + 6);
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, hb + 1);
  ctx.restore();
  // avviso dell'attacco: icona + testo (il colore non è l'unico segnale)
  const label = bossLabel();
  if (label) {
    const danger = boss.step !== "window";
    const blink = REDUCED || Math.sin(gameTime * 14) > 0 || !danger;
    if (blink) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.font = uiFont(18);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#10002b";
      ctx.strokeText(label, FIELD_W / 2, 258);
      ctx.fillStyle = danger ? "#ff4d6d" : NEON.gold;
      ctx.fillText(label, FIELD_W / 2, 258);
      const mw = ctx.measureText(label).width;
      if (danger) drawDangerIcon(FIELD_W / 2 - mw / 2 - 18, 252, "#ff4d6d");
      else drawPowerCoinIcon(FIELD_W / 2 - mw / 2 - 16, 252);
      ctx.restore();
    }
  }
  // mini-tutorial: una riga di spiegazione sotto l'avviso
  if (boss.hint && boss.hintT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, boss.hintT);
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.font = uiFont(14);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#10002b";
    ctx.strokeText(boss.hint, FIELD_W / 2, 284);
    ctx.fillStyle = "#7df9ff";
    ctx.fillText(boss.hint, FIELD_W / 2, 284);
    ctx.restore();
  }
}
function drawPowerCoinIcon(cx, cy) {
  if (IMG.coin.loaded) ctx.drawImage(IMG.coin, cx - 9, cy - 9, 18, 18);
  else {
    ctx.fillStyle = NEON.gold;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- CORRUZIONE DELLA FASE 2 (sotto il 25%) ----
const GLITCH_CHARS = "#%&@$?!/\\<>01";
// testo dell'interfaccia che ogni tanto si "rompe" (solo per un attimo, poi torna leggibile)
function bossGlitchText(s) {
  if (!boss.on || boss.corrupt <= 0 || !(boss.glitchVis > 0) || !bossFxFull()) return s;
  let out = "";
  for (const ch of s)
    out +=
      ch !== " " && Math.random() < 0.3
        ? GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)]
        : ch;
  return out;
}
// monete corrotte: due "ombre" rossa e azzurra spostate, la forma resta quella della moneta
function drawCoinGhost(it) {
  if (it.bad || it.power || it.delay > 0) return;
  const j = 2 + 3 * Math.abs(Math.sin(gameTime * 9 + it.phase));
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "#ff1744";
  ctx.beginPath();
  ctx.arc(it.x + it.size / 2 - j, it.y + it.size / 2, it.size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#00e5ff";
  ctx.beginPath();
  ctx.arc(it.x + it.size / 2 + j, it.y + it.size / 2, it.size * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
function bossCorrupting() {
  return boss.on && boss.corrupt > 0;
}
// sopra la scena: velo rosso, righe, blocchi di "rumore" e strappi orizzontali dello schermo
function drawCorruption() {
  if (!bossCorrupting()) return;
  const c = boss.corrupt;
  boss.glitchVis = Math.max(0, (boss.glitchVis || 0) - 1 / 60);
  ctx.save();
  ctx.fillStyle = "rgba(90, 0, 20, " + 0.12 * c + ")";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  if (!bossFxFull()) {
    ctx.restore();
    return; // effetti ridotti: solo il velo rosso fisso
  }
  // righe orizzontali
  ctx.fillStyle = "rgba(0, 0, 0, " + 0.12 * c + ")";
  for (let y = (gameTime * 40) % 4; y < FIELD_H; y += 4) ctx.fillRect(0, y, FIELD_W, 1);
  // ogni tanto (o insieme alla musica) blocchi di rumore e strappi
  const burstOn = boss.glitchVis > 0 || Math.random() < 0.015 * c;
  if (burstOn) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? "rgba(255, 23, 68, 0.35)" : "rgba(0, 229, 255, 0.25)";
      ctx.fillRect(
        Math.random() * FIELD_W,
        Math.random() * FIELD_H,
        20 + Math.random() * 80,
        3 + Math.random() * 8
      );
    }
    try {
      // strappo: una fascia dello schermo spostata di lato (copia del canvas su sé stesso)
      const d = view.dpr * view.s;
      const sy = Math.floor((view.oy + Math.random() * FIELD_H) * view.dpr);
      const sh = Math.floor((8 + Math.random() * 26) * d);
      const dx = (Math.random() - 0.5) * 24 * d;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (canvas.width > 0 && sh > 0 && sy + sh < canvas.height)
        ctx.drawImage(canvas, 0, sy, canvas.width, sh, dx, sy, canvas.width, sh);
    } catch (e) {}
  }
  ctx.restore();
}
