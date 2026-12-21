/* Catch the Coin - [v2.1.0] regole pure della partita
   Script classico (non modulo ES), caricato prima dei file che lo usano (vedi index.html).
   Qui stanno solo calcoli: ogni funzione riceve tutto come parametro e restituisce un risultato.
   Niente variabili globali, niente audio, niente salvataggi: si prova con dati sintetici, senza
   avviare il gioco. Chi le chiama (difficulty.js, update.js) applica il risultato allo stato. */

// ---- VELOCITÀ DEL PERSONAGGIO ----
// Prima la velocità base con il suo tetto (uguale in tutte le modalità), POI il moltiplicatore
// delle carte: così un bonus vale anche quando la base è già al massimo.
function playerSpeedRule({ progress, start, gain, max, mul = 1, mulMax = Infinity }) {
  return Math.min(start + progress * gain, max) * Math.min(mul, mulMax);
}

// ---- PUNTI CON MOLTIPLICATORE FRAZIONARIO ----
// Il mezzo punto che avanza non si arrotonda: passa all'evento successivo della stessa corsa.
// Due eventi da 1 punto a +50% danno 3 punti in tutto, dieci ne danno 15.
function scoreRule(base, mul, carry) {
  const total = base * mul + carry;
  const points = Math.floor(total + 1e-9);
  return { points, carry: Math.max(0, total - points) };
}

// ---- COLPI RICEVUTI NELLO STESSO PASSO ----
/* threats: pericoli che toccano il personaggio in questo passo ("body" = corpo del Re, "bat").
   L'esito dipende solo da quanti e quali sono, mai dall'ordine in cui stanno nell'array:
     1. invulnerabilità già attiva: il colpo passa e non consuma difese;
     2. scudo (anche raccolto in questo stesso passo): ferma UN colpo;
     3. Time Attack: penalità, poi invulnerabilità;
     4. Ultimo respiro (una volta per corsa), poi invulnerabilità;
     5. danno. A zero vite la partita finisce una volta sola e il resto del passo non conta.
   Il corpo del Re viene prima dei pipistrelli perché resta addosso per più passi: lo scudo speso
   contro di lui dà l'invulnerabilità breve che già dava, quello speso contro un pipistrello no
   (nessuna invulnerabilità gratuita).
   Risultato: hits = [{ threat, result }] con result pass | shield | time | second | hurt. */
function resolveHits({ threats, invulnerable, shield, timed, secondWind, lives }) {
  const out = { hits: [], shield, secondWind, lives, dead: false };
  let safe = invulnerable;
  const ordered = threats.filter((k) => k === "body").concat(threats.filter((k) => k !== "body"));
  for (const threat of ordered) {
    let result;
    if (safe) result = "pass";
    else if (out.shield) {
      result = "shield";
      out.shield = false;
      if (threat === "body") safe = true;
    } else if (timed) {
      result = "time";
      safe = true;
    } else if (out.secondWind) {
      result = "second";
      out.secondWind = false;
      safe = true;
    } else {
      result = "hurt";
      out.lives = Math.max(0, out.lives - 1);
      out.dead = out.lives === 0;
    }
    out.hits.push({ threat, result });
    if (out.dead) break;
  }
  return out;
}
