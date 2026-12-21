/* Catch the Coin - [v2.1.0] livelli della Spedizione e schermata prima della corsa
   Script classico (non modulo ES), caricato dopo src/modes/expedition.js.

   -1 Esploratore: per chi inizia. Corsa più corta, curva più morbida, uno scudo a ogni stage, Re più
      debole. Record e conteggi a parte; niente ricompense del Re (skin, titoli, obiettivo, XP extra).
    0 Normale: la Spedizione di sempre.
    1-5 Ascensione: si sblocca vincendo il livello precedente. Ogni livello aggiunge un malus fisso a
      quelli già attivi e dà un titolo. I valori sono in CONFIG (expX... e asc...). */
const EXP_ASC_MAX = 5;
const ROMAN = ["", "I", "II", "III", "IV", "V"];

// ---- REGOLE DEL LIVELLO (neutre fuori dalla Spedizione) ----
function expSoft() {
  return expOn() && exped.level < 0;
}
function expAsc(n) {
  return expOn() && exped.level >= n;
}
function expCurve() {
  return expSoft() ? CONFIG.expXCurve : 1;
}
function expStageCoins(level) {
  return level < 0 ? CONFIG.expXStageSize : CONFIG.expStageSize;
}
// livello più alto che si può scegliere
function expMaxLevel() {
  if (UNLOCK_ALL) return EXP_ASC_MAX;
  return bossWins() > 0 ? Math.min(EXP_ASC_MAX, stats.expx.asc + 1) : 0;
}
function expLevelChosen() {
  return Math.max(-1, Math.min(expMaxLevel(), settings.expLevel));
}
function expLevelName(level) {
  return level < 0 ? t("lvl_x") : level === 0 ? t("lvl_0") : t("lvl_asc") + " " + ROMAN[level];
}

// ---- SCHERMATA ----
function playSelected() {
  if (selectedMode === "expedition" && state !== "gameover") goTo("expsetup");
  else startGame();
}
function chooseExpLevel(d) {
  settings.expLevel = Math.max(-1, Math.min(expMaxLevel(), expLevelChosen() + d));
  saveSettings();
  renderExpSetup();
}
function expSetupEnter() {
  if (!loadRunSave() || !resumeRun()) startGame();
}
function renderExpSetup() {
  const level = expLevelChosen();
  const max = expMaxLevel();
  const save = loadRunSave();
  $("exp-resume-box").classList.toggle("hidden", !save);
  if (save)
    $("exp-resume-text").textContent = t("exp_resume_info")
      .replace("{level}", expLevelName(save.level))
      .replace("{where}", save.phase === "boss" ? t("boss_name") : t("exp_sector") + " " + ((save.phase === "choice" ? save.sector + 1 : save.sector) + 1))
      .replace("{p}", save.score);
  $("exp-level-name").textContent = expLevelName(level);
  $("btn-exp-minus").disabled = level <= -1;
  $("btn-exp-plus").disabled = level >= max;
  const box = $("exp-level-info");
  box.textContent = "";
  const line = (text, cls) => {
    const p = document.createElement("p");
    p.textContent = text;
    if (cls) p.className = cls;
    box.appendChild(p);
  };
  if (level < 1) line(t(level < 0 ? "lvld_x" : "lvld_0"));
  for (let n = 1; n <= level; n++) line("− " + t("ascd_" + n), n === level ? "exp-down" : "exp-down exp-old");
  $("exp-level-lock").textContent =
    level === max && max < EXP_ASC_MAX ? t("exp_unlock").replace("{name}", expLevelName(max)).replace("{next}", expLevelName(max + 1)) : "";
  $("exp-level-best").textContent = t("record") + ": " + bestFor("expedition");
  $("exp-new-warn").textContent = save ? t("exp_new_warn") : "";
}
