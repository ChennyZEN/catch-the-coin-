/* Catch the Coin - pulsanti HTML e schermate
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- PULSANTI HTML ----
function onClick(id, action) {
  const b = $(id);
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    action();
    b.blur();
  });
}
onClick("btn-start", () => {
  if (settings.autoFullscreen && IS_TOUCH) enterFullscreen(); // [v1.8.0] solo dopo un tocco
  playSelected(); // [v2.1.0]
});
onClick("btn-fullscreen", toggleFullscreen); // [v1.8.0]
onClick("btn-skins", () => goTo("skins"));
onClick("btn-howto", () => goTo("howto"));
onClick("btn-stats", () => goTo("stats"));
onClick("btn-settings", () => goTo("settings"));
onClick("btn-progress", () => goTo("progress")); // [v1.7.1]
onClick("btn-progress-back", goToMenu);
// [v1.7.2] schermate aperte da Impostazioni (il contenuto è in options.js)
onClick("btn-access", () => goTo("access"));
onClick("btn-data", () => goTo("data"));
onClick("btn-access-back", () => goTo("settings"));
onClick("btn-data-back", () => goTo("settings"));
onClick("btn-social", () => goTo("social")); // [v1.9.3]
onClick("btn-social-back", () => goTo("settings"));
onClick("btn-skins-back", goToMenu);
onClick("btn-howto-back", goToMenu);
onClick("btn-stats-back", goToMenu);
onClick("btn-settings-back", goToMenu);
onClick("btn-sound", toggleSound);
onClick("btn-biomefx", () => {
  settings.biomeFx = !settings.biomeFx;
  saveSettings();
  refreshFxButton();
});
onClick("btn-resume", togglePause);
onClick("btn-pause-menu", () => (mode === "practice" ? finishPractice(true) : goToMenu())); // [v1.9.1]
// [v2.0.0] Spedizione: abbandono dalla scelta (i bonus della corsa vanno persi, nessun record)
onClick("btn-exp-quit", () => {
  clearRunSave(); // [v2.1.0]
  goToMenu();
});
// [v2.1.0] salva ed esci (la corsa è già salvata), schermata della Spedizione
onClick("btn-exp-save", goToMenu);
onClick("btn-exp-resume", resumeRun);
onClick("btn-exp-start", startGame);
onClick("btn-exp-minus", () => chooseExpLevel(-1));
onClick("btn-exp-plus", () => chooseExpLevel(1));
onClick("btn-exp-back", goToMenu);
// [v2.0.0] Allenamento del boss e mini-tutorial
onClick("btn-pr-boss1", () => openBossTutorial(1));
onClick("btn-pr-boss2", () => openBossTutorial(2));
onClick("btn-btut-prev", () => bossTutorialStep(-1));
onClick("btn-btut-next", () => bossTutorialStep(1));
onClick("btn-btut-start", () => startBossPractice(practice.boss));
onClick("btn-btut-back", () => goTo("practice"));
onClick("btn-retry", startGame);
onClick("btn-over-menu", goToMenu);
onClick("btn-pause", togglePause);
// [v1.9.1] Allenamento
onClick("btn-practice", () => goTo("practice"));
onClick("btn-practice-start", startPractice);
onClick("btn-practice-back", leavePractice);
onClick("btn-pr-minus", () => setPractice(practice.pattern, practice.stage - 1));
onClick("btn-pr-plus", () => setPractice(practice.pattern, practice.stage + 1));
onClick("btn-pr-seed", () => setPractice(practice.pattern, practice.stage, practice.variant + 1));
document.querySelectorAll(".pr-wave").forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    setPractice(b.dataset.pattern, practice.stage);
    b.blur();
  })
);

modeBtns.forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    selectMode(b.dataset.mode);
    b.blur();
  })
);
langBtns.forEach((b) =>
  b.addEventListener("click", () => {
    unlockAudio();
    SFX.click();
    setLang(b.dataset.lang);
    b.blur();
  })
);
el.resetBtn.addEventListener("click", () => {
  unlockAudio();
  SFX.click();
  if (!resetArmed) {
    resetArmed = true;
    el.resetBtn.textContent = t("reset_confirm");
    resetTimer = setTimeout(disarmReset, 3000);
  } else {
    disarmReset();
    resetData();
  }
  el.resetBtn.blur();
});
