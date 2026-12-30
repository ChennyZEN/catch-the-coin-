/* Catch the Coin - [v2.0.0] modalità Spedizione (roguelite)
   Script classico (non modulo ES): condivide le variabili globali con gli altri file e va
   caricato nell'ordine di index.html (dopo src/ui/menu.js, perché aggiunge obiettivi ad ACH).

   Una corsa: 3 settori da 3 stage della curva Classic, dopo i primi due una scelta fra 3 carte
   (doni o patti con un malus), poi il Re dei Pipistrelli (src/game/boss.js).
   Regole: seme proprio (stesso seme + stesse scelte = stessa corsa), niente Dash, record e
   statistiche separati (stats.best.expedition e stats.exped), i bonus valgono solo per la corsa
   e spariscono a morte o abbandono (lo stato viene ricreato da startExpedition).
   Fuori dalla Spedizione tutte le funzioni exp...() restituiscono valori neutri (1, 0, false):
   le altre modalità non cambiano. */

// ---- CATALOGO DELLE CARTE (limiti espliciti: "max" = quante volte si può prendere) ----
// type: boon (dono) | rare (dono raro) | pact (patto: bonus + malus)
const EXP_CARDS = [
  { id: "b_magnet", type: "boon", max: 2 }, // magnete: raggio +30% e +2 s
  { id: "b_shield", type: "boon", max: 1 }, // scudo all'inizio di ogni settore e del boss
  { id: "b_gold", type: "boon", max: 2 }, // monete d'oro x1,5
  { id: "b_slow", type: "boon", max: 2 }, // rallenty +2 s
  { id: "b_graze", type: "boon", max: 2 }, // sfiori +2 punti e +50% carica di Frenesia
  { id: "b_fever", type: "boon", max: 2 }, // Frenesia +2 s
  { id: "b_breath", type: "boon", max: 1 }, // +1 s di respiro dopo ogni ondata
  { id: "b_swift", type: "boon", max: 2 }, // velocità +10%
  { id: "b_strike", type: "boon", max: 1 }, // contro il Re l'oro toglie 2 punti in più
  { id: "b_luck", type: "boon", max: 2 }, // power-up +60%
  // [v2.2.0] since: 2 = carte nuove (le offerte lasciate aperte con la v2.1.0 non le contengono)
  { id: "b_combo", type: "boon", max: 1, since: 2 }, // Mano ferma: una moneta persa dimezza la combo, non la azzera
  { id: "b_net", type: "boon", max: 2, since: 2 }, // Rete larga: monete e power-up si prendono da più lontano
  { id: "b_eye", type: "boon", max: 1, since: 2 }, // Occhio di falco: tutti gli avvisi durano 0,3 s in più
  { id: "b_spark", type: "boon", max: 1, since: 2 }, // Scintilla: settori e Re iniziano con mezza Frenesia
  { id: "b_window", type: "boon", max: 1, since: 2 }, // Fiato corto: finestra sicura 0,8 s più lunga
  { id: "r_second", type: "rare", max: 1 }, // sopravvivi a un colpo (una volta)
  { id: "r_midas", type: "rare", max: 1, since: 2 }, // Tocco d'oro: in Frenesia ogni moneta vale 5 punti
  { id: "r_aegis", type: "rare", max: 1, since: 2 }, // Egida: lo scudo rotto torna dopo 20 s
  { id: "p_greed", type: "pact", max: 1 }, // +50% punti, ma i pipistrelli cadono il 12% più veloci
  { id: "p_blood", type: "pact", max: 1 }, // ogni moneta toglie 1 punto in più al Re, ma niente scudi
  { id: "p_shadow", type: "pact", max: 1 }, // Frenesia carica il doppio, ma è sempre buio
  { id: "p_haste", type: "pact", max: 1 }, // velocità +25%, ma gli oggetti arrivano il 15% più spesso
  { id: "p_storm", type: "pact", max: 1 }, // oro x2, ma il vento soffia in ogni settore
  // [v2.2.0] combo ogni 3 monete invece di 5, ma il doppio dei guizzi
  { id: "p_pack", type: "pact", max: 1, since: 2 }
];
const EXP_CARD_BY_ID = {};
EXP_CARDS.forEach((c) => (EXP_CARD_BY_ID[c.id] = c));
// tetti finali, qualunque combinazione si scelga
const EXP_LIMITS = {
  speedMul: 1.6, // moltiplicatore della velocità ([v2.1.0] applicato dopo CONFIG.playerSpeedMax)
  batSpeedMul: 1.3, // [v2.1.0] caduta dei pipistrelli (patto dell'avidità + Ascensione)
  goldChance: 0.35, // probabilità di una moneta d'oro
  powerChance: 0.12, // probabilità di un power-up
  feverTime: 11, // s
  magnetMul: 1.6 // raggio del magnete
};

function expOn() {
  return mode === "expedition";
}
function expCount(id) {
  if (!expOn()) return 0;
  let n = 0;
  for (const p of exped.picks) if (p === id) n++;
  return n;
}
function expPacts() {
  return exped.picks.filter((id) => EXP_CARD_BY_ID[id]?.type === "pact").length;
}
// ---- EFFETTI DELLE CARTE (neutri fuori dalla Spedizione) ----
function expSpeedMul() {
  if (!expOn()) return 1;
  return Math.min(EXP_LIMITS.speedMul, 1 + 0.1 * expCount("b_swift") + 0.25 * expCount("p_haste"));
}
// [v2.1.0] "15% più spesso" = intervallo diviso 1,15 (moltiplicarlo per 0,85 dava +17,6%)
function expSpawnMul() {
  return expCount("p_haste") ? 1 / 1.15 : 1;
}
// [v2.1.0] Ascensione 2: quota di pipistrelli tra gli oggetti che cadono
function expBadMul() {
  return expAsc(2) ? CONFIG.ascBats : 1;
}
function expGoldMul() {
  if (!expOn()) return 1;
  return (1 + 0.5 * expCount("b_gold")) * (expCount("p_storm") ? 2 : 1);
}
function expGoldCap(g) {
  return expOn() ? Math.min(EXP_LIMITS.goldChance, g) : g;
}
function expPowerChance(base) {
  if (!expOn()) return base;
  // [v2.2.0] prima il tetto, poi il malus dell'Ascensione 4: con due "Fortuna" resta davvero la metà
  return Math.min(EXP_LIMITS.powerChance, base * (1 + 0.6 * expCount("b_luck"))) * (expAsc(4) ? CONFIG.ascPower : 1);
}
function expNoShield() {
  return expCount("p_blood") > 0;
}
function expBatSpeedMul() {
  const mul = (expCount("p_greed") ? 1.12 : 1) * (expAsc(1) ? CONFIG.ascBatSpeed : 1); // [v2.1.0]
  return Math.min(EXP_LIMITS.batSpeedMul, mul);
}
function expScoreMul() {
  return expCount("p_greed") ? 1.5 : 1;
}
// [v2.1.0] punti di un evento (moneta, oro, sfioro) con il patto dell'avidità; i bonus finali restano a parte
function expPoints(base) {
  const r = scoreRule(base, expScoreMul(), exped.scoreCarry);
  exped.scoreCarry = r.carry;
  return r.points;
}
function expFeverChargeMul() {
  return expCount("p_shadow") ? 2 : 1;
}
function expDark() {
  return expCount("p_shadow") > 0;
}
function expWindAlways() {
  return expCount("p_storm") > 0 && !boss.on;
}
function feverDuration() {
  return Math.min(EXP_LIMITS.feverTime, CONFIG.feverTime + 2 * expCount("b_fever"));
}
function magnetDuration() {
  return CONFIG.magnetTime + 2 * expCount("b_magnet");
}
function magnetRadiusMul() {
  return Math.min(EXP_LIMITS.magnetMul, 1 + 0.3 * expCount("b_magnet"));
}
function slowDuration() {
  return CONFIG.slowTime + 2 * expCount("b_slow");
}
function expCalmAdd() {
  return expCount("b_breath") ? 1 : 0;
}
function expGrazeAdd() {
  return 2 * expCount("b_graze");
}
function expGrazeFeverMul() {
  return 1 + 0.5 * expCount("b_graze");
}
function expCoinDmg(kind) {
  const base = kind === "gold" ? CONFIG.bossGoldDmg + 2 * expCount("b_strike") : CONFIG.bossCoinDmg;
  return base + expCount("p_blood");
}
// ---- [v2.2.0] carte nuove e guizzi ----
function expMissStreak(n) {
  return expCount("b_combo") ? Math.floor(n / 2) : 0;
}
function expNetPx() {
  return CONFIG.expNetPx * expCount("b_net");
}
function expWarnAdd() {
  return expCount("b_eye") ? CONFIG.expWarnAdd : 0;
}
function expWindowAdd() {
  return expCount("b_window") ? CONFIG.expWindowAdd : 0;
}
// quota di guizzi tra i pipistrelli in arrivo (mai nello sciame del Re: i suoi attacchi restano quelli)
function expHopChance() {
  if (!expOn() || boss.on || exped.sector < CONFIG.hopFromSector) return 0;
  return (expSoft() ? CONFIG.expXHopChance : CONFIG.hopChance) * (expCount("p_pack") ? 2 : 1);
}
// "Scintilla": all'inizio di un settore e davanti al Re
function expStartBonus() {
  if (expCount("b_spark") && !feverActive()) feverMeter = Math.max(feverMeter, 0.5);
}
// "Egida": uno scudo speso torna da solo, se il patto del sangue non lo vieta
function expAegisBreak() {
  if (expCount("r_aegis") && !expNoShield()) exped.aegisT = CONFIG.expAegisTime;
}
function expAegisStep(dt) {
  if (exped.aegisT <= 0) return;
  exped.aegisT = expNoShield() ? 0 : Math.max(0, exped.aegisT - dt);
  if (exped.aegisT > 0 || shield || expNoShield()) return;
  shield = true;
  hudWarned.shield = false;
  SFX.power();
  popup(player.x + player.w / 2, player.y - 10, t("shield"), "#4cc9f0");
}
// "Ultimo respiro": il primo colpo mortale della corsa non uccide (1,6 s di invulnerabilità)
function expSecondWindReady() {
  return expCount("r_second") > 0 && !exped.secondUsed;
}
function expSecondWind(cx, cy) {
  if (!expSecondWindReady()) return false;
  exped.secondUsed = true;
  invuln = 1.6;
  SFX.shieldBreak();
  burst(cx, cy, "#ff1a40", 24);
  popup(player.x + player.w / 2, player.y - 10, t("exp_second_used"), "#ff4d6d");
  shake = 8;
  flash = 0.5;
  streak = 0;
  vibrate(120);
  return true;
}
// lo scudo di partenza del dono "Scudo di scorta" (il patto del sangue lo annulla)
// [v2.1.0] e quello dell'Esploratore, che arriva a ogni stage
function expGiveShield() {
  if ((expCount("b_shield") || expSoft()) && !expNoShield()) {
    shield = true;
    hudWarned.shield = false;
  }
}

// ---- AVVIO E SETTORI ----
function newExpSeed() {
  return Math.floor(Math.random() * 4294967296) >>> 0 || 1;
}
// [v2.1.0] unico punto che azzera i dati temporanei della corsa (lo chiama resetGame, in ogni modalità)
function clearExped() {
  exped.seed = 0;
  exped.level = 0;
  exped.sector = 0;
  exped.phase = "run";
  exped.clearT = 0;
  exped.picks = [];
  exped.offer = [];
  exped.choices = 0;
  exped.offerV = EXP_OFFER_V;
  exped.secondUsed = false;
  exped.won = false;
  exped.pendingStage = false;
  exped.pendingBoss = false;
  exped.stageEvent = false;
  exped.scoreCarry = 0;
  exped.aegisT = 0;
}
function resetExped(seed, level) {
  clearExped();
  exped.seed = seed >>> 0;
  exped.level = level;
  // ambienti dei settori: Grotta, poi Notte o Tempesta, poi Fuoco o Ghiaccio (dal seme)
  useRng(600000);
  exped.sectorTheme = [0, rnd() < 0.5 ? 1 : 2, rnd() < 0.5 ? 3 : 4];
}
// chiamata da startGame() dopo resetGame(): mode è già "expedition"
function startExpedition(seed, level) {
  resetExped(seed === undefined ? newExpSeed() : seed, level === undefined ? expLevelChosen() : level);
  resetBoss();
  theme = prevTheme = exped.sectorTheme[0];
  if (expSoft()) expGiveShield(); // [v2.1.0]
  codexSeen("exped");
}
// tema dello stage in Spedizione: quello del settore (l'arena del boss è il tema 5)
function expTheme() {
  return exped.sectorTheme[Math.min(exped.sector, exped.sectorTheme.length - 1)];
}
// un nuovo stage raggiunto con le monete (al posto di startStage nelle altre modalità).
// Viene chiamata durante la raccolta degli oggetti: fine settore e boss svuotano il campo,
// quindi si rimandano al passo della Spedizione (expUpdate), subito dopo.
function expStageReached() {
  const per = CONFIG.expStagesPerSector;
  if (stage % per === 0) {
    exped.stageEvent = true;
    return;
  }
  startStage();
}
function expStageEvent() {
  const per = CONFIG.expStagesPerSector;
  if (stage >= per * CONFIG.expSectors) return expStartBoss();
  if (exped.sector === CONFIG.guardSector) return expStartGuard(); // [v2.2.0] prima della scelta c'è la Sentinella
  return expSectorClear();
}
function expSectorClear() {
  exped.phase = "clear";
  exped.clearT = CONFIG.expClearTime;
  if (!expSoft()) stats.exped.sectors++; // [v2.1.0] l'Esploratore ha le sue statistiche
  dissolveField();
  bannerText = t("exp_sector_clear");
  bannerTimer = CONFIG.expClearTime;
  SFX.record();
}
// tutti gli oggetti spariscono con una scintilla (fine settore, cambio fase, vittoria)
function dissolveField() {
  for (const it of items) {
    if (it.delay > 0) continue;
    burst(it.x + it.size / 2, it.y + it.size / 2, it.bad ? "#9d4edd" : "#ffd60a", 4, 90);
  }
  items = [];
  wavePending = false;
  calmTimer = 0;
}
function expStartBoss() {
  exped.phase = "boss";
  exped.sector = CONFIG.expSectors;
  dissolveField();
  saveRun("boss"); // [v2.1.0] chi chiude il gioco riparte da qui
  expEnterArena();
}
function expEnterArena() {
  if (!expSoft()) stats.exped.bosses++;
  expStartBonus(); // [v2.2.0]
  expGiveShield(); // [v2.1.0] "Scudo di scorta" lo prometteva anche contro il Re, ma non arrivava
  startBoss(1);
}
// passo della Spedizione (dopo la logica normale)
function expUpdate(dt) {
  expAegisStep(dt); // [v2.2.0]
  if (exped.stageEvent) {
    exped.stageEvent = false;
    return expStageEvent();
  }
  if (exped.phase === "clear") {
    exped.clearT -= dt;
    if (exped.clearT <= 0) openExpChoice();
  }
}
// in questi momenti non arrivano oggetti casuali
function expBlocksSpawn() {
  return expOn() && exped.phase !== "run";
}
// fine del conto alla rovescia dopo una scelta: parte il settore nuovo
function expAfterCountdown() {
  if (exped.pendingBoss) {
    exped.pendingBoss = false; // [v2.1.0] corsa ripresa davanti al Re
    return expEnterArena();
  }
  if (!exped.pendingStage) return;
  exped.pendingStage = false;
  expStartBonus(); // [v2.2.0]
  expGiveShield();
  startStage();
}

// ---- SCELTA FRA 3 CARTE ----
function expAvailable(c) {
  if (expCount(c.id) >= c.max) return false;
  if ((c.id === "b_shield" || c.id === "r_aegis") && expNoShield()) return false; // inutile con il patto del sangue
  return true;
}
// le 3 carte vengono dal seme della corsa: stesso seme e stesse scelte = stesse offerte
// [v2.2.0] versione delle regole dell'offerta, salvata con la corsa sospesa: chi aveva lasciato una
// scelta aperta con la v2.1.0 (senza questo numero) ritrova le stesse 3 carte che stava guardando
const EXP_OFFER_V = 2;
function buildExpOffer(legacy = exped.offerV < 2) {
  useRng(500000 + exped.choices);
  const pick = (list) => {
    if (!list.length) return null;
    const c = list[Math.floor(rnd() * list.length)];
    list.splice(list.indexOf(c), 1);
    return c;
  };
  const cards = legacy ? EXP_CARDS.filter((c) => !c.since) : EXP_CARDS;
  const boons = cards.filter((c) => c.type === "boon" && expAvailable(c));
  const rares = cards.filter((c) => c.type === "rare" && expAvailable(c));
  const pacts = cards.filter((c) => c.type === "pact" && expAvailable(c));
  const offer = [];
  const rareRoll = rnd();
  // [v2.2.0] dopo la Sentinella il primo posto è sempre un dono raro
  const rareChance = !legacy && exped.sector === CONFIG.guardSector ? 1 : 0.2;
  offer.push(rareRoll < rareChance && rares.length ? pick(rares) : pick(boons));
  offer.push(pick(boons));
  offer.push(pick(pacts) || pick(boons));
  // [v2.2.0] l'Esploratore ha già uno scudo a ogni stage: al posto di "Scudo di scorta" un altro dono.
  // Le altre due carte e il loro posto non cambiano.
  if (expSoft() && !legacy) {
    const i = offer.findIndex((c) => c && c.id === "b_shield");
    if (i >= 0) offer[i] = pick(boons);
  }
  return offer.filter(Boolean).map((c) => c.id);
}
function openExpChoice() {
  exped.phase = "choice";
  exped.offer = buildExpOffer();
  clearMovement();
  state = "expchoice";
  codexSeen("pact");
  saveRun("choice"); // [v2.1.0]
}
function chooseExpCard(index) {
  if (state !== "expchoice") return;
  const id = exped.offer[index];
  if (!id) return;
  exped.picks.push(id);
  exped.choices++;
  exped.offer = [];
  exped.offerV = EXP_OFFER_V; // la prossima scelta segue le regole attuali
  if (id === "p_blood") shield = false; // il patto toglie anche lo scudo che hai addosso
  if (id === "r_aegis") shield = true; // [v2.2.0] l'Egida si prende già pronta
  exped.sector++;
  exped.phase = "run";
  exped.pendingStage = true; // il settore parte al VIA
  countdown = CONFIG.countdown;
  lastCount = 0;
  state = "countdown";
  applyMusicRate();
  saveRun("sector"); // [v2.1.0]
}

// ---- FINE CORSA ----
function expWin() {
  exped.won = true;
  score += CONFIG.expWinBonus + CONFIG.expPactBonus * expPacts();
  endRun("win");
}
let expLast = null; // riepilogo per la schermata finale
function expFinish() {
  const e = stats.exped;
  const before = expTitleIds();
  const soft = expSoft();
  const ascBefore = expMaxLevel();
  if (soft) {
    // [v2.1.0] Esploratore: conteggi a parte, nessuna ricompensa del Re (skin, titoli, obiettivo, XP)
    stats.expx.xRuns++;
    if (exped.won) stats.expx.xWins++;
  } else {
    e.runs++;
    if (exped.won) {
      e.wins++;
      const sec = Math.max(1, Math.round(runTime));
      e.bestWin = e.bestWin ? Math.min(e.bestWin, sec) : sec;
      e.pactWin = Math.max(e.pactWin, expPacts());
      stats.expx.asc = Math.max(stats.expx.asc, exped.level); // [v2.1.0]
    }
  }
  const after = expTitleIds();
  expLast = {
    won: exped.won,
    sector: exped.sector,
    boss: exped.phase === "boss",
    guard: exped.phase === "guard", // [v2.2.0]
    hp: boss.max ? Math.ceil((boss.hp / boss.max) * 100) : 0,
    picks: exped.picks.slice(),
    time: Math.round(runTime),
    soft, // [v2.1.0]
    ascUp: expMaxLevel() > ascBefore ? expMaxLevel() : 0, // [v2.1.0] livello di Ascensione appena sbloccato
    firstWin: exped.won && !soft && e.wins === 1,
    titles: after.filter((id) => !before.includes(id))
  };
  if (expLast.firstWin) {
    runSkins.push("king");
    stats.skinSeen.king = true;
  }
}
function expSummaryLines(lines) {
  const l = expLast;
  if (!l) return;
  if (l.won) lines.push(t("exp_won").replace("{s}", fmtTime(l.time)));
  else if (l.boss) lines.push(t("exp_lost_boss").replace("{p}", l.hp));
  else if (l.guard) lines.push(t("exp_lost_guard").replace("{p}", l.hp)); // [v2.2.0]
  else lines.push(t("exp_lost_sector").replace("{n}", Math.min(l.sector + 1, CONFIG.expSectors)));
  if (l.picks.length)
    lines.push(t("exp_picks") + ": " + l.picks.map((id) => t("card_" + id)).join(", "));
  if (l.won && l.soft) lines.push(t("exp_x_won")); // [v2.1.0]
  if (l.ascUp) lines.push(t("exp_asc_up").replace("{name}", expLevelName(l.ascUp)));
  for (const id of l.titles) lines.push(t("exp_new_title").replace("{name}", t("etitle_" + id)));
}

// ---- TITOLI DELLA SPEDIZIONE (ricavati dalle statistiche: niente da salvare) ----
const EXP_TITLES = [
  { id: "regicide", test: (e) => e.wins >= 1 },
  { id: "pactbound", test: (e) => e.pactWin >= 2 },
  { id: "kingbane", test: (e) => e.wins >= 5 },
  // [v2.1.0] uno per livello di Ascensione vinto
  { id: "asc1", test: () => stats.expx.asc >= 1 },
  { id: "asc2", test: () => stats.expx.asc >= 2 },
  { id: "asc3", test: () => stats.expx.asc >= 3 },
  { id: "asc4", test: () => stats.expx.asc >= 4 },
  { id: "asc5", test: () => stats.expx.asc >= 5 }
];
function expTitleIds() {
  const e = stats.exped || defaultExped();
  return EXP_TITLES.filter((ti) => ti.test(e)).map((ti) => ti.id);
}

// ---- OBIETTIVO DEL BOSS ----
ACH.push({ id: "king_slayer", test: () => bossWins() >= 1 });

// ---- SCHERMATA DELLA SCELTA ----
function renderExpChoice() {
  const box = $("exp-cards");
  if (!box) return;
  box.textContent = "";
  $("exp-choice-title").textContent = t("exp_choose").replace("{n}", exped.sector + 1);
  exped.offer.forEach((id, i) => {
    const c = EXP_CARD_BY_ID[id];
    const card = document.createElement("button");
    card.type = "button";
    card.className = "exp-card exp-" + c.type;
    const kind = document.createElement("span");
    kind.className = "exp-kind";
    kind.textContent =
      i +
      1 +
      " · " +
      t("cardtype_" + c.type) +
      (c.max > 1 ? " · " + (expCount(id) + 1) + "/" + c.max : "");
    const name = document.createElement("strong");
    name.className = "exp-name";
    name.textContent = t("card_" + id);
    const up = document.createElement("span");
    up.className = "exp-up";
    up.textContent = "+ " + t("cardd_" + id);
    card.append(kind, name, up);
    if (c.type === "pact") {
      const down = document.createElement("span");
      down.className = "exp-down";
      down.textContent = "− " + t("cardm_" + id);
      card.appendChild(down);
    }
    card.addEventListener("click", () => {
      unlockAudio();
      SFX.power();
      chooseExpCard(i);
    });
    box.appendChild(card);
  });
  const have = $("exp-have");
  if (have)
    have.textContent = exped.picks.length
      ? t("exp_picks") + ": " + exped.picks.map((p) => t("card_" + p)).join(", ")
      : "";
}
