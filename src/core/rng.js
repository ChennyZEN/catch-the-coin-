/* Catch the Coin - numeri casuali riproducibili (semi)
   [v1.9.4] Modularizzazione: estratto da game.js senza modifiche. Script classico (non modulo ES):
   condivide le variabili globali con gli altri file e va caricato nell'ordine di index.html. */

// ---- NUMERI CASUALI RIPRODUCIBILI (per la sfida giornaliera) ----
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function useRng(salt) {
  // [v1.9.1] anche l'Allenamento usa un seme proprio (separato da quello della Daily)
  // [v2.0.0] anche la Spedizione: stesso seme e stesse scelte = stessa corsa
  const seed =
    mode === "daily"
      ? dailySeed
      : mode === "practice"
        ? practiceSeed
        : mode === "expedition"
          ? exped.seed
          : null;
  rnd = seed === null ? Math.random : mulberry32((seed ^ Math.imul(salt + 1, 2654435761)) >>> 0);
}
