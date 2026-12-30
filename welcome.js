/*
  Catch the Coin - [v1.7.2] "Benvenuto a bordo": benvenuto, suggerimenti e Codex
  - al primo avvio 3 schede (saltabili), rivedibili da Come si gioca
  - durante la partita un breve suggerimento la prima volta che compare una cosa nuova
  - Codex: 21 schede che si sbloccano quando le incontri, 2 nuovi obiettivi
    ([v1.9.2] 23 schede: zone Fuoco e Ghiaccio)
  Si carica DOPO game.js, progress.js e options.js e usa le variabili globali di game.js
  (stats, settings, state, toasts, IMG, CONFIG, ACH, I18N, t, onClick, $...).
  game.js lo chiama solo tramite extHook("welcome", ...): se questo file mancasse,
  il gioco funzionerebbe senza benvenuto né Codex.
*/

// ---- SCHEDE DEL CODEX ----
// group: sezione della griglia; hint: suggerimento mostrato in partita la prima volta
const CODEX = [
  { id: "coin", group: "coins" },
  { id: "gold", group: "coins", hint: true },
  { id: "bat", group: "bats" },
  { id: "zig", group: "bats", hint: true },
  { id: "fast", group: "bats", hint: true },
  { id: "shield", group: "power", hint: true },
  { id: "magnet", group: "power", hint: true },
  { id: "slow", group: "power", hint: true },
  { id: "combo", group: "mech", hint: true },
  { id: "graze", group: "mech", hint: true },
  { id: "fever", group: "mech", hint: true },
  { id: "wind", group: "mech", hint: true },
  { id: "wave_wall", group: "waves", hint: "wave" },
  { id: "wave_stairs", group: "waves", hint: "wave" },
  { id: "wave_arrow", group: "waves", hint: "wave" },
  { id: "wave_snake", group: "waves", hint: "wave" },
  { id: "wave_pincer", group: "waves", hint: "wave" },
  { id: "wave_checker", group: "waves", hint: "wave" },
  { id: "biome_0", group: "biomes" },
  { id: "biome_1", group: "biomes", hint: true },
  { id: "biome_2", group: "biomes", hint: true },
  { id: "biome_3", group: "biomes" }, // [v1.9.2] Fuoco (solo scenario: nessun suggerimento)
  { id: "biome_4", group: "biomes" }, // [v1.9.2] Ghiaccio
  // [v2.0.0] Spedizione e Re dei Pipistrelli (si sbloccano solo giocando la Spedizione)
  { id: "exped", group: "exped" },
  { id: "hop", group: "exped", hint: true }, // [v2.2.0] guizzo
  { id: "pact", group: "exped" },
  { id: "guard", group: "exped" }, // [v2.2.0] la Sentinella
  { id: "boss_king", group: "exped" },
  { id: "boss_corrupt", group: "exped" }
];
const CODEX_GROUPS = ["coins", "bats", "power", "mech", "waves", "biomes", "exped"];
const CODEX_BY_ID = {};
CODEX.forEach((e) => (CODEX_BY_ID[e.id] = e));

function codexCount() {
  return CODEX.filter((e) => stats.codex && stats.codex[e.id]).length;
}
// chi giocava già trova sbloccate le schede deducibili dalle statistiche
function seedCodex() {
  if (!stats.codex || typeof stats.codex !== "object") stats.codex = {};
  const c = stats.codex;
  const add = (id) => (c[id] = true);
  const played =
    (stats.best && (stats.best.classic > 0 || stats.best.time > 0)) ||
    Object.keys(stats.daily || {}).length > 0;
  if (stats.coins > 0) add("coin");
  if (stats.games > 0) add("biome_0");
  if (stats.gold > 0) add("gold");
  if (played) add("bat");
  if (played && stats.bestStage >= CONFIG.zigFrom + 1) add("zig");
  if (played && stats.bestStage >= CONFIG.fastFrom + 1) add("fast");
  if (stats.bestStreak >= CONFIG.comboStep) add("combo");
  if (stats.grazes > 0) add("graze");
  if (stats.fevers > 0) add("fever");
  if (stats.bestStage >= 2) add("biome_1");
  if (stats.bestStage >= 3) add("biome_2");
  // [v1.9.2] chi era già arrivato allo stage 4/5 ci passerà dal Fuoco e dal Ghiaccio: le schede
  // si sbloccano quando li vede davvero (lo stage 4 e 5 erano Grotta e Notte fino alla v1.9.1)
}

// ---- SUGGERIMENTI DURANTE LA PARTITA ----
const HINT_GAP = 4; // secondi minimi tra due suggerimenti
let hintQueue = [];
let hintCooldown = 0;
function welcomeSeen(id) {
  const e = CODEX_BY_ID[id];
  if (!e || stats.codex[id]) return;
  stats.codex[id] = true;
  if (e.hint && (state === "playing" || state === "countdown")) hintQueue.push(e);
  checkAch();
}
function welcomeTick(dt) {
  hintCooldown = Math.max(0, hintCooldown - dt);
  // mai sopra lo striscione dello stage o l'avviso di un'ondata
  if (!hintQueue.length || hintCooldown > 0 || bannerTimer > 0 || wavePending) return;
  if (typeof boss !== "undefined" && boss.on) return; // [v2.0.0] durante il boss parla solo il boss
  const e = hintQueue.shift();
  const key = e.hint === "wave" ? "hint_wave" : "hint_" + e.id;
  toasts.push({ text: t(key), life: 3.6, color: "#7df9ff" });
  hintCooldown = HINT_GAP;
}

// ---- DISEGNI DELLE ICONE (canvas piccoli) ----
function iconCtx(canvasEl) {
  if (!canvasEl || typeof canvasEl.getContext !== "function") return null;
  const c = canvasEl.getContext("2d");
  if (!c || typeof c.clearRect !== "function") return null;
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  return c;
}
function drawImg(c, img, x, y, w, h, fallback) {
  if (img && img.loaded) c.drawImage(img, x, y, w, h);
  else {
    c.fillStyle = fallback;
    c.beginPath();
    c.arc(x + w / 2, y + h / 2, w * 0.4, 0, Math.PI * 2);
    c.fill();
  }
}
// mini schemi delle ondate (6 colonne × 3 righe, 1 = pipistrello)
const WAVE_ICONS = {
  wall: ["110111", "000000", "000000"],
  stairs: ["001111", "000111", "100011"],
  arrow: ["001100", "010010", "100001"],
  snake: ["000110", "001100", "011000"],
  pincer: ["100001", "110001", "111001"],
  checker: ["101010", "010101", "101010"]
};
const BIOME_COLORS = ["#3c1361", "#0b1033", "#1b2a3a", "#4a0d0d", "#0b2a4a"]; // [v1.9.2] + Fuoco, Ghiaccio
function drawCodexIcon(canvasEl, id, unlocked) {
  const c = iconCtx(canvasEl);
  if (!c) return;
  const s = canvasEl.width;
  const m = s / 2;
  c.save();
  if (!unlocked) {
    c.fillStyle = "rgba(255, 255, 255, 0.08)";
    c.fillRect(0, 0, s, s);
    c.fillStyle = "rgba(255, 255, 255, 0.55)";
    c.font = uiFont(Math.round(s * 0.55));
    c.textAlign = "center";
    c.fillText("?", m, s * 0.72);
    c.restore();
    return;
  }
  if (id === "coin" || id === "gold") {
    if (id === "gold") {
      c.strokeStyle = "#ffd60a";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(m, m, s * 0.45, 0, Math.PI * 2);
      c.stroke();
    }
    const w = id === "gold" ? s * 0.7 : s * 0.55;
    drawImg(c, IMG.coin, m - w / 2, m - w / 2, w, w, "#ffd60a");
  } else if (id === "guard") {
    c.fillStyle = "#101a33"; // [v2.2.0]
    c.fillRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    drawImg(c, IMG_GUARD, s * 0.1, s * 0.14, s * 0.8, s * 0.73, "#96a4be");
  } else if (id === "bat" || id === "zig" || id === "fast" || id === "hop") {
    if (id !== "bat") {
      c.strokeStyle = batTint(id);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(m, m, s * 0.44, 0, Math.PI * 2);
      c.stroke();
    }
    drawImg(c, id === "hop" ? IMG.darter : IMG.bat, s * 0.2, s * 0.2, s * 0.6, s * 0.6, "#f72585");
  } else if (id === "shield" || id === "magnet" || id === "slow") {
    c.fillStyle = "rgba(16, 0, 43, 0.85)";
    c.beginPath();
    c.arc(m, m, s * 0.42, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = powerColor(id);
    c.stroke();
    drawPowerIcon(c, id, m, m, s * 0.38);
  } else if (id === "combo") {
    c.fillStyle = "#ffd60a";
    c.font = uiFont(Math.round(s * 0.42));
    c.textAlign = "center";
    c.fillText("x2", m, s * 0.66);
  } else if (id === "graze") {
    c.strokeStyle = "#7df9ff";
    c.lineWidth = 2;
    for (const r of [0.15, 0.28, 0.41]) {
      c.beginPath();
      c.arc(m, m, s * r, 0, Math.PI * 2);
      c.stroke();
    }
  } else if (id === "fever") {
    drawBolt(c, m, m, s * 0.42, "#ffb703");
  } else if (id === "wind") {
    c.strokeStyle = "#cfe8ff";
    c.lineWidth = 3;
    c.lineCap = "round";
    for (const y of [0.32, 0.5, 0.68]) {
      c.beginPath();
      c.moveTo(s * 0.18, s * y);
      c.lineTo(s * 0.72, s * y);
      c.lineTo(s * 0.62, s * (y - 0.08));
      c.stroke();
    }
  } else if (id.startsWith("wave_")) {
    const rows = WAVE_ICONS[id.slice(5)] || WAVE_ICONS.wall;
    const cell = s / 7;
    c.fillStyle = "#f72585";
    rows.forEach((row, r) => {
      for (let col = 0; col < 6; col++) {
        if (row[col] !== "1") continue;
        c.beginPath();
        c.arc(cell * (col + 1), s * 0.25 + r * s * 0.25, cell * 0.38, 0, Math.PI * 2);
        c.fill();
      }
    });
  } else if (id === "boss_king" || id === "boss_corrupt") {
    // [v2.0.0] il Re (nella scheda della corruzione con le ombre rossa e azzurra)
    c.fillStyle = id === "boss_corrupt" ? "#2a0812" : "#12051c";
    c.fillRect(s * 0.04, s * 0.04, s * 0.92, s * 0.92);
    if (id === "boss_corrupt") {
      c.globalAlpha = 0.5;
      drawImg(c, IMG_BOSS, s * 0.06, s * 0.12, s * 0.8, s * 0.75, "#ff1744");
      drawImg(c, IMG_BOSS, s * 0.14, s * 0.12, s * 0.8, s * 0.75, "#00e5ff");
      c.globalAlpha = 1;
    }
    drawImg(c, IMG_BOSS, s * 0.1, s * 0.12, s * 0.8, s * 0.75, "#000");
  } else if (id === "exped") {
    // tre settori e una bandiera
    c.fillStyle = "#9d4edd";
    for (let k = 0; k < 3; k++) c.fillRect(s * (0.12 + k * 0.26), s * 0.6, s * 0.2, s * 0.14);
    c.fillStyle = "#ffd60a";
    c.fillRect(s * 0.7, s * 0.2, s * 0.04, s * 0.4);
    c.beginPath();
    c.moveTo(s * 0.74, s * 0.2);
    c.lineTo(s * 0.9, s * 0.28);
    c.lineTo(s * 0.74, s * 0.36);
    c.fill();
  } else if (id === "pact") {
    // pergamena con un sigillo rosso
    c.fillStyle = "#e8d8b0";
    c.fillRect(s * 0.22, s * 0.16, s * 0.56, s * 0.66);
    c.fillStyle = "#7a5a2a";
    for (const y of [0.3, 0.42, 0.54]) c.fillRect(s * 0.3, s * y, s * 0.4, s * 0.04);
    c.fillStyle = "#c1121f";
    c.beginPath();
    c.arc(s * 0.62, s * 0.7, s * 0.12, 0, Math.PI * 2);
    c.fill();
  } else if (id.startsWith("biome_")) {
    const b = Number(id.slice(6));
    c.fillStyle = BIOME_COLORS[b] || "#333";
    c.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
    c.fillStyle = "#fff";
    if (b === 0) {
      c.fillStyle = "#7b4fa8"; // stalattiti
      for (let k = 0; k < 4; k++) {
        c.beginPath();
        c.moveTo(s * (0.14 + k * 0.2), s * 0.08);
        c.lineTo(s * (0.24 + k * 0.2), s * 0.08);
        c.lineTo(s * (0.19 + k * 0.2), s * (0.3 + (k % 2) * 0.12));
        c.fill();
      }
    } else if (b === 1) {
      c.fillStyle = "#fff6a8"; // luna e stelle
      c.beginPath();
      c.arc(s * 0.62, s * 0.38, s * 0.14, 0, Math.PI * 2);
      c.fill();
      c.fillRect(s * 0.25, s * 0.25, 2, 2);
      c.fillRect(s * 0.3, s * 0.65, 2, 2);
      c.fillRect(s * 0.72, s * 0.72, 2, 2);
    } else if (b === 3) {
      c.fillStyle = "#ff6b35"; // [v1.9.2] fiamma
      c.beginPath();
      c.moveTo(s * 0.5, s * 0.18);
      c.quadraticCurveTo(s * 0.78, s * 0.5, s * 0.66, s * 0.78);
      c.lineTo(s * 0.34, s * 0.78);
      c.quadraticCurveTo(s * 0.22, s * 0.5, s * 0.5, s * 0.18);
      c.fill();
      c.fillStyle = "#ffd166";
      c.beginPath();
      c.arc(s * 0.5, s * 0.64, s * 0.1, 0, Math.PI * 2);
      c.fill();
    } else if (b === 4) {
      c.strokeStyle = "#e8f7ff"; // [v1.9.2] fiocco di neve
      c.lineWidth = 2;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        c.moveTo(s * 0.5 - Math.cos(a) * s * 0.28, s * 0.5 - Math.sin(a) * s * 0.28);
        c.lineTo(s * 0.5 + Math.cos(a) * s * 0.28, s * 0.5 + Math.sin(a) * s * 0.28);
      }
      c.stroke();
    } else {
      c.strokeStyle = "#9ecbff"; // pioggia
      c.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        c.beginPath();
        c.moveTo(s * (0.2 + k * 0.14), s * 0.25);
        c.lineTo(s * (0.14 + k * 0.14), s * 0.75);
        c.stroke();
      }
    }
  }
  c.restore();
}

// ---- BENVENUTO (3 schede) ----
let welcomeStep = 0;
let welcomeFrom = "menu"; // dove tornare alla fine
let codexFrom = "howto";
let artRetry = null;
function drawWelcomeArt() {
  const cv = $("welcome-art");
  const c = cv ? iconCtx(cv) : null;
  if (!c) return;
  const w = cv.width;
  const h = cv.height;
  if (welcomeStep === 0) {
    // monete che cadono verso il personaggio
    drawImg(c, IMG.coin, w * 0.2, h * 0.05, 26, 26, "#ffd60a");
    drawImg(c, IMG.coin, w * 0.45, h * 0.2, 26, 26, "#ffd60a");
    drawImg(c, IMG.coin, w * 0.7, h * 0.02, 32, 32, "#ffd60a");
    drawImg(c, skinImg(), w * 0.42, h * 0.55, 50, 40, "#4cc9f0");
  } else if (welcomeStep === 1) {
    // pipistrelli: normale, zig-zag, veloce con il segnale "!"
    drawImg(c, IMG.bat, w * 0.12, h * 0.25, 40, 40, "#f72585");
    c.strokeStyle = batTint("zig");
    c.lineWidth = 3;
    c.beginPath();
    c.arc(w * 0.5, h * 0.25 + 20, 24, 0, Math.PI * 2);
    c.stroke();
    drawImg(c, IMG.bat, w * 0.5 - 20, h * 0.25, 40, 40, "#f72585");
    c.fillStyle = batTint("fast");
    c.beginPath();
    c.moveTo(w * 0.82, h * 0.08);
    c.lineTo(w * 0.82 + 14, h * 0.08 + 26);
    c.lineTo(w * 0.82 - 14, h * 0.08 + 26);
    c.closePath();
    c.fill();
    c.fillStyle = "#fff";
    c.font = uiFont(18);
    c.textAlign = "center";
    c.fillText("!", w * 0.82, h * 0.08 + 23);
    drawImg(c, IMG.bat, w * 0.82 - 20, h * 0.5, 40, 40, "#f72585");
  } else {
    // power-up, sfioro e Frenesia
    const kinds = ["shield", "magnet", "slow"];
    kinds.forEach((k, i) => {
      const cx = w * (0.15 + i * 0.2);
      c.fillStyle = "rgba(16, 0, 43, 0.85)";
      c.beginPath();
      c.arc(cx, h / 2, 18, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = powerColor(k);
      c.stroke();
      drawPowerIcon(c, k, cx, h / 2, 17);
    });
    drawBolt(c, w * 0.8, h / 2, 26, "#ffb703");
  }
  // le immagini potrebbero non essere ancora caricate: si riprova tra poco
  clearTimeout(artRetry);
  if (!(IMG.coin.loaded && IMG.bat.loaded) && state === "welcome")
    artRetry = setTimeout(drawWelcomeArt, 250);
}
function renderWelcome() {
  const last = welcomeStep === 2;
  $("welcome-step").textContent = welcomeStep + 1 + "/3";
  $("welcome-title").textContent = t("wel_title_" + welcomeStep);
  $("welcome-text").textContent = t("wel_text_" + welcomeStep);
  $("btn-welcome-next").classList.toggle("hidden", last);
  $("btn-welcome-skip").classList.toggle("hidden", last);
  $("btn-welcome-play").classList.toggle("hidden", !last);
  $("btn-welcome-codex").classList.toggle("hidden", !last);
  drawWelcomeArt();
}
function openWelcome(from) {
  welcomeStep = 0;
  welcomeFrom = from || "menu";
  if (state === "welcome") renderWelcome();
  else goTo("welcome");
}
function closeWelcome() {
  if (!settings.welcomeDone) {
    settings.welcomeDone = true;
    saveSettings();
  }
}
function welcomeNext() {
  welcomeStep = Math.min(2, welcomeStep + 1);
  renderWelcome();
}
function welcomeSkip() {
  closeWelcome();
  goTo(welcomeFrom);
}

// ---- SCHERMATA CODEX ----
let codexSelected = null;
function renderCodexDetail() {
  const box = $("codex-detail");
  const e = codexSelected && CODEX_BY_ID[codexSelected];
  if (!e) {
    box.textContent = t("cx_pick");
    return;
  }
  const got = !!stats.codex[e.id];
  box.textContent = "";
  const name = document.createElement("strong");
  name.textContent = got ? t("cx_" + e.id) : "???";
  const text = document.createElement("span");
  text.textContent = got ? t("cxd_" + e.id) : t("cx_locked_" + e.group);
  box.append(name, text);
}
function renderCodex() {
  $("codex-count").textContent = t("cx_found") + ": " + codexCount() + "/" + CODEX.length;
  const list = $("codex-list");
  list.textContent = "";
  for (const g of CODEX_GROUPS) {
    const head = document.createElement("div");
    head.className = "codex-group";
    head.textContent = t("cxg_" + g);
    list.appendChild(head);
    const grid = document.createElement("div");
    grid.className = "codex-grid";
    for (const e of CODEX.filter((x) => x.group === g)) {
      const got = !!stats.codex[e.id];
      const card = document.createElement("button");
      card.className =
        "codex-card" + (got ? "" : " locked") + (codexSelected === e.id ? " selected" : "");
      const cv = document.createElement("canvas");
      cv.width = 40;
      cv.height = 40;
      drawCodexIcon(cv, e.id, got);
      const label = document.createElement("span");
      label.textContent = got ? t("cx_" + e.id) : "???";
      card.append(cv, label);
      card.addEventListener("click", () => {
        SFX.click();
        codexSelected = e.id;
        renderCodex();
        card.blur();
      });
      grid.appendChild(card);
    }
    list.appendChild(grid);
  }
  renderCodexDetail();
}
function openCodex(from) {
  codexFrom = from || "howto";
  codexSelected = null;
  goTo("codex");
}

// ---- COLLEGAMENTO CON game.js ----
function welcomeRender(which) {
  if (which === "welcome") renderWelcome();
  if (which === "codex") renderCodex();
}
function welcomeEscape() {
  if (state === "welcome") welcomeSkip();
  else if (state === "codex") goTo(codexFrom);
}

// ---- 2 NUOVI OBIETTIVI (da 25 a 27) ----
ACH.push(
  { id: "codex_half", test: () => codexCount() >= Math.ceil(CODEX.length / 2) },
  { id: "codex_all", test: () => codexCount() >= CODEX.length }
);

// ---- TESTI EN / IT ----
Object.assign(I18N.en, {
  codex: "CODEX",
  welcome_again: "WELCOME TOUR",
  next: "NEXT",
  skip: "SKIP",
  welcome_play: "PLAY",
  wel_title_0: "Welcome aboard!",
  wel_text_0:
    "Move with the arrows, A-D, the mouse or your finger. Catch the coins: 5 in a row start a combo.",
  wel_title_1: "One life only",
  wel_text_1:
    'A single bat ends the run. Zig-zag bats weave, fast bats warn you with a "!" before they drop.',
  wel_title_2: "Power and Fever",
  wel_text_2:
    "Shield, magnet and slow-mo help you. Fly close to bats without touching them to fill the Fever bar.",
  cx_pick: "Tap a card to read it. New cards unlock as you play.",
  cx_found: "Discovered",
  cxg_coins: "Coins",
  cxg_bats: "Bats",
  cxg_power: "Power-ups",
  cxg_mech: "Mechanics",
  cxg_waves: "Waves",
  cxg_biomes: "Zones",
  cxg_exped: "Expedition", // [v2.0.0]
  cx_locked_exped: "Not discovered yet: play the Expedition.",
  cx_exped: "Expedition",
  cxd_exped: "3 sectors of 3 stages each, a card after the first two, the Sentinel at the end of the second, then the Bat King. Own seed and records, no Dash.",
  cx_pact: "Gifts and pacts",
  cxd_pact: "Gifts help you for the whole run. Pacts are stronger but bring a curse. Each card has a limit.",
  // [v2.2.0]
  cx_hop: "Darter",
  cxd_hop: "Falls in one lane, then jumps to the marked one halfway down. Only in the Expedition, from sector 2.",
  cx_guard: "The Sentinel",
  cxd_guard: "It guards the end of sector 2. Beat it and the next choice always has a rare gift.",
  hint_hop: "Darter: it jumps to the dashed circle",
  cx_boss_king: "The Bat King",
  cxd_boss_king: "Black, crowned, wrapped in a dark aura. Catch coins to hurt him; every attack is announced.",
  cx_boss_corrupt: "Corruption",
  cxd_boss_corrupt: "Below 25% the King corrupts the screen, the coins and his own music. Coins still work the same.",
  cx_locked_coins: "Not discovered yet: keep catching coins.",
  cx_locked_bats: "Not discovered yet: it shows up in later stages.",
  cx_locked_power: "Not discovered yet: grab it when it falls.",
  cx_locked_mech: "Not discovered yet: keep playing to find it.",
  cx_locked_waves: "Not discovered yet: waves start with the stages (not in Zen).",
  cx_locked_biomes: "Not discovered yet: reach more stages.",
  cx_coin: "Coin",
  cxd_coin: "+1 point, multiplied by your combo. Every 20 coins a new stage begins.",
  cx_gold: "Golden coin",
  cxd_gold: "+5 points and a big boost to the Fever bar.",
  cx_bat: "Bat",
  cxd_bat: "Falls straight down. One touch ends the run (unless you have a shield).",
  cx_zig: "Zig-zag bat",
  cxd_zig: "Weaves left and right while falling. From stage 2.",
  cx_fast: "Fast bat",
  cxd_fast: 'Drops much faster, after a "!" warning at the top. From stage 3.',
  cx_shield: "Shield",
  cxd_shield: "Absorbs one bat. Not available in Zen.",
  cx_magnet: "Magnet",
  cxd_magnet: "Pulls nearby coins toward you for a few seconds.",
  cx_slow: "Slow-mo",
  cxd_slow: "Slows everything that falls for a few seconds.",
  cx_combo: "Combo",
  cxd_combo: "x2 at 5 coins in a row, up to x5 at 20. Missing a coin resets it.",
  cx_graze: "Near-miss",
  cxd_graze: "Pass right next to a bat without touching it: bonus points and Fever.",
  cx_fever: "Fever",
  cxd_fever: "When the bar is full: double points, a stronger magnet and more gold.",
  cx_wind: "Wind",
  cxd_wind: "In the Storm, gusts push you sideways. Arrows warn you first.",
  cx_wave_wall: "Wall",
  cxd_wave_wall: "A row of bats with a single gap.",
  cx_wave_stairs: "Stairs",
  cxd_wave_stairs: "A corridor that moves one column per row, like a staircase.",
  cx_wave_arrow: "Arrow",
  cxd_wave_arrow: "Bats open out like an arrowhead. Bonus coins wait in the middle for the brave.",
  cx_wave_snake: "Snake",
  cxd_wave_snake: "A pair of bats winds from side to side, row after row.",
  cx_wave_pincer: "Pincer",
  cxd_wave_pincer: "The gap gets narrower row after row.",
  cx_wave_checker: "Checker",
  cxd_wave_checker: "Alternating bats: the path zig-zags between them.",
  cx_biome_0: "Cave",
  cxd_biome_0: "Where every run begins. No special rules.",
  cx_biome_1: "Night",
  cxd_biome_1: "You only see what's near your light. Always on in the Daily.",
  cx_biome_2: "Storm",
  cxd_biome_2: "Wind gusts push you around. Always on in the Daily.",
  cx_biome_3: "Fire", // [v1.9.2]
  cxd_biome_3: "Lava glow and rising embers. Scenery only: no special rules.",
  cx_biome_4: "Ice",
  cxd_biome_4: "Snow and icicles before the loop starts again from the Cave. Scenery only.",
  hint_gold: "Golden coin: worth 5 points!",
  hint_zig: "Zig-zag bat: watch its path!",
  hint_fast: 'Fast bat: dodge when you see "!"',
  hint_shield: "Shield: it saves you from one bat",
  hint_magnet: "Magnet: coins come to you",
  hint_slow: "Slow-mo: everything falls slower",
  hint_combo: "Combo x2! Don't miss a coin",
  hint_graze: "Near-miss! Bonus points and Fever",
  hint_fever: "FEVER: double points for 7 s!",
  hint_wind: "Wind! Push against it",
  hint_wave: "Wave! Follow the coin trail",
  hint_biome_1: "Night: stay close to the light",
  hint_biome_2: "Storm: watch the wind arrows",
  ach_codex_half: "Explorer",
  achd_codex_half: "Discover half of the Codex.",
  ach_codex_all: "Encyclopedia",
  achd_codex_all: "Discover the whole Codex."
});
Object.assign(I18N.it, {
  codex: "CODEX",
  welcome_again: "RIVEDI IL BENVENUTO",
  next: "AVANTI",
  skip: "SALTA",
  welcome_play: "GIOCA",
  wel_title_0: "Benvenuto a bordo!",
  wel_text_0:
    "Muoviti con le frecce, A-D, il mouse o il dito. Prendi le monete: 5 di fila fanno partire la combo.",
  wel_title_1: "Una sola vita",
  wel_text_1:
    'Basta un pipistrello per finire la partita. Lo zig-zag ondeggia, il veloce ti avvisa con un "!" prima di scendere.',
  wel_title_2: "Power-up e Frenesia",
  wel_text_2:
    "Scudo, magnete e slow-mo ti aiutano. Passa vicinissimo ai pipistrelli senza toccarli per riempire la Frenesia.",
  cx_pick: "Tocca una scheda per leggerla. Le nuove si sbloccano giocando.",
  cx_found: "Scoperte",
  cxg_coins: "Monete",
  cxg_bats: "Pipistrelli",
  cxg_power: "Power-up",
  cxg_mech: "Meccaniche",
  cxg_waves: "Ondate",
  cxg_biomes: "Zone",
  cxg_exped: "Spedizione", // [v2.0.0]
  cx_locked_exped: "Non ancora scoperta: gioca la Spedizione.",
  cx_exped: "Spedizione",
  cxd_exped: "3 settori da 3 stage, una carta dopo i primi due, la Sentinella alla fine del secondo, poi il Re dei Pipistrelli. Seme e record propri, niente Dash.",
  cx_pact: "Doni e patti",
  cxd_pact: "I doni ti aiutano per tutta la corsa. I patti sono più forti ma portano una maledizione. Ogni carta ha un limite.",
  // [v2.2.0]
  cx_hop: "Guizzo",
  cxd_hop: "Scende in una corsia, poi a metà strada salta in quella segnata. Solo in Spedizione, dal settore 2.",
  cx_guard: "La Sentinella",
  cxd_guard: "Difende la fine del settore 2. Se la batti, la scelta che segue ha sempre un dono raro.",
  hint_hop: "Guizzo: salta nel cerchio tratteggiato",
  cx_boss_king: "Il Re dei Pipistrelli",
  cxd_boss_king: "Nero, incoronato, avvolto da un'aura oscura. Raccogli monete per ferirlo; ogni attacco viene annunciato.",
  cx_boss_corrupt: "La corruzione",
  cxd_boss_corrupt: "Sotto il 25% il Re corrompe lo schermo, le monete e la sua stessa musica. Le monete funzionano come prima.",
  cx_locked_coins: "Non ancora scoperta: continua a prendere monete.",
  cx_locked_bats: "Non ancora scoperto: compare negli stage più avanzati.",
  cx_locked_power: "Non ancora scoperto: prendilo quando cade.",
  cx_locked_mech: "Non ancora scoperta: continua a giocare per trovarla.",
  cx_locked_waves: "Non ancora scoperta: le ondate arrivano con gli stage (non in Zen).",
  cx_locked_biomes: "Non ancora scoperta: arriva a più stage.",
  cx_coin: "Moneta",
  cxd_coin: "+1 punto, moltiplicato dalla combo. Ogni 20 monete inizia un nuovo stage.",
  cx_gold: "Moneta d'oro",
  cxd_gold: "+5 punti e una bella spinta alla barra della Frenesia.",
  cx_bat: "Pipistrello",
  cxd_bat: "Scende dritto. Un tocco e la partita finisce (salvo lo scudo).",
  cx_zig: "Pipistrello zig-zag",
  cxd_zig: "Ondeggia a destra e a sinistra mentre scende. Dallo stage 2.",
  cx_fast: "Pipistrello veloce",
  cxd_fast: 'Scende molto più in fretta, dopo un avviso "!" in alto. Dallo stage 3.',
  cx_shield: "Scudo",
  cxd_shield: "Assorbe un pipistrello. Non c'è in Zen.",
  cx_magnet: "Magnete",
  cxd_magnet: "Per qualche secondo attira verso di te le monete vicine.",
  cx_slow: "Slow-mo",
  cxd_slow: "Per qualche secondo rallenta tutto quello che cade.",
  cx_combo: "Combo",
  cxd_combo: "x2 a 5 monete di fila, fino a x5 a 20. Se perdi una moneta si azzera.",
  cx_graze: "Sfioro",
  cxd_graze: "Passa vicinissimo a un pipistrello senza toccarlo: punti extra e Frenesia.",
  cx_fever: "Frenesia",
  cxd_fever: "Con la barra piena: punti doppi, magnete più forte e più oro.",
  cx_wind: "Vento",
  cxd_wind: "Nella Tempesta le raffiche ti spingono di lato. Le frecce ti avvisano prima.",
  cx_wave_wall: "Muro",
  cxd_wave_wall: "Una fila di pipistrelli con un solo varco.",
  cx_wave_stairs: "Scale",
  cxd_wave_stairs: "Un corridoio che si sposta di una colonna a ogni riga, come una scala.",
  cx_wave_arrow: "Freccia",
  cxd_wave_arrow:
    "I pipistrelli si aprono a punta di freccia. Al centro monete bonus per chi rischia.",
  cx_wave_snake: "Serpente",
  cxd_wave_snake: "Una coppia di pipistrelli serpeggia da un lato all'altro, riga dopo riga.",
  cx_wave_pincer: "Tenaglia",
  cxd_wave_pincer: "Il varco si restringe riga dopo riga.",
  cx_wave_checker: "Scacchiera",
  cxd_wave_checker: "Pipistrelli alternati: il percorso fa lo zig-zag tra loro.",
  cx_biome_0: "Grotta",
  cxd_biome_0: "Dove inizia ogni partita. Nessuna regola speciale.",
  cx_biome_1: "Notte",
  cxd_biome_1: "Vedi solo quello che è vicino alla tua luce. Sempre attiva nella Giornaliera.",
  cx_biome_2: "Tempesta",
  cxd_biome_2: "Raffiche di vento ti spingono. Sempre attiva nella Giornaliera.",
  cx_biome_3: "Fuoco", // [v1.9.2]
  cxd_biome_3: "Bagliore di lava e braci che salgono. Solo scenario: nessuna regola speciale.",
  cx_biome_4: "Ghiaccio",
  cxd_biome_4: "Neve e ghiaccioli prima che il ciclo riparta dalla Grotta. Solo scenario.",
  hint_gold: "Moneta d'oro: vale 5 punti!",
  hint_zig: "Pipistrello zig-zag: segui il percorso!",
  hint_fast: 'Pipistrello veloce: schiva al "!"',
  hint_shield: "Scudo: ti salva da un pipistrello",
  hint_magnet: "Magnete: le monete vengono da te",
  hint_slow: "Slow-mo: tutto cade più piano",
  hint_combo: "Combo x2! Non perdere monete",
  hint_graze: "Sfioro! Punti extra e Frenesia",
  hint_fever: "FRENESIA: punti doppi per 7 s!",
  hint_wind: "Vento! Spingi dall'altra parte",
  hint_wave: "Ondata! Segui la scia di monete",
  hint_biome_1: "Notte: resta vicino alla luce",
  hint_biome_2: "Tempesta: guarda le frecce del vento",
  ach_codex_half: "Esploratore",
  achd_codex_half: "Scopri metà del Codex.",
  ach_codex_all: "Enciclopedia",
  achd_codex_all: "Scopri tutto il Codex."
});

window.CTC_WELCOME = {
  seen: welcomeSeen,
  tick: welcomeTick,
  render: welcomeRender,
  escape: welcomeEscape
};
onClick("btn-welcome-next", welcomeNext);
onClick("btn-welcome-skip", welcomeSkip);
onClick("btn-welcome-play", () => {
  closeWelcome();
  startGame();
});
onClick("btn-welcome-codex", () => {
  closeWelcome();
  openCodex(welcomeFrom);
});
onClick("btn-codex", () => openCodex("howto"));
onClick("btn-welcome-again", () => openWelcome("howto"));
onClick("btn-codex-back", () => goTo(codexFrom));

seedCodex();
applyLang(); // traduce i pulsanti nuovi
// primo avvio: il benvenuto al posto del menu
if (!settings.welcomeDone && stats.games === 0 && state === "menu") openWelcome("menu");
