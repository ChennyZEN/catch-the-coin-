/* Catch the Coin - effetti visivi
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- EFFETTI VISIVI ----
function burst(x, y, color, n, power = 160) {
  const count = lowFx ? Math.ceil(n / 2) : n;
  const cap = lowFx ? CONFIG.maxParticles / 2 : CONFIG.maxParticles;
  for (let i = 0; i < count && particles.length < cap; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = power * (0.3 + Math.random() * 0.7);
    const life = 0.4 + Math.random() * 0.4;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      life,
      max: life,
      size: 2 + Math.random() * 3,
      color
    });
  }
}
function popup(x, y, text, color) {
  popups.push({ x, y, text, color, life: 0.7, max: 0.7 });
}
// [v1.8.3] raccolte ravvicinate: un solo "+N" che si somma invece di tante scritte sovrapposte.
// Usa solo i dati già calcolati dalla raccolta (valore e posizione): nessun numero casuale.
function collectPopup(x, y, value, gold) {
  const last = popups.find((p) => p.group === "collect" && p.max - p.life < HUD.groupWindow);
  if (last) {
    last.value += value;
    last.hits++;
    last.text = "+" + last.value + " (x" + last.hits + ")";
    if (gold) last.color = "#fff6a8";
    last.x = x;
    last.life = last.max; // resta visibile finché arrivano raccolte
    return last;
  }
  const p = {
    x,
    y,
    text: "+" + value,
    color: gold ? "#fff6a8" : "#ffd60a",
    life: 0.7,
    max: 0.7,
    group: "collect",
    value,
    hits: 1
  };
  popups.push(p);
  return p;
}
// [v1.8.3] fine di un bonus a tempo: scritta breve sopra il personaggio (colore del bonus)
function bonusOver(kind) {
  const color = kind === "fever" ? "#ffb703" : powerColor(kind);
  popup(player.x + player.w / 2, player.y - 30, t(kind) + " " + t("power_over"), color);
}
// [v1.8.3] la scritta (circa 90x20 px attorno a x, y) si sovrappone a un pipistrello in campo?
function popupOverBat(p) {
  for (const it of items) {
    if (!it.bad || it.delay > 0) continue;
    if (it.x < p.x + 45 && it.x + it.size > p.x - 45 && it.y < p.y + 6 && it.y + it.size > p.y - 18)
      return true;
  }
  return false;
}
// [v1.8.3] un bonus a tempo sta per finire (ultimi HUD.expireSec secondi)
function bonusExpiring(kind) {
  const left =
    kind === "magnet" ? magnetTimer : kind === "slow" ? slowTimer : kind === "fever" ? feverTimer : 0;
  return left > 0 && left <= HUD.expireSec;
}
// [v1.8.3] avviso vitale in corso (ondata in arrivo o vento che sta per soffiare):
// ha la precedenza sui messaggi informativi (obiettivi, skin, suggerimenti)
function dangerAlert() {
  if (state !== "playing" && state !== "countdown") return null;
  if (wavePending && mode !== "zen") return "wave";
  if (windState === "warn") return "wind";
  return null;
}
// [v1.8.3] avvisi di scadenza e fine dei bonus: un solo suono per attivazione, rispetta il muto
function updateBonusAlerts() {
  for (const kind of ["magnet", "slow", "fever"]) {
    if (bonusExpiring(kind) && !hudWarned[kind]) {
      hudWarned[kind] = true;
      SFX.expire();
    }
  }
}
// [audit] toglie gli elementi esauriti senza creare un nuovo array (stesso ordine di .filter)
function pruneDead(arr) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i].life > 0) arr[n++] = arr[i];
  arr.length = n;
  return arr;
}
function updateEffects(dt) {
  for (const p of particles) {
    p.vy += (p.g === undefined ? 500 : p.g) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  pruneDead(particles);
  for (const tx of popups) {
    if (!REDUCED) tx.y -= 50 * dt; // [v1.8.3] con "movimento ridotto" la scritta non sale
    tx.life -= dt;
  }
  pruneDead(popups);
  // [v1.8.3] durante un avviso vitale i messaggi informativi aspettano (non scadono e non si vedono)
  if (!dangerAlert()) for (const ts of toasts) ts.life -= dt;
  pruneDead(toasts);
  for (const r of rings) {
    r.life -= dt;
    r.r += 140 * dt;
  }
  pruneDead(rings);
  shake = Math.max(0, shake - 25 * dt);
  flash = Math.max(0, flash - 2.5 * dt);
  goFlash = Math.max(0, goFlash - dt);
  feverFlash = Math.max(0, feverFlash - dt);
  bannerTimer = Math.max(0, bannerTimer - dt);
  themeFade = Math.min(1, themeFade + dt / 1.5);
  punch = Math.max(0, punch - dt * 3);
  // [v2.0.0] patto dell'ombra: buio anche fuori dalla Notte (più leggero contro il boss)
  // [v2.2.0] con la Sentinella anche la Notte si schiarisce: il mini-boss e i suoi avvisi si vedono bene
  const night = (theme === 1 && biomeActive()) || expDark();
  const nightWant = !night ? 0 : boss.on ? 0.6 : 1;
  nightAmt += (nightWant - nightAmt) * (1 - Math.exp(-2.5 * dt));
  player.pop = Math.max(0, player.pop - dt * 5);
  displayScore += (score - displayScore) * (1 - Math.exp(-CONFIG.scoreEase * dt));
  if (Math.abs(score - displayScore) < 0.5) displayScore = score;
}
function trackFrame(ms) {
  if (ms > 250) return;
  frameAvg += (ms - frameAvg) * 0.03;
  if (!lowFx && frameAvg > CONFIG.lowFpsMs) lowFx = true;
  else if (lowFx && frameAvg < CONFIG.lowFpsMs * 0.75) lowFx = false;
  // [v1.7.2] impostazione "Qualità": Alta e Bassa scavalcano la scelta automatica
  if (settings.quality === "high") lowFx = false;
  else if (settings.quality === "low") lowFx = true;
  // [v1.9.0] con qualità bassa anche i menu spengono i bagliori (classe fx-low sul body)
  if (lowFx !== lowFxBody && document.body) {
    lowFxBody = lowFx;
    document.body.classList.toggle("fx-low", lowFx);
  }
}
let lowFxBody = false;
