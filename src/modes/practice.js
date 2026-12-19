/* Catch the Coin - modalità Allenamento
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- [v1.9.1] ALLENAMENTO ----
// Sessione isolata: un'ondata esistente a uno stage scelto, ripetuta con lo stesso seme.
// Nessuna scrittura su record, XP, missioni, obiettivi, skin, Codex, statistiche o Daily.
function practiceMinStage(id) {
  const p = PATTERNS[id];
  return (p.fairFrom ?? p.from) + 1; // primo stage in cui l'ondata compare in Classic
}
function setPractice(pattern, stageNum, variant) {
  if (PATTERNS[pattern]) practice.pattern = pattern;
  const min = practiceMinStage(practice.pattern);
  const s = Number.isFinite(stageNum) ? Math.round(stageNum) : practice.stage;
  practice.stage = Math.max(min, Math.min(CONFIG.practiceStageMax, s));
  if (Number.isFinite(variant)) practice.variant = Math.max(1, Math.round(variant));
  renderPractice();
}
function startPractice() {
  mode = "practice";
  practice.boss = 0; // [v2.0.0]
  practiceSeed = hashString(
    "ctc-practice-" + practice.pattern + "-" + practice.stage + "-" + practice.variant
  );
  resetGame();
  stage = practice.stage - 1;
  coinsCaught = stage * CONFIG.stageSize; // stessa velocità e caduta dello stage in Classic
  theme = prevTheme = stage % BIOMES;
  practice.clears = 0;
  practice.perfect = 0;
  practice.wave = 0;
  practice.live = false;
  practice.next = 0;
  restartGameMusic();
  applyMusicRate();
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
}
function practiceWave() {
  if (practice.boss) return startBoss(practice.boss); // [v2.0.0] il Re parte al VIA
  practice.wave++;
  practice.live = true;
  startStage(); // stesso seme per ogni ripetizione: stessa ondata
}
function updatePractice(dt) {
  if (practice.boss) return; // [v2.0.0] lo scontro lo guida src/game/boss.js
  if (practice.live) {
    if (!wavePending && !items.some((it) => it.bad)) {
      practice.live = false;
      practice.clears++;
      practice.next = CONFIG.practiceGap;
      popup(FIELD_W / 2, 250, t("pr_clear"), NEON.gold);
      SFX.gold();
    }
  } else if (practice.next > 0) {
    practice.next -= dt;
    if (practice.next <= 0) practiceWave();
  }
}
function registerPerfectDodge() {
  perfectRun++;
  if (mode === "practice") practice.perfect++;
  const cx = player.x + player.w / 2;
  // due pipistrelli insieme: una sola scritta "x2"
  const last = popups.find((p) => p.group === "perfect" && p.max - p.life < HUD.groupWindow);
  if (last) {
    last.hits++;
    last.text = t("perfect") + " x" + last.hits;
    last.life = last.max;
  } else {
    popups.push({
      x: cx,
      y: player.y - 26,
      text: t("perfect"),
      color: "#ffffff",
      life: 0.9,
      max: 0.9,
      group: "perfect",
      hits: 1
    });
  }
  rings.push({ x: cx, y: player.y + player.h / 2, r: 18, life: 0.45, max: 0.45 });
  SFX.perfect();
}
// fine della sessione (colpito o uscita dalla pausa): si torna alla scelta dell'ondata
function finishPractice(quit) {
  practice.last = { clears: practice.clears, perfect: practice.perfect, waves: practice.wave };
  if (practice.boss) {
    // [v2.0.0] riepilogo dello scontro di prova (niente record, ricompense o Codex)
    practice.last = {
      boss: practice.boss,
      won: practice.bossWon,
      hp: boss.max ? Math.ceil((boss.hp / boss.max) * 100) : 100,
      sec: Math.round(boss.time)
    };
    resetBoss();
  }
  practice.live = false;
  state = "practice";
  if (!quit) SFX.gameover();
}
function leavePractice() {
  mode = selectedMode;
  goToMenu();
}
function renderPractice() {
  document
    .querySelectorAll(".pr-wave")
    .forEach((b) => b.classList.toggle("selected", b.dataset.pattern === practice.pattern));
  $("pr-stage").textContent = practice.stage;
  $("pr-seed").textContent = "#" + practice.variant;
  const l = practice.last;
  $("pr-last").textContent = !l
    ? t("pr_none")
    : l.boss // [v2.0.0]
      ? l.won
        ? t("pr_boss_won").replace("{s}", l.sec)
        : t("pr_boss_lost").replace("{p}", l.hp)
      : t("pr_last").replace("{c}", l.clears).replace("{p}", l.perfect);
  $("btn-pause-menu").textContent = t(mode === "practice" ? "pr_exit" : "menu");
}

// ---- [v2.0.0] ALLENAMENTO DEL BOSS E MINI-TUTORIAL ----
// Stesse regole dell'Allenamento: seme proprio, nessuna scrittura su record, XP, obiettivi,
// skin o Codex. Niente Dash. Si può partire dalla fase 1 o direttamente dalla fase 2.
const BOSS_TUT_STEPS = 5;
function openBossTutorial(phase) {
  practice.boss = phase === 2 ? 2 : 1;
  practice.tutStep = 0;
  state = "bosstut";
}
function renderBossTutorial() {
  const s = practice.tutStep;
  $("btut-step").textContent = s + 1 + " / " + BOSS_TUT_STEPS;
  $("btut-title").textContent = t("btut_t" + (s + 1));
  $("btut-text").textContent = t("btut_" + (s + 1));
  $("btn-btut-prev").classList.toggle("hidden", s === 0);
  $("btn-btut-next").classList.toggle("hidden", s >= BOSS_TUT_STEPS - 1);
  document.querySelectorAll(".btut-pic").forEach((n) => n.classList.toggle("hidden", Number(n.dataset.step) !== s + 1));
}
function bossTutorialStep(d) {
  practice.tutStep = Math.max(0, Math.min(BOSS_TUT_STEPS - 1, practice.tutStep + d));
  renderBossTutorial();
}
function startBossPractice(phase) {
  const p = phase === 2 ? 2 : phase === 1 ? 1 : practice.boss || 1;
  mode = "practice";
  practiceSeed = hashString("ctc-practice-boss-" + p + "-" + practice.variant);
  resetGame();
  practice.boss = p;
  practice.bossWon = false;
  // stessa difficoltà della Spedizione davanti al boss (9 stage, 180 monete)
  stage = CONFIG.expStagesPerSector * CONFIG.expSectors;
  coinsCaught = stage * CONFIG.stageSize;
  theme = prevTheme = 5;
  practice.clears = 0;
  practice.perfect = 0;
  practice.wave = 0;
  practice.live = false;
  practice.next = 0;
  restartGameMusic();
  applyMusicRate();
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
}
