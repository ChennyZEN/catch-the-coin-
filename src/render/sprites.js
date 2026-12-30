/* Catch the Coin - sprite e skin
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- SPRITE (cartella Assets/) ----
function loadImage(src) {
  const img = new Image();
  img.loaded = false;
  img.onload = () => {
    img.loaded = true;
  };
  img.src = src;
  return img;
}
const IMG = {
  player: loadImage("Assets/player.png"),
  coin: loadImage("Assets/coin.png"),
  bat: loadImage("Assets/bat.png"),
  darter: loadImage("Assets/bat_darter.png") // [v2.2.0] guizzo
};
const SKIN_IMG = { default: IMG.player };
SKINS.forEach((s) => {
  if (!SKIN_IMG[s.id]) SKIN_IMG[s.id] = loadImage(s.file);
});
// [v1.9.3] la striscia Rainbow ([v2.2.0] e quella di Void Eclipse) viene tagliata in fotogrammi separati appena è caricata
// (solo drawImage: nessuna lettura dei pixel, quindi funziona anche da file e in Electron)
const SKIN_FRAMES = {};
const SKIN_CELL = 21; // [v2.2.0] lato in px di un fotogramma delle strisce
SKINS.forEach((s) => {
  if (!s.frames) return;
  const sheet = SKIN_IMG[s.id];
  const prev = sheet.onload;
  sheet.onload = () => {
    if (prev) prev();
    try {
      // [v2.2.0] una striscia di misura sbagliata non si taglia: resta il personaggio base
      if (sheet.width !== s.frames * SKIN_CELL || sheet.height !== SKIN_CELL) return;
      const fw = Math.floor(sheet.width / s.frames);
      const list = [];
      for (let i = 0; i < s.frames; i++) {
        const c = document.createElement("canvas");
        if (!c.getContext) return;
        c.width = fw;
        c.height = sheet.height;
        c.getContext("2d").drawImage(sheet, i * fw, 0, fw, sheet.height, 0, 0, fw, sheet.height);
        c.loaded = true;
        list.push(c);
      }
      SKIN_FRAMES[s.id] = list;
    } catch (e) {}
  };
});
// fotogramma del momento: segue il tempo della partita (runTime: parte dal rosso a ogni partita,
// si ferma in pausa, nel conto alla rovescia e nella caduta; non usa numeri casuali)
function rainbowIndex() {
  return Math.floor(Math.max(0, runTime) / RAINBOW_SEC) % RAINBOW.length;
}
// [v2.2.0] fotogramma di una skin a striscia. Rainbow segue la sua palette; le altre hanno un tempo per
// fotogramma (frameSec) e con "movimento ridotto" restano ferme sul primo.
// Il margine minuscolo assorbe gli arrotondamenti della somma dei passi (0,24 s = 57,6 passi).
function skinFrameIndex(s) {
  if (!s.frameSec) return rainbowIndex() % s.frames;
  if (REDUCED) return 0;
  return Math.floor(Math.max(0, runTime) / s.frameSec + 1e-9) % s.frames;
}

function drawSprite(img, x, y, w, h, fallbackColor) {
  if (img.loaded) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(x, y, w, h);
  }
}
function drawSpriteFx(img, x, y, w, h, fallbackColor, sx = 1, sy = 1, rot = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.scale(sx, sy);
  drawSprite(img, -w / 2, -h / 2, w, h, fallbackColor);
  ctx.restore();
}
function setGlow(color, blur) {
  if (lowFx) return;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}
function drawGlint(x, y, r) {
  ctx.save();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

// ---- SKIN ----
function skinUnlocked(s) {
  if (s.boss) return UNLOCK_ALL || bossWins() > 0; // [v2.0.0] skin del Re
  return UNLOCK_ALL || stats.coins >= s.need;
}
// [v2.0.0] vittorie contro il Re dei Pipistrelli (statistiche della Spedizione)
function bossWins() {
  return (stats.exped && Number(stats.exped.wins)) || 0;
}
function currentSkin() {
  const s = SKINS.find((k) => k.id === settings.skin);
  return s && skinUnlocked(s) ? s : SKINS[0];
}
function skinImg() {
  const s = currentSkin();
  if (!s.frames) return SKIN_IMG[s.id];
  const fr = SKIN_FRAMES[s.id]; // [v1.9.3] Rainbow, [v2.2.0] Void Eclipse
  // [v2.2.0] striscia mancante o non tagliata: personaggio base, mai la striscia intera
  return (fr && fr[skinFrameIndex(s)]) || IMG.player;
}
function selectSkin(id) {
  const s = SKINS.find((k) => k.id === id);
  if (!s || !skinUnlocked(s)) return;
  settings.skin = id;
  saveSettings();
  renderSkins();
}
function checkSkinUnlocks() {
  if (mode === "practice") return; // [v1.9.1]
  for (const s of SKINS) {
    if (s.need > 0 && stats.coins >= s.need && !stats.skinSeen[s.id]) {
      stats.skinSeen[s.id] = true;
      runSkins.push(s.id);
      toasts.push({ text: t("skin_unlocked") + ": " + t("skin_" + s.id), life: 3.2 });
      SFX.power();
      saveStats();
    }
  }
}
function renderSkins() {
  el.skinTotal.textContent = t("skins_total") + ": " + stats.coins;
  const box = el.skinList;
  box.textContent = "";
  const cur = currentSkin().id;
  for (const s of SKINS) {
    const open = skinUnlocked(s);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "skin-card" + (s.id === cur ? " selected" : "") + (open ? "" : " locked");

    let img;
    if (s.frames) {
      // [v1.9.3] anteprima animata con la striscia come sfondo (CSS): Rainbow, [v2.2.0] Void Eclipse
      img = document.createElement("span");
      img.className = "skin-strip skin-" + s.id.replace("_", "-");
      img.setAttribute?.("aria-hidden", "true");
    } else {
      img = document.createElement("img");
      img.src = s.file;
      img.alt = "";
      img.onerror = () => {
        img.style.visibility = "hidden";
      };
    }

    const info = document.createElement("div");
    info.className = "skin-info";
    const name = document.createElement("span");
    name.className = "skin-name";
    name.textContent = t("skin_" + s.id);
    const st = document.createElement("span");
    st.className = "skin-state";
    st.textContent =
      s.id === cur
        ? t("skin_selected")
        : open
          ? t("skin_select")
          : s.boss
            ? t("skin_locked_king") // [v2.0.0]
            : t("skin_locked") + ": " + Math.min(stats.coins, s.need) + " / " + s.need;
    info.append(name, st);

    card.append(img, info);
    card.addEventListener("click", () => {
      unlockAudio();
      if (!open) return;
      SFX.click();
      selectSkin(s.id);
    });
    box.appendChild(card);
  }
}
