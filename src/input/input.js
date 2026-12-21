/* Catch the Coin - input da tastiera, mouse e touch
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- INPUT ----
// [v2.1.0] "A" e "a" sono lo stesso tasto: con Maiusc o Bloc Maiusc cambiati tra pressione e rilascio
// la direzione restava premuta. I tasti con un nome (frecce, Enter...) restano come sono.
function keyName(key) {
  return key && key.length === 1 ? key.toLowerCase() : key;
}
function setTargetFromPointer(e) {
  // [v1.8.0] dallo schermo alle coordinate del campo (il canvas copre tutto lo schermo)
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left - view.ox) / view.s;
  targetX = x - player.w / 2;
}

window.addEventListener("keydown", (e) => {
  // [v1.7.2] mentre si scrive nel riquadro dei salvataggi i tasti del gioco non valgono (tranne Esc)
  let tag = e.target && e.target.tagName;
  // [v1.8.1] un cursore (volume, sensibilità) tiene le sue frecce solo se è visibile e la
  // partita è ferma; in gioco o su una schermata nascosta i tasti tornano al gioco
  if (tag === "INPUT" && e.target.type === "range") {
    if (state === "playing" || state === "countdown" || e.target.offsetParent === null) {
      e.target.blur?.();
      tag = "BODY";
    } else if (RANGE_KEYS.includes(e.key)) return;
  } else if ((tag === "TEXTAREA" || tag === "INPUT" || e.target?.isContentEditable) && e.key !== "Escape")
    return;
  // [v1.9.3] anche i link (Instagram in Social): Invio apre il link e basta
  if ((tag === "BUTTON" || tag === "A") && (e.key === " " || e.key === "Enter")) return;
  if ([" ", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault();
  unlockAudio();
  if (e.key === "ArrowUp" && state === "playing") e.preventDefault(); // [v1.9.2]
  keys[keyName(e.key)] = true;
  if (e.repeat) return;
  // [v1.9.2] Dash: W, freccia su o X (solo pressione nuova, non il tasto tenuto)
  if (["w", "W", "ArrowUp", "x", "X"].includes(e.key)) requestDash();
  if ((e.key === " " || e.key === "Enter") && (state === "menu" || state === "gameover")) {
    SFX.click();
    playSelected(); // [v2.1.0] la Spedizione passa dalla sua schermata
  } else if ((e.key === " " || e.key === "Enter") && state === "practice") {
    SFX.click(); // [v1.9.1] Invio o Spazio: riparte la stessa sessione
    if (practice.last && practice.last.boss) startBossPractice(practice.last.boss); // [v2.0.0]
    else startPractice();
  } else if ((e.key === " " || e.key === "Enter") && state === "bosstut") {
    SFX.click(); // [v2.0.0] Invio: parte lo scontro di prova
    startBossPractice(practice.boss);
  }
  // [v2.1.0] schermata della Spedizione: Invio riprende la corsa sospesa o ne inizia una, frecce = livello
  else if ((e.key === " " || e.key === "Enter") && state === "expsetup") {
    SFX.click();
    expSetupEnter();
  } else if (state === "expsetup" && (e.key === "ArrowLeft" || e.key === "ArrowRight"))
    chooseExpLevel(e.key === "ArrowLeft" ? -1 : 1);
  // [v2.0.0] scelta della Spedizione: tasti 1, 2, 3
  if (state === "expchoice" && e.key >= "1" && e.key <= "3") chooseExpCard(Number(e.key) - 1);
  if (state === "bosstut" && (e.key === "ArrowLeft" || e.key === "ArrowRight"))
    bossTutorialStep(e.key === "ArrowLeft" ? -1 : 1);
  if (
    (e.key === "p" || e.key === "P" || e.key === "Escape") &&
    (state === "playing" || state === "countdown" || state === "paused")
  ) {
    togglePause();
  }
  if (
    e.key === "Escape" &&
    (state === "skins" ||
      state === "howto" ||
      state === "stats" ||
      state === "settings" ||
      state === "progress" ||
      state === "expsetup") // [v2.1.0]
  )
    goToMenu();
  // [v1.7.2] Esc nelle schermate nuove
  else if (e.key === "Escape" && (state === "access" || state === "data" || state === "social"))
    goTo("settings"); // [v1.9.3] anche Social
  else if (e.key === "Escape" && state === "practice") leavePractice(); // [v1.9.1]
  else if (e.key === "Escape" && state === "bosstut") goTo("practice"); // [v2.0.0]
  else if (e.key === "Escape" && (state === "welcome" || state === "codex"))
    extHook("welcome", "escape");
  if (state === "menu" && e.key >= "1" && e.key <= "5") selectMode(MODES[Number(e.key) - 1]); // [v2.0.0] 5 = Spedizione
  if (e.key === "m" || e.key === "M") toggleSound();
  if (e.key === "f" || e.key === "F") toggleFullscreen();
});
window.addEventListener("keyup", (e) => {
  keys[keyName(e.key)] = false;
});

canvas.addEventListener("pointermove", (e) => {
  if (state === "playing" || state === "countdown") setTargetFromPointer(e);
});
canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  if (state === "playing" || state === "countdown") setTargetFromPointer(e);
});

// [v1.9.2] pulsante DASH sui touch: reagisce al tocco (non al clic) e non sposta il personaggio
el.dashBtn?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  e.stopPropagation();
  unlockAudio();
  requestDash();
});
window.addEventListener("blur", pauseOnFocusLoss);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseOnFocusLoss();
});
