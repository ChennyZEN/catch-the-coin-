/* Catch the Coin - [v2.0.0] Re dei Pipistrelli (simulazione)
   Script classico (non modulo ES): condivide le variabili globali con gli altri file.

   Il boss non si colpisce sparando: si indebolisce RACCOGLIENDO monete. Ciclo:
   avviso -> attacco -> respiro -> ... -> finestra sicura (pioggia di monete, nessun pipistrello).
   Attacchi (sempre annunciati con icona, testo e suono, e sempre con una via libera):
     raffica  = un'ondata disegnata (stessi schemi della Classic, percorso sicuro garantito)
     sciame   = pipistrelli singoli per qualche secondo, ognuno con la "corsia sicura"
     picchiata = il Re scende in una colonna segnata in rosso (solo con il campo vuoto)
   Sotto il 25% di resistenza: pausa leggibile di 3 s, poi fase 2 (attacchi più rapidi,
   picchiata doppia, scacchiera). La "corruzione" della fase 2 è solo presentazione.
   Tutti i tempi sono in tempo di gioco (si fermano in pausa); le scelte usano il seme della
   modalità (Spedizione o Allenamento), mai quello della Daily. */

const BOSS_SCALE = 3.2; // lo sprite (62x58) disegnato 3,2 volte più grande: ~198x186 px
const BOSS_W = 62 * BOSS_SCALE;
const BOSS_H = 58 * BOSS_SCALE;
const BOSS_HOME_Y = 150; // centro del boss quando sta in alto

function resetBoss() {
  boss.kind = "king"; // [v2.2.0] king | guard (la Sentinella, src/game/guard.js)
  boss.on = false;
  boss.hp = 0;
  boss.max = 0;
  boss.phase = 1;
  boss.step = "intro";
  boss.t = 0;
  boss.attack = "";
  boss.attacksLeft = 0;
  boss.n = 0;
  boss.x = FIELD_W / 2;
  boss.y = BOSS_HOME_Y;
  boss.hoverT = 0;
  boss.diveX = FIELD_W / 2;
  boss.diveY = 0;
  boss.diving = 0;
  boss.dives = 0;
  boss.swarmT = 0;
  boss.coinT = 0;
  boss.coinN = 0;
  boss.hurt = 0;
  boss.lastDive = false;
  boss.corrupt = 0;
  boss.hits = 0;
  boss.time = 0;
  boss.hint = "";
  boss.hintT = 0;
  boss.tutor = false;
  boss.hinted = {};
  boss.pending = "";
  boss.glitchVis = 0; // [v2.0.0] lampo di corruzione dello schermo (solo grafica)
}
function bossPi(arr) {
  return arr[expSoft() ? 0 : boss.phase - 1]; // [v2.1.0] Esploratore: tempi della fase 1 fino alla fine
}
// [v2.1.0] durata di un avviso (Ascensione 5: più breve)
function bossWarnTime(arr) {
  return bossPi(arr) * (expAsc(5) ? CONFIG.ascBossWarn : 1) + expWarnAdd(); // [v2.2.0] "Occhio di falco"
}
// [v2.2.0] durata della finestra sicura (dono "Fiato corto")
function bossWindowTime() {
  return bossPi(CONFIG.bossWindow) + expWindowAdd();
}
function bossMaxHp() {
  if (expSoft()) return CONFIG.expXBossHp;
  return Math.round(CONFIG.bossHp * (expAsc(3) ? CONFIG.ascBossHp : 1));
}
// avvia lo scontro (Spedizione dopo il 3° settore, oppure Allenamento del boss)
function startBoss(phase) {
  resetBoss();
  boss.on = true;
  boss.max = bossMaxHp();
  boss.phase = phase === 2 ? 2 : 1;
  boss.hp = boss.phase === 2 ? Math.floor(boss.max * CONFIG.bossPhase2) : boss.max;
  boss.corrupt = boss.phase === 2 ? 1 : 0;
  boss.step = "intro";
  boss.t = CONFIG.bossIntro;
  boss.y = -BOSS_H;
  boss.attacksLeft = bossPi(CONFIG.bossAttacksPerWindow);
  // mini-tutorial: sempre nell'Allenamento, nella Spedizione solo al primo incontro
  // [v2.1.0] e sempre da Esploratore
  boss.tutor = mode === "practice" || expSoft() || !(stats.codex && stats.codex.boss_king);
  prevTheme = theme;
  theme = 5; // arena: il castello
  themeFade = 0;
  windState = "idle";
  windTarget = 0;
  wavePending = false;
  bannerText = t("boss_name");
  bannerTimer = CONFIG.bossIntro;
  codexSeen("boss_king");
  if (boss.phase === 2) codexSeen("boss_corrupt");
  bossHint("intro");
  SFX.roar();
  shake = 10;
  bossMusicStart(boss.phase);
}
function bossHint(key) {
  if (!boss.tutor || boss.hinted[key]) return;
  boss.hinted[key] = true;
  boss.hint = t("bhint_" + key);
  boss.hintT = 4.5;
}
function bossActiveBats() {
  return items.some((it) => it.bad);
}
// ---- PASSO DEL BOSS (dopo il movimento e le raccolte) ----
function bossUpdate(dt) {
  if (!boss.on || state !== "playing") return;
  if (boss.pending) {
    const p = boss.pending;
    boss.pending = "";
    if (p === "defeat") bossDefeated();
    else if (boss.step !== "transition") bossTransition();
  }
  boss.time += dt;
  boss.hoverT += dt;
  boss.hurt = Math.max(0, boss.hurt - dt);
  boss.hintT = Math.max(0, boss.hintT - dt);
  if (boss.step === "transition")
    boss.corrupt = Math.min(1, boss.corrupt + dt / CONFIG.bossTransition);

  // posizione: in alto oscilla piano; nella finestra sicura scende un po' (stremato)
  if (boss.diving === 0) {
    const homeY = (bossIsGuard() ? GUARD_HOME_Y : BOSS_HOME_Y) + (boss.step === "window" ? 22 : 0);
    const wantX = bossIsGuard()
      ? guardWantX()
      : boss.step === "warn" && boss.attack === "dive"
        ? boss.diveX
        : FIELD_W / 2 + Math.sin(boss.hoverT * 0.8) * 70;
    const k = 1 - Math.exp(-(boss.step === "warn" ? 7 : 2.5) * dt);
    boss.x += (wantX - boss.x) * k;
    boss.y += (homeY - boss.y) * (1 - Math.exp(-3 * dt));
  }

  switch (boss.step) {
    case "intro":
      boss.t -= dt;
      if (boss.t <= 0) bossNext(0.4);
      break;
    case "gap":
      boss.t -= dt;
      // l'attacco successivo parte solo quando i pipistrelli precedenti sono passati
      if (boss.t <= 0 && !bossActiveBats() && !wavePending) {
        if (boss.attacksLeft > 0) bossIsGuard() ? guardAttack() : bossAttack();
        else bossWindow();
      }
      break;
    case "warn":
      boss.t -= dt;
      if (boss.t <= 0) {
        if (boss.attack === "dive") {
          boss.step = "dive";
          boss.diving = 1;
          SFX.dive();
        } else {
          boss.step = "swarm";
          boss.swarmT = bossPi(CONFIG.bossSwarmTime);
          boss.coinT = 0;
        }
      }
      break;
    case "volley":
      // l'ondata parte con il meccanismo normale (wavePending -> spawnWave in update)
      if (!wavePending && !bossActiveBats()) bossNext(bossPi(CONFIG.bossGap));
      break;
    case "swarm":
      boss.swarmT -= dt;
      boss.coinT += dt;
      if (boss.swarmT > 0 && boss.coinT >= (bossIsGuard() ? guardSwarmEvery() : bossPi(CONFIG.bossSwarmEvery))) {
        boss.coinT = 0;
        if (bossIsGuard()) guardSwarmBat();
        else bossSwarmBat();
      }
      if (boss.swarmT <= 0 && !bossActiveBats()) bossNext(bossPi(CONFIG.bossGap));
      break;
    case "dive":
      bossDiveStep(dt);
      break;
    case "window":
      boss.t -= dt;
      boss.coinT += dt;
      if (boss.t > 0 && boss.coinT >= bossPi(CONFIG.bossCoinEvery)) {
        boss.coinT = 0;
        if (bossIsGuard()) guardWindowCoin();
        else bossWindowCoin();
      }
      if (boss.t <= 0) {
        boss.attacksLeft = bossIsGuard() ? CONFIG.guardAttacks : bossPi(CONFIG.bossAttacksPerWindow);
        bossNext(bossPi(CONFIG.bossGap));
      }
      break;
    case "transition":
      boss.t -= dt;
      if (boss.t <= 0) {
        boss.corrupt = 1;
        boss.attacksLeft = bossPi(CONFIG.bossAttacksPerWindow);
        bossNext(0.5);
        bossHint("phase2");
      }
      break;
    case "dying":
      boss.t -= dt;
      boss.y += 60 * dt;
      if (!REDUCED && Math.random() < dt * 14)
        burst(
          boss.x + (Math.random() - 0.5) * BOSS_W * 0.6,
          boss.y + (Math.random() - 0.5) * BOSS_H * 0.5,
          Math.random() < 0.5 ? "#ff1a40" : "#2b0a3d",
          8,
          200
        );
      if (boss.t <= 0) bossFinished();
      break;
  }
}
function bossNext(gap) {
  boss.step = "gap";
  boss.attack = "";
  boss.t = gap;
}
// ---- ATTACCHI ----
function bossAttack() {
  useRng(400000 + boss.n);
  boss.n++;
  boss.attacksLeft--;
  const r = rnd();
  let a = r < 0.45 ? "volley" : r < 0.72 ? "swarm" : "dive";
  if (a === "dive" && boss.lastDive) a = "volley"; // mai due picchiate di fila
  boss.lastDive = a === "dive";
  boss.attack = a;
  if (a === "volley") {
    wavePlan = buildBossVolley();
    waveGap = wavePlan.path[0];
    waveTimer = bossWarnTime(CONFIG.bossWarn);
    wavePending = true;
    boss.step = "volley";
    SFX.warning();
    bossHint("volley");
  } else if (a === "swarm") {
    boss.step = "warn";
    boss.t = bossWarnTime(CONFIG.bossWarn);
    SFX.warning();
    bossHint("swarm");
  } else {
    boss.dives = boss.phase === 2 && !expSoft() ? 2 : 1;
    bossDiveWarn();
  }
}
// raffica (del Re e della Sentinella): uno schema delle ondate classiche con il suo percorso sicuro
function buildBossVolley() {
  const pool = bossIsGuard()
    ? ["wall", "stairs", "arrow", "pincer"]
    : boss.phase === 2 && !expSoft()
      ? ["wall", "stairs", "arrow", "snake", "pincer", "checker"]
      : ["wall", "stairs", "arrow", "snake", "pincer"];
  const tier = expSoft() ? 0 : boss.phase === 2 ? 2 : 1; // [v2.1.0] Esploratore: file più distanziate
  let id = pool[Math.floor(rnd() * pool.length)];
  let built = PATTERNS[id].build(tier);
  const mirror = rnd() < 0.5;
  let rows = mirror ? built.rows.map((r) => ({ bats: r.bats.map((c) => 5 - c) })) : built.rows;
  let bonus = (built.bonus || []).map((b) => ({ row: b.row, col: mirror ? 5 - b.col : b.col }));
  let path = choosePath(rows);
  if (!path) {
    id = "wall";
    built = buildWall();
    rows = built.rows;
    bonus = [];
    path = choosePath(rows);
  }
  return { id, rows, path, bonus, tier };
}
function bossSwarmBat() {
  useRng(410000 + boss.n * 100 + boss.coinN++);
  for (let i = 0; i < 12; i++) {
    const cand = makeItem(freeX(CONFIG.itemSize), pickBatKind());
    if (hasSafeLane(cand)) {
      items.push(cand);
      return;
    }
  }
}
// picchiata: la colonna segue la posizione del personaggio quando parte l'avviso
function bossDiveWarn() {
  boss.attack = "dive";
  boss.step = "warn";
  boss.t = bossWarnTime(CONFIG.bossDiveWarn);
  const half = (BOSS_W * CONFIG.bossDiveHitbox) / 2;
  let x = player.x + player.w / 2;
  if (boss.dives === 1 && boss.phase === 2 && Math.abs(x - boss.diveX) < half) {
    // seconda picchiata della fase 2: mai nella stessa colonna della prima
    x = boss.diveX < FIELD_W / 2 ? boss.diveX + half * 2.2 : boss.diveX - half * 2.2;
  }
  boss.diveX = Math.max(half + 4, Math.min(FIELD_W - half - 4, x));
  SFX.warning();
  bossHint("dive");
}
function bossDiveBox() {
  const w = BOSS_W * CONFIG.bossDiveHitbox;
  const h = BOSS_H * CONFIG.bossDiveHitbox;
  return { x: boss.x - w / 2, y: boss.y + boss.diveY - h / 2, w, h };
}
function bossDiveStep(dt) {
  const maxY = FIELD_H - BOSS_H * 0.45 - BOSS_HOME_Y;
  if (boss.diving === 1) {
    boss.diveY = Math.min(maxY, boss.diveY + CONFIG.bossDiveSpeed * dt);
    if (boss.diveY >= maxY) {
      boss.diving = -1;
      shake = Math.max(shake, 7);
    }
  } else if (boss.diving === -1) {
    boss.diveY = Math.max(0, boss.diveY - CONFIG.bossRiseSpeed * dt);
    if (boss.diveY <= 0) {
      boss.diving = 0;
      boss.dives--;
      if (boss.dives > 0) bossDiveWarn();
      else bossNext(bossPi(CONFIG.bossGap));
      return;
    }
  }
  // [v2.1.0] il contatto con il corpo lo decide takeHits() in update.js, insieme ai pipistrelli
}
// ---- FINESTRA SICURA: piovono monete, ogni moneta raccolta ferisce il Re ----
function bossWindow() {
  boss.step = "window";
  boss.t = bossWindowTime();
  boss.coinT = bossPi(CONFIG.bossCoinEvery); // la prima moneta subito
  boss.coinN = 0;
  SFX.power();
  bossHint(bossIsGuard() ? "chase" : "window");
}
function bossWindowCoin() {
  useRng(420000 + boss.n * 100 + boss.coinN);
  boss.coinN++;
  const kind = boss.coinN % CONFIG.bossGoldEvery === 0 ? "gold" : "coin";
  const size = kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize;
  // le monete partono dal corpo del boss e si allargano sul campo
  const it = makeItem(freeX(size), kind);
  it.y = Math.max(-size, boss.y - size);
  items.push(it);
}
// una moneta raccolta (chiamata dalla raccolta in update)
function bossDamage(kind, cx, cy) {
  if (!boss.on || boss.step === "intro" || boss.step === "transition" || boss.step === "dying")
    return;
  const dmg = expCoinDmg(kind);
  boss.hp = Math.max(0, boss.hp - dmg);
  boss.hurt = 0.22;
  SFX.bossHit();
  // scia di scintille dalla moneta verso il boss (solo grafica)
  if (!lowFx)
    for (let i = 0; i < 6; i++)
      particles.push({
        x: cx,
        y: cy,
        vx: (boss.x - cx) * (1.6 + Math.random() * 0.6),
        vy: (boss.y - cy) * (1.6 + Math.random() * 0.6),
        g: 0,
        life: 0.45,
        max: 0.45,
        size: 3,
        color: kind === "gold" ? "#fff6a8" : "#ffd60a"
      });
  // il cambio di fase avviene al passo del boss (qui siamo dentro la raccolta degli oggetti)
  if (boss.hp <= 0) boss.pending = "defeat";
  else if (!bossIsGuard() && boss.phase === 1 && boss.hp <= boss.max * CONFIG.bossPhase2) boss.pending = "phase2";
}
function bossTransition() {
  boss.phase = 2;
  boss.step = "transition";
  boss.t = CONFIG.bossTransition;
  boss.diving = 0;
  boss.diveY = 0;
  dissolveField();
  if (expSoft()) expGiveShield(); // [v2.1.0]
  bannerText = t("boss_phase2");
  bannerTimer = CONFIG.bossTransition;
  shake = 14;
  punch = 1;
  SFX.roar();
  codexSeen("boss_corrupt");
  bossMusicPhase2();
}
function bossDefeated() {
  boss.step = "dying";
  boss.t = bossIsGuard() ? CONFIG.guardDeath : CONFIG.bossDeath;
  boss.diving = 0;
  boss.diveY = 0;
  dissolveField();
  bannerText = t(bossIsGuard() ? "guard_down" : "boss_down");
  bannerTimer = boss.t;
  shake = 16;
  punch = 1;
  hitStop = Math.max(hitStop, CONFIG.hitStopDeath);
  SFX.bossDie();
}
function bossFinished() {
  if (bossIsGuard()) return guardFinished(); // [v2.2.0]
  if (mode === "practice") {
    practice.bossWon = true;
    boss.on = false;
    return finishPractice();
  }
  expWin();
}
