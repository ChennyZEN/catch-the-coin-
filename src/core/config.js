/* Catch the Coin - configurazione (CONFIG) e costanti
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- CONFIGURAZIONE ----
const CONFIG = {
  playerSpeed: 500, // velocità iniziale del player (pixel/secondo)
  playerSpeedGain: 8, // quanta velocità in più per ogni moneta raccolta
  playerSpeedMax: 1000, // limite massimo
  spawnInterval: 0.8, // secondi tra un oggetto e l'altro (all'inizio)
  itemSpeed: 270, // velocità iniziale di caduta ([v1.8.0] era 300: primi stage più lenti)
  itemSpeedGain: 3.5, // aumento per moneta ([v1.8.0] era 3: dalla moneta 60 velocità uguale a prima)
  lives: 1, // Classic e Daily: una sola vita
  playerW: 50,
  playerH: 40,
  itemSize: 30,
  musicVolume: 0.5,

  // ---- v1.2.0 ----
  playerHitbox: 0.8,
  batHitbox: 0.7,
  batHitboxEarly: 0.62, // [v1.8.0] nei primi stage: il passo fisso a 240/s conta anche gli sfiori di pochi pixel
  batHitboxEarlyStages: 5, // per quanti stage vale batHitboxEarly (stage 1-5)
  coinHitbox: 1.0,
  laneWindow: 1.2,
  safeLaneWidth: 60,
  laneMargin: 10,
  burstChance: 0,
  countdown: 3,
  dyingTime: 0.9, // [v1.7.0] la morte dura un po' di più (al rallentatore)
  maxParticles: 200,

  // ---- v1.3.0 ----
  stageSize: 20, // [v1.7.0] ogni quante monete cambia stage (prima 25)
  comboStep: 5,
  comboMax: 5,
  goldChance: 0.08,
  goldValue: 5,
  goldSize: 40,
  powerupChance: 0.06,
  powerupFrom: 5,
  magnetTime: 6,
  magnetRadius: 170,
  magnetPull: 380,
  slowTime: 5,
  slowFactor: 0.55,
  zigFrom: 1,
  zigChance: 0.25,
  zigAmp: 55,
  fastFrom: 2,
  fastChance: 0.2,
  fastMul: 1.6,
  fastWarning: 0.6,
  fastWarnTotal: 1.2, // [v1.8.0] avviso + discesa del pipistrello veloce durano almeno 1,2 s
  waveWarning: 1.6,
  waveWarningEarly: 1.8, // fino allo stage 5 incluso
  openingDelay: 0.18, // secondi extra tra gli oggetti, si azzerano alla 40a moneta
  narrowStairsStage: 7,
  waveColumns: 6, // non modificare: gli schemi delle ondate usano 6 colonne
  musicRateMax: 1.25,

  // ---- v1.4.0 ----
  timeAttackTime: 60,
  timePenalty: 5,
  invulnTime: 1,
  zenTime: 90,
  zenGoldChance: 0.15,
  zenRamp: 0.5,

  // ---- v1.6.0 ----
  accel: 26,
  followGain: 16,
  slowEase: 6,
  scoreEase: 12,
  lowFpsMs: 24,

  // ---- [v1.7.0] nuova curva di difficoltà ----
  badStart: 0.28, // probabilità di pipistrello all'inizio
  badRamp: 0.012, // aumento per moneta raccolta
  badMax: 0.5, // massimo fino allo stage 5
  badTransition: 0.53, // stage 6
  badLate: 0.6, // stage 10 e successivi
  fullPressureStage: 10, // numero mostrato al giocatore
  checkerRowTime: 0.5, // più tempo per i cambi di corsia
  checkerFullStage: 14,
  spawnMin: 0.48, // l'intervallo tra oggetti scende fino a qui ([v1.8.0] era 0.55)
  spawnRamp: 0.0035, // di quanto scende per moneta
  fallGainFrom: 60, // dopo questa moneta la caduta accelera più piano
  fallGainLate: 1.5, // [v1.8.0] era 1.8: la caduta cresce meno, ma arrivano più oggetti
  calmTime: 2.5, // respiro senza pipistrelli dopo un'ondata

  // ---- [v1.7.0] near-miss (sfioro) ----
  grazeDist: 16, // distanza massima (px) per contare come sfioro
  grazePoints: 2,
  grazeChainMax: 3, // bonus massimo della catena di sfiori
  grazeChainTime: 2.0, // secondi per concatenare gli sfiori
  grazeFever: 0.1,
  grazeTimeBonus: 0.5, // secondi guadagnati in Time Attack

  // ---- [v1.9.1] Allenamento e Perfect Dodge (solo scritta e suono: nessun effetto sulla partita) ----
  // Distanza massima (px logici) tra i bordi delle hitbox per un Perfect Dodge. Alla velocità
  // massima il personaggio fa 1000/240 = 4,2 px per passo: con 6 px la finestra non si salta mai.
  perfectDodgeDist: 6,
  practiceGap: 1.0, // secondi di respiro tra una ripetizione dell'ondata e la successiva
  practiceStageMax: 20, // stage più alto selezionabile
  timeCap: 99,
  // [v1.9.2] Dash: solo Classic, Daily e Allenamento. [v1.9.4] meccanica ufficiale, attiva di
  // default (si può spegnere nelle Impostazioni). Tempi in secondi di gioco (si fermano in pausa).
  // Nessuna invulnerabilità: le collisioni valgono su tutto il percorso (a 240 passi/s lo scatto
  // avanza di ~5 px per passo).
  dashDist: 110, // px percorsi dallo scatto
  dashTime: 0.09, // durata dello scatto
  dashCooldown: 5, // [v1.9.4] era 1,5: recupero prima del prossimo scatto (dalla fine dello scatto)

  // ---- [v1.7.0] frenesia ----
  feverCoin: 0.05,
  feverGold: 0.2,
  feverMissLoss: 0.08,
  feverTime: 7,
  feverMult: 2,
  feverMagnetMul: 1.6,
  feverSpawnMul: 0.8,
  feverBadAdd: 0.05,
  feverGoldMul: 2.5,
  feverMusicRate: 0.08,

  // ---- [v1.7.0] ambienti ----
  nightLight: 230, // raggio di luce attorno al personaggio (Notte)
  nightDark: 0.72, // quanto è scuro il resto (0-1)
  windEveryMin: 7,
  windEveryMax: 11,
  windWarn: 1.0,
  windTime: 1.6,
  windBase: 150,
  windPerStage: 8,

  // ---- [v1.7.0] ondate disegnate a mano ----
  waveRowTime: [0.7, 0.5, 0.42], // secondi tra una riga e l'altra per livello ([v1.8.0] il primo era 0.6)

  // ---- [v1.7.0] impatto ----
  hitStopDeath: 0.12,
  hitStopGold: 0.04,
  hitStopFever: 0.08,
  hitStopShield: 0.06,
  deathSlow: 0.4,

  // ---- [v2.0.0] Spedizione (roguelite) e Re dei Pipistrelli ----
  // Modalità separata: 3 settori da 3 stage della curva Classic, una scelta fra 3 carte dopo
  // i primi due, poi il boss a due fasi. Seme proprio, record e ricompense separati, niente Dash.
  expStagesPerSector: 3, // stage per settore
  expStageSize: 25, // monete per stage in Spedizione (Classic: stageSize). La curva di difficoltà resta per stage
  expSectors: 3,
  expClearTime: 1.6, // s tra la fine del settore e la scelta (il campo si svuota)
  expWinBonus: 300, // punti per la vittoria
  expPactBonus: 100, // punti in più per ogni patto attivo alla vittoria
  bossHp: 120, // resistenza del Re: ogni moneta toglie 1, l'oro 3 (fase 2 = ultimi 30)
  bossPhase2: 0.25, // la fase 2 parte sotto il 25% di resistenza
  bossIntro: 3.2, // s di presentazione (nessun pericolo)
  bossTransition: 3.0, // s di pausa leggibile tra le fasi (nessun pericolo)
  bossDeath: 2.6, // s di caduta del boss
  bossWindow: [4.2, 3.4], // durata della finestra sicura (fase 1, fase 2)
  bossCoinEvery: [0.24, 0.22], // una moneta ogni... durante la finestra
  bossGoldEvery: 7, // ogni 7 monete della finestra una è d'oro
  bossAttacksPerWindow: [2, 2], // attacchi prima di ogni finestra sicura
  bossGap: [0.9, 0.7], // respiro tra un attacco e il successivo
  bossWarn: [1.3, 1.0], // avviso prima di raffica e sciame
  bossDiveWarn: [1.25, 0.95], // avviso della picchiata (colonna rossa)
  bossDiveSpeed: 820, // px/s in discesa
  bossRiseSpeed: 560, // px/s in risalita
  bossDiveHitbox: 0.62, // frazione del corpo che colpisce durante la picchiata
  bossSwarmTime: [3.4, 3.8], // durata dello sciame
  bossSwarmEvery: [0.42, 0.33], // un pipistrello ogni...
  bossCoinDmg: 1,
  bossGoldDmg: 3,

  // ---- [v2.1.0] livelli della Spedizione ----
  // Esploratore: corsa più corta, curva al 60%, uno scudo a ogni stage, Re più debole che tiene
  // in entrambe le fasi i tempi della fase 1. Senza le ricompense del Re.
  expXStageSize: 18, // monete per stage
  expXCurve: 0.6, // quanta curva di difficoltà arriva (1 = come il livello Normale)
  expXBossHp: 80,
  // Ascensione: ogni livello aggiunge un malus fisso a quelli dei livelli precedenti
  ascBatSpeed: 1.15, // 1: i pipistrelli cadono più veloci
  ascBats: 1.25, // 2: più pipistrelli tra gli oggetti (e quindi meno monete)
  ascBossHp: 1.25, // 3: il Re è più resistente
  ascPower: 0.5, // 4: power-up più rari
  ascBossWarn: 0.85, // 5: gli avvisi del Re durano meno

  // ---- [v2.2.0] Nuove minacce (solo Spedizione) ----
  // Guizzo: pipistrello che a metà caduta salta nella corsia segnata. Il salto dipende dall'altezza,
  // non dal tempo: col rallenty rallenta anche lui, e finisce sempre ben sopra il personaggio.
  hopFromSector: 1, // dal settore 2 (0 = primo)
  hopChance: 0.18, // quota dei pipistrelli in arrivo
  expXHopChance: 0.1, // Esploratore
  hopDist: 96, // px di lato
  hopStart: 150, // altezza a cui parte il salto
  hopLen: 130, // px di caduta che dura
  // Sentinella: mini-boss alla fine del settore 2
  guardSector: 1,
  guardHp: 26,
  expXGuardHp: 16,
  guardIntro: 2.6, // s di presentazione (nessun pericolo)
  guardDeath: 1.6,
  guardAttacks: 2, // uno per tipo prima di ogni finestra sicura
  guardSwarmEvery: 0.55, // un guizzo ogni...
  expXGuardEvery: 0.8,
  guardBonus: 50, // punti
  // carte nuove
  expWarnAdd: 0.3, // "Occhio di falco": s in più per ogni avviso
  expWindowAdd: 0.8, // "Fiato corto": s in più di finestra sicura
  expNetPx: 8, // "Rete larga": px in più per lato, per ogni carta
  expAegisTime: 20, // "Egida": s prima che lo scudo torni
  expPackCombo: 3 // "Patto del branco": monete per ogni gradino di combo (di norma comboStep)
};
if (TEST) {
  Object.assign(CONFIG, {
    stageSize: 3,
    powerupFrom: 0,
    powerupChance: 0.5,
    goldChance: 0.4,
    zigFrom: 0,
    fastFrom: 0,
    timeAttackTime: 20,
    zenTime: 20,
    feverCoin: 0.25,
    feverGold: 0.5,
    windEveryMin: 2,
    windEveryMax: 3,
    calmTime: 1
  });
}
