/* Catch the Coin - logica di gioco (update)
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- LOGICA ----
function movePlayer(dt) {
  const maxSpeed = currentPlayerSpeed();
  let dir = 0;
  if (keys["ArrowLeft"] || keys["a"]) dir -= 1; // [v2.1.0] le lettere arrivano sempre minuscole (input.js)
  if (keys["ArrowRight"] || keys["d"]) dir += 1;
  if (dir !== 0) dash.face = dir; // [v1.9.2]
  else if (Math.abs(player.vx) > 20) dash.face = Math.sign(player.vx);
  if (updateDash(dt, dir)) return; // [v1.9.2] durante lo scatto il movimento normale è sospeso

  let desired = 0;
  if (dir !== 0) {
    desired = dir * maxSpeed;
    targetX = null;
  } else if (targetX !== null) {
    const diff = targetX - player.x;
    desired =
      Math.abs(diff) < 0.5
        ? 0
        : Math.max(-maxSpeed, Math.min(maxSpeed, diff * CONFIG.followGain * settings.sensitivity)); // [v1.7.2]
  }

  player.vx += (desired - player.vx) * (1 - Math.exp(-CONFIG.accel * dt));
  if (desired === 0 && Math.abs(player.vx) < 1) player.vx = 0;
  player.x += (player.vx + windCur) * dt; // [v1.7.0] il vento spinge il personaggio

  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  } else if (player.x > FIELD_W - player.w) {
    player.x = FIELD_W - player.w;
    player.vx = 0;
  }

  const targetLean = Math.max(-1, Math.min(1, player.vx / maxSpeed)) * 0.2;
  player.lean += (targetLean - player.lean) * Math.min(1, dt * 12);

  dustTimer -= dt;
  if (!lowFx && Math.abs(player.vx) > 260 && dustTimer <= 0) {
    dustTimer = 0.045;
    particles.push({
      x: player.x + player.w / 2 - Math.sign(player.vx) * player.w * 0.3,
      y: player.y + player.h - 2,
      vx: -player.vx * 0.12,
      vy: -15 - Math.random() * 25,
      g: 0,
      life: 0.28,
      max: 0.28,
      size: 2 + Math.random() * 2,
      color: "#cbb8ff"
    });
  }
}

function pickPowerup(it) {
  const cx = it.x + it.size / 2;
  const cy = it.y + it.size / 2;
  activatePowerup(it.kind);
  if (mode !== "practice") stats.powerups++; // [v1.9.1]
  run.powerups++;
  player.pop = 1.2;
  burst(cx, cy, "#ffffff", 14);
  popup(cx, cy, t(it.kind), "#ffffff");
}
/* [v2.1.0] COLPI DEL PASSO. Prima si raccolgono tutti i pericoli che toccano il personaggio (pipistrelli
   e corpo del Re in picchiata), poi resolveHits() (src/game/rules.js) decide in un colpo solo:
   l'ordine degli oggetti nell'array non conta più. Uno scudo toccato nello stesso passo vale subito.
   Restituisce true se il colpo è fatale: monete, sfiori e avanzamenti dello stesso passo non contano,
   nemmeno l'ultima moneta contro il Re. */
function takeHits(pBox, itemBox) {
  const touching = (it) => !(it.delay > 0) && overlaps(pBox, itemBox(it));
  const bats = items.filter((it) => it.bad && touching(it));
  const body = boss.on && boss.step === "dive" && !playerHidden && overlaps(pBox, bossDiveBox());
  if (!bats.length && !body) return false;
  for (const it of items.filter((o) => o.kind === "shield" && touching(o))) {
    pickPowerup(it);
    items.splice(items.indexOf(it), 1);
  }
  // più in basso = arrivato prima: serve solo a disegnare gli effetti sempre nello stesso punto
  bats.sort((a, b) => b.y - a.y || a.x - b.x);
  const res = resolveHits({
    threats: (body ? ["body"] : []).concat(bats.map(() => "bat")),
    invulnerable: invuln > 0,
    shield,
    timed: mode === "time",
    secondWind: expSecondWindReady(),
    lives
  });
  shield = res.shield;
  lives = res.lives;
  let n = 0;
  for (const { threat, result } of res.hits) {
    const it = threat === "bat" ? bats[n++] : null;
    if (result === "pass") continue;
    const cx = it ? it.x + it.size / 2 : player.x + player.w / 2;
    const cy = it ? it.y + it.size / 2 : player.y + player.h / 2;
    if (it) items.splice(items.indexOf(it), 1);
    else if (result === "hurt") boss.hits++;
    hitEffects(result, cx, cy, !it);
  }
  return res.dead;
}
// conseguenze di un colpo già deciso: tempi, combo, suoni, scintille
function hitEffects(result, cx, cy, fromBody) {
  if (result === "shield") {
    run.shieldSaves++;
    expAegisBreak(); // [v2.2.0] "Egida"
    if (fromBody) invuln = 1; // il Re resta addosso per qualche passo: lo scudo vale per tutto il contatto
    SFX.shieldBreak();
    burst(cx, cy, "#4cc9f0", 20);
    popup(cx, cy, t("shield") + "!", "#4cc9f0");
    shake = 6;
    hitStop = Math.max(hitStop, CONFIG.hitStopShield);
    vibrate(80); // [v1.7.2]
    checkAch();
  } else if (result === "time") {
    timeLeft = Math.max(0, timeLeft - CONFIG.timePenalty);
    invuln = CONFIG.invulnTime;
    if (!feverActive()) feverMeter *= 0.5;
    SFX.hit();
    burst(cx, cy, "#f72585", 18);
    popup(player.x + player.w / 2, player.y, "-" + CONFIG.timePenalty + "s", "#ff4d6d");
    shake = 8;
    flash = 0.5;
    streak = 0;
    vibrate(120); // [v1.7.2]
  } else if (result === "second") {
    expSecondWind(cx, cy); // [v2.0.0] "Ultimo respiro" (una volta per corsa)
  } else {
    SFX.hit();
    burst(cx, cy, "#f72585", 18);
    shake = 10;
    flash = 0.8;
    streak = 0;
  }
}

function update(dt) {
  // [v1.7.0] fermo immagine: la logica si ferma per un istante
  if (hitStop > 0 && (state === "playing" || state === "dying")) {
    hitStop -= dt;
    return;
  }
  if (state === "countdown") {
    movePlayer(dt);
    countdown -= dt;
    const n = Math.ceil(countdown);
    if (n > 0 && n !== lastCount) {
      lastCount = n;
      SFX.tick();
    }
    if (countdown <= 0) {
      state = "playing";
      goFlash = 0.6;
      SFX.go();
      if (mode === "practice") practiceWave(); // [v1.9.1] la prima ondata parte al VIA
      else if (mode === "expedition") expAfterCountdown(); // [v2.0.0] il nuovo settore parte al VIA
    }
    updateEffects(dt);
    return;
  }
  if (state === "dying") {
    dyingTimer -= dt;
    const sdt = dt * CONFIG.deathSlow; // morte al rallentatore
    updateEffects(sdt);
    updateShards(sdt);
    if (dyingTimer <= 0) finishGame();
    return;
  }
  if (state !== "playing") return;

  updateEffects(dt);
  movePlayer(dt);
  runTime += dt;
  if (mode !== "practice") extHook("welcome", "tick", dt); // [v1.7.2] suggerimenti della prima volta
  invuln = Math.max(0, invuln - dt);
  const hadMagnet = magnetTimer > 0, // [v1.8.3]
    hadSlow = slowTimer > 0;
  magnetTimer = Math.max(0, magnetTimer - dt);
  slowTimer = Math.max(0, slowTimer - dt);
  if (hadMagnet && magnetTimer === 0) bonusOver("magnet");
  if (hadSlow && slowTimer === 0) bonusOver("slow");
  slowCur +=
    ((slowTimer > 0 ? CONFIG.slowFactor : 1) - slowCur) * (1 - Math.exp(-CONFIG.slowEase * dt));
  calmTimer = Math.max(0, calmTimer - dt);
  grazeTimer = Math.max(0, grazeTimer - dt);
  if (grazeTimer === 0) grazeChain = 0;

  // frenesia in corso
  if (feverTimer > 0) {
    feverTimer -= dt;
    feverMeter = Math.max(0, feverTimer / feverDuration()); // [v2.0.0] durata con i doni
    if (feverTimer <= 0) {
      feverTimer = 0;
      feverMeter = 0;
      bonusOver("fever"); // [v1.8.3]
      SFX.feverEnd();
      applyMusicRate();
    }
  }

  updateWind(dt);
  updateBonusAlerts(); // [v1.8.3]

  if (mode === "time" || mode === "zen") {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      endRun("time");
      return;
    }
  }

  if (wavePending) {
    waveTimer -= dt;
    if (waveTimer <= 0) {
      wavePending = false;
      spawnWave();
    }
  }

  // [v1.9.1] in Allenamento arrivano solo gli oggetti dell'ondata scelta
  // [v2.0.0] in Spedizione niente oggetti casuali tra un settore e l'altro e contro il boss
  if (mode !== "practice" && !expBlocksSpawn()) {
    spawnTimer += dt;
    if (spawnTimer >= currentSpawnInterval()) {
      spawnTimer = 0;
      const count = Math.random() < CONFIG.burstChance ? 2 + Math.floor(Math.random() * 2) : 1;
      for (let i = 0; i < count; i++) spawnItem();
    }
  }

  const fall = currentFall() * slowCur;
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const magR = CONFIG.magnetRadius * magnetRadiusMul() * (feverActive() ? CONFIG.feverMagnetMul : 1);
  const magP = CONFIG.magnetPull * (feverActive() ? 1.3 : 1);
  const magnetOn = magnetTimer > 0 || feverActive();
  for (const it of items) {
    if (it.delay > 0) {
      it.delay -= dt;
      continue;
    }
    it.age += dt;
    if (it.bad && !it.seen) {
      it.seen = true; // [v1.7.2] il pipistrello è comparso: scheda del Codex
      codexSeen(it.kind);
    }
    it.y += fall * it.speedMul * dt;
    if (it.kind === "hop") it.x = hopX(it.baseX, it.hopTo, it.y); // [v2.2.0]
    if (it.kind === "zig") it.x = it.baseX + Math.sin(it.age * 3.2 + it.phase) * it.amp;
    if (magnetOn && (it.kind === "coin" || it.kind === "gold")) {
      const dx = pcx - (it.x + it.size / 2);
      const dy = pcy - (it.y + it.size / 2);
      const dist = Math.hypot(dx, dy);
      if (dist < magR && dist > 1) {
        it.x += (dx / dist) * magP * dt;
        it.y += (dy / dist) * magP * dt;
      }
    }
  }

  const pBox = box(player.x, player.y, player.w, player.h, CONFIG.playerHitbox);
  const batScale = batHitboxNow(); // [v2.1.0] letta una volta: non cambia a metà del passo
  const net = expNetPx(); // [v2.2.0] "Rete larga": gli oggetti buoni si prendono da più lontano, ai lati
  const itemBox = (it) => {
    if (it.bad) return box(it.x, it.y, it.size, it.size, batScale);
    const b = box(it.x, it.y, it.size, it.size, CONFIG.coinHitbox);
    b.x -= net;
    b.w += net * 2;
    return b;
  };
  if (takeHits(pBox, itemBox)) return endRun("bat"); // [v2.1.0] colpo fatale: il resto del passo non conta
  items = items.filter((it) => {
    if (it.delay > 0) return true;
    const iBox = itemBox(it);
    if (overlaps(pBox, iBox)) {
      const cx = it.x + it.size / 2;
      const cy = it.y + it.size / 2;
      if (it.bad) {
        return true; // passato durante l'invulnerabilità (i colpi li ha già risolti takeHits)
      } else if (it.power) {
        pickPowerup(it);
      } else {
        // [v1.9.1] in Allenamento la difficoltà resta quella scelta e le statistiche non cambiano
        const practicing = mode === "practice";
        if (!practicing && !boss.on) coinsCaught++; // [v2.0.0] contro il boss la difficoltà resta ferma
        streak++;
        run.coins++;
        if (!practicing) {
          stats.coins++;
          stats.bestStreak = Math.max(stats.bestStreak, streak);
        }
        run.bestStreak = Math.max(run.bestStreak, streak); // [v1.7.1]
        codexSeen(it.kind); // [v1.7.2] moneta o moneta d'oro
        if (streak === comboStepNow()) codexSeen("combo");
        // [v2.1.0] patto dell'avidità: +50% esatto, il mezzo punto passa alla raccolta successiva
        const value = expPoints(coinPoints(it.kind) * scoreMult());
        score += value;
        player.pop = it.kind === "gold" ? 1.3 : 1;
        if (it.kind === "gold") {
          if (!practicing) stats.gold++;
          run.gold++;
          SFX.gold();
          hitStop = Math.max(hitStop, CONFIG.hitStopGold);
          vibrate(20); // [v1.7.2]
          burst(cx, cy, "#fff6a8", 18);
          collectPopup(cx, cy, value, true); // [v1.8.3] raccolte ravvicinate raggruppate
        } else {
          SFX.collect(Math.pow(2, Math.min(streak, 12) / 12));
          burst(cx, cy, "#ffd60a", 10);
          collectPopup(cx, cy, value, false); // [v1.8.3]
        }
        addFever(it.kind === "gold" ? CONFIG.feverGold : CONFIG.feverCoin);
        if (boss.on) bossDamage(it.kind, cx, cy); // [v2.0.0] ogni moneta ferisce il Re
        if (Math.floor(coinsCaught / stageSizeNow()) > stage) {
          stage = Math.floor(coinsCaught / stageSizeNow()); // [v2.0.0] stage più lunghi in Spedizione
          if (mode === "expedition") expStageReached(); // [v2.0.0] settori e boss
          else startStage();
        }
        checkSkinUnlocks();
        checkAch();
      }
      return false;
    }

    // [v1.9.1] un passaggio durante l'invulnerabilità non conta come Perfect Dodge
    if (it.bad && invuln > 0) it.noPerfect = true;
    // [v1.9.2] nemmeno un passaggio durante lo scatto (pipistrello all'altezza del personaggio)
    if (it.bad && dash.moved && iBox.y < pBox.y + pBox.h && iBox.y + iBox.h > pBox.y)
      it.noPerfect = true;
    // [v1.7.0] near-miss: misura la distanza minima mentre il pipistrello ti passa accanto
    if (it.bad && !it.grazed && invuln <= 0) {
      if (iBox.y < pBox.y + pBox.h && iBox.y + iBox.h > pBox.y) {
        const gapX = Math.max(pBox.x - (iBox.x + iBox.w), iBox.x - (pBox.x + pBox.w), 0);
        if (gapX < it.minGap) it.minGap = gapX;
      } else if (iBox.y >= pBox.y + pBox.h) {
        it.grazed = true; // controllato una volta sola
        // [v1.9.1] Perfect Dodge: il pipistrello è passato del tutto, senza impatto, a non più di
        // perfectDodgeDist px dal bordo della hitbox. Uno per pipistrello. Solo scritta e suono:
        // nelle modalità lo sfioro dà gli stessi punti di prima; in Allenamento nessun punto.
        const perfect = !it.noPerfect && it.minGap <= CONFIG.perfectDodgeDist;
        const graze = it.minGap > 0 && it.minGap <= CONFIG.grazeDist;
        if (mode === "practice" ? perfect : perfect && !graze) registerPerfectDodge();
        else if (graze) registerGraze(perfect);
      }
    }

    if (it.y > FIELD_H) {
      if (it.kind === "coin" || it.kind === "gold") {
        streak = expMissStreak(streak); // [v2.2.0] 0, o la metà con "Mano ferma"
        if (!feverActive()) feverMeter = Math.max(0, feverMeter - CONFIG.feverMissLoss);
      }
      return false;
    }
    return true;
  });

  if (mode === "practice") updatePractice(dt); // [v1.9.1]
  if (boss.on) bossUpdate(dt); // [v2.0.0] Re dei Pipistrelli
  if (mode === "expedition") expUpdate(dt); // [v2.0.0] settori e scelte
}
