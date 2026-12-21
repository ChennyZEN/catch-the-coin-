/* Catch the Coin - lingua, menu, statistiche e obiettivi
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- LINGUA E MENU ----
function refreshModeUI() {
  modeBtns.forEach((b) => b.classList.toggle("selected", b.dataset.mode === selectedMode));
  let d = t("desc_" + selectedMode);
  if (selectedMode === "daily") d += " (" + todayKey() + ")";
  if (selectedMode === "expedition" && loadRunSave()) d = t("exp_saved_menu"); // [v2.1.0] corsa sospesa
  el.modeDesc.textContent = d;
  el.menuRecord.textContent = bestFor(selectedMode);
  progressHook("menu"); // [v1.7.1]
}
function selectMode(m) {
  if (!MODES.includes(m)) return;
  selectedMode = m;
  settings.mode = m;
  saveSettings();
  refreshModeUI();
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((n) => {
    n.textContent = t(n.dataset.i18n);
  });
  langBtns.forEach((b) => b.classList.toggle("selected", b.dataset.lang === lang));
  refreshSoundButton();
  refreshFxButton();
  refreshModeUI();
  if (state === "stats") renderStats();
  if (state === "skins") renderSkins();
  if (state === "progress") progressHook("render"); // [v1.7.1]
}
function setLang(l) {
  lang = l;
  settings.lang = l;
  saveSettings();
  applyLang();
}

// ---- STATISTICHE E OBIETTIVI ----
const ACH = [
  { id: "first_coin", test: () => stats.coins >= 1 },
  { id: "coins_100", test: () => stats.coins >= 100 },
  { id: "coins_500", test: () => stats.coins >= 500 },
  { id: "combo_10", test: () => stats.bestStreak >= 10 },
  { id: "combo_20", test: () => stats.bestStreak >= 20 },
  { id: "gold_3", test: () => run.gold >= 3 },
  { id: "stage_3", test: () => mode !== "zen" && stage >= 2 },
  { id: "shield_save", test: () => run.shieldSaves >= 1 },
  { id: "daily_done", test: () => run.ended && mode === "daily" },
  { id: "time_40", test: () => run.ended && mode === "time" && score >= 40 },
  // [v2.0.0] compresa la skin del Re (si ottiene battendo il boss)
  { id: "all_skins", test: () => SKINS.every((s) => (s.boss ? bossWins() > 0 : stats.coins >= s.need)) },
  // [v1.7.0]
  { id: "graze_25", test: () => stats.grazes >= 25 },
  { id: "graze_run", test: () => run.grazes >= 10 },
  { id: "fever_1", test: () => stats.fevers >= 1 },
  { id: "fever_10", test: () => stats.fevers >= 10 }
];
function unlock(id) {
  if (stats.ach[id]) return;
  stats.ach[id] = true;
  runUnlocked.push(id);
  toasts.push({ text: t("ach_unlocked") + ": " + t("ach_" + id), life: 3.2 });
  SFX.power();
  saveStats();
}
function checkAch() {
  if (mode === "practice") return; // [v1.9.1] nessun obiettivo in Allenamento
  for (const a of ACH) {
    if (!stats.ach[a.id] && a.test()) unlock(a.id);
  }
}
function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? h + "h " + m + "m" : m + "m " + (sec % 60) + "s";
}
function addRow(box, label, value, cls) {
  const r = document.createElement("div");
  r.className = "row" + (cls ? " " + cls : "");
  r.style.setProperty("--i", box.children.length);
  const a = document.createElement("span");
  a.textContent = label;
  r.appendChild(a);
  if (value !== undefined) {
    const b = document.createElement("strong");
    b.textContent = value;
    r.appendChild(b);
  }
  box.appendChild(r);
}
function renderStats() {
  const box = el.statsList;
  box.textContent = "";
  addRow(box, t("st_games"), stats.games);
  addRow(box, t("st_time"), fmtTime(stats.playTime));
  addRow(box, t("st_coins"), stats.coins);
  addRow(box, t("st_gold"), stats.gold);
  addRow(box, t("st_powerups"), stats.powerups);
  addRow(box, t("st_combo"), stats.bestStreak);
  addRow(box, t("st_stage"), stats.bestStage);
  addRow(box, t("st_grazes"), stats.grazes);
  addRow(box, t("st_best_graze"), stats.bestRunGrazes);
  addRow(box, t("st_fevers"), stats.fevers);
  addRow(box, t("st_skins"), SKINS.filter(skinUnlocked).length + "/" + SKINS.length);
  addRow(box, t("st_best_classic"), stats.best.classic);
  addRow(box, t("st_best_daily"), stats.daily[todayKey()] || 0);
  addRow(box, t("st_best_time"), stats.best.time);
  addRow(box, t("st_best_zen"), stats.best.zen);
  // [v2.0.0] Spedizione: statistiche separate
  const ex = stats.exped || defaultExped();
  addRow(box, t("st_best_exp"), stats.best.expedition || 0);
  addRow(box, t("st_exp_runs"), ex.runs);
  addRow(box, t("st_exp_wins"), ex.wins + (ex.bestWin ? " · " + fmtTime(ex.bestWin) : ""));
  // [v2.1.0] livelli della Spedizione
  addRow(box, t("st_exp_asc"), stats.expx.asc + "/" + EXP_ASC_MAX);
  addRow(box, t("st_exp_x"), stats.expx.xWins + "/" + stats.expx.xRuns);
  addRow(box, t("st_exp_xbest"), stats.expx.xBest);
  const done = ACH.filter((a) => stats.ach[a.id]).length;
  addRow(box, t("st_ach") + " " + done + "/" + ACH.length, undefined, "section");
  for (const a of ACH) {
    const got = !!stats.ach[a.id];
    addRow(
      box,
      (got ? "✓ " : "· ") + t("ach_" + a.id) + " - " + t("achd_" + a.id),
      undefined,
      got ? "" : "locked"
    );
  }
}
function fillGameOver() {
  // [v2.0.0] una Spedizione vinta non è un "game over"
  const overTitle = $("over-title");
  if (overTitle) overTitle.textContent = mode === "expedition" && exped.won ? t("exp_victory") : t("gameover");
  el.overMode.textContent =
    t("mode_" + mode) +
    (mode === "daily" ? " · " + dailyKey : "") + // [v2.0.0] la vittoria è già nel titolo
    (mode === "expedition" ? " · " + expLevelName(exped.level) : ""); // [v2.1.0]
  el.finalScore.textContent = score;
  el.finalRecord.textContent =
    mode === "daily" ? stats.daily[dailyKey] || 0 : bestFor(mode); // [v2.1.0]
  el.newRecord.classList.toggle("hidden", !newRecord);
  const lines = [];
  if (mode === "expedition") expSummaryLines(lines); // [v2.0.0] esito, carte scelte, titoli
  if (runUnlocked.length)
    lines.push(t("ach_unlocked") + ": " + runUnlocked.map((id) => t("ach_" + id)).join(", "));
  if (runSkins.length)
    lines.push(t("skin_unlocked") + ": " + runSkins.map((id) => t("skin_" + id)).join(", "));
  progressHook("gameOverLines", lines); // [v1.7.1] XP, livello, missioni
  el.overAch.textContent = lines.join("\n");
  el.overAch.classList.toggle("hidden", lines.length === 0);
}
let resetArmed = false;
let resetTimer = null;
function disarmReset() {
  resetArmed = false;
  clearTimeout(resetTimer);
  el.resetBtn.textContent = t("reset");
}
function resetData() {
  const fresh = defaultStats();
  if (typeof replaceProgress !== "function" || !replaceProgress(fresh)) return;
  stats = fresh;
  refreshModeUI();
}
