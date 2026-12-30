/* Catch the Coin - [v2.2.0] la Sentinella: mini-boss alla fine del settore 2 della Spedizione
   Script classico (non modulo ES), caricato dopo src/game/boss.js.

   Usa lo stesso ciclo del Re (src/game/boss.js: avviso -> attacco -> respiro -> finestra sicura) e le
   stesse regole: si ferisce raccogliendo monete, ogni attacco è annunciato, c'è sempre una via libera.
   Le differenze stanno qui e dove boss.js controlla bossIsGuard():
     - una sola fase, poca resistenza, niente picchiata, niente arena: resta l'ambiente del settore;
     - due attacchi, uno per tipo prima di ogni finestra: una raffica corta e uno sciame di guizzi
       (il nemico nuovo: scende in una corsia, poi salta in quella segnata);
     - nella finestra sicura vola da un lato all'altro e perde le monete sotto di sé: va inseguita.
   Chi la sconfigge trova sempre un dono raro nella scelta che segue (buildExpOffer). */

const GUARD_W = 132; // lo sprite (44x40) disegnato 3 volte più grande
const GUARD_H = 120;
const GUARD_HOME_Y = 128;

function bossIsGuard() {
  return boss.kind === "guard";
}
function guardMaxHp() {
  return expSoft() ? CONFIG.expXGuardHp : CONFIG.guardHp;
}
function expStartGuard() {
  exped.phase = "guard";
  dissolveField();
  resetBoss();
  boss.kind = "guard";
  boss.on = true;
  boss.max = boss.hp = guardMaxHp();
  boss.t = CONFIG.guardIntro;
  boss.y = -GUARD_H;
  boss.attacksLeft = CONFIG.guardAttacks;
  // suggerimenti: al primo incontro e sempre da Esploratore
  boss.tutor = expSoft() || !(stats.codex && stats.codex.guard);
  windState = "idle";
  windTarget = 0;
  if (expSoft()) expGiveShield(); // come a ogni stage da Esploratore
  bannerText = t("guard_name");
  bannerTimer = CONFIG.guardIntro;
  codexSeen("guard");
  bossHint("guard");
  SFX.roar();
  shake = 7;
}
// i due attacchi si alternano; quale viene prima lo decide il seme
function guardAttack() {
  useRng(430000);
  const first = rnd() < 0.5 ? 0 : 1;
  const a = (boss.n + first) % 2 ? "swarm" : "volley";
  boss.n++;
  boss.attacksLeft--;
  boss.attack = a;
  SFX.warning();
  if (a === "volley") {
    useRng(431000 + boss.n);
    wavePlan = buildBossVolley();
    waveGap = wavePlan.path[0];
    waveTimer = bossWarnTime(CONFIG.bossWarn);
    wavePending = true;
    boss.step = "volley";
    bossHint("gvolley");
  } else {
    boss.step = "warn";
    boss.t = bossWarnTime(CONFIG.bossWarn);
    bossHint("hops");
  }
}
function guardSwarmBat() {
  useRng(440000 + boss.n * 100 + boss.coinN++);
  for (let i = 0; i < 12; i++) {
    const cand = makeItem(freeX(CONFIG.itemSize), "hop");
    if (hasSafeLane(cand)) {
      items.push(cand);
      return;
    }
  }
}
function guardSwarmEvery() {
  return expSoft() ? CONFIG.expXGuardEvery : CONFIG.guardSwarmEvery;
}
// dove vuole stare: ferma al centro, ma nella finestra sicura attraversa il campo
function guardWantX() {
  const wide = boss.step === "window";
  return FIELD_W / 2 + Math.sin(boss.hoverT * (wide ? 1.7 : 0.9)) * (wide ? 165 : 60);
}
function guardWindowCoin() {
  useRng(450000 + boss.n * 100 + boss.coinN);
  boss.coinN++;
  const kind = boss.coinN % CONFIG.bossGoldEvery === 0 ? "gold" : "coin";
  const size = kind === "gold" ? CONFIG.goldSize : CONFIG.itemSize;
  const x = boss.x - size / 2 + (rnd() - 0.5) * 36;
  const it = makeItem(Math.max(0, Math.min(FIELD_W - size, x)), kind);
  it.y = boss.y;
  items.push(it);
}
// caduta la Sentinella il settore è superato: la scelta della carta arriva come sempre
function guardFinished() {
  resetBoss();
  score += CONFIG.guardBonus;
  expSectorClear();
}
