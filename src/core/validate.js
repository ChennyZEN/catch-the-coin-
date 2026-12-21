/* Catch the Coin - [v2.1.0] controllo dei dati salvati
   Script classico (non modulo ES), caricato prima di src/core/storage.js.
   Una sola regola per caricamento, importazione e ripristino: qui si decide quali valori sono
   validi, campo per campo. Funzioni pure: non leggono e non scrivono i salvataggi. */

// contatore o punteggio: intero sicuro, mai negativo
function isCount(v) {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
}
// tempo: può avere i decimali
function isDuration(v) {
  return typeof v === "number" && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
}
function isRecordObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const BEST_KEYS = ["classic", "time", "zen", "expedition"];
const STAT_COUNTS = [
  "games", "coins", "gold", "powerups", "bestStreak", "bestStage", "grazes", "fevers", "bestRunGrazes",
  "xp", "missionsDone", "missionStreak", "bestMissionStreak"
];
// solo il valore del campo cambia: un numero con decimali o scritto come testo si recupera, il resto no
function repairCount(v) {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return undefined;
  const i = Math.floor(n);
  return Number.isSafeInteger(i) ? i : undefined;
}
function validMissions(m) {
  return (
    isRecordObj(m) &&
    typeof m.day === "string" &&
    Array.isArray(m.list) &&
    m.list.every((x) => isRecordObj(x) && isDuration(x.p) && isCount(x.n))
  );
}
function validHistoryEntry(g) {
  if (!isRecordObj(g)) return false;
  return Object.keys(g).every((k) => (k === "m" || k === "d" ? typeof g[k] === "string" : typeof g[k] === "boolean" || isDuration(g[k])));
}

/* Elenco dei RECORD non validi di un salvataggio (vuoto = tutto bene). Un campo che manca non è
   un errore: i salvataggi delle versioni vecchie non hanno i campi nuovi.
   Chiavi sconosciute dentro "best" e "exped" non contano: le ignorano anche le versioni precedenti. */
function recordErrors(s) {
  const bad = [];
  const group = (name, keys) => {
    if (s[name] === undefined) return;
    if (!isRecordObj(s[name])) return void bad.push(name);
    for (const k of keys || Object.keys(s[name]))
      if (s[name][k] !== undefined && !isCount(s[name][k])) bad.push(name + "." + k);
  };
  if (s.xp !== undefined && !isCount(s.xp)) bad.push("xp");
  group("best", BEST_KEYS);
  if (isRecordObj(s.daily)) group("daily", Object.keys(s.daily).filter((k) => DAY_KEY.test(k)));
  else group("daily");
  group("exped", Object.keys(defaultExped()));
  group("expx", Object.keys(defaultExpx()));
  return bad;
}

/* Salvataggio letto dal browser: ripara un campo alla volta. Per ogni campo danneggiato usa il
   valore della copia precedente (prev), se valido, altrimenti il predefinito di quel solo campo.
   Restituisce { stats, repaired } dove repaired elenca i campi sistemati. I campi che questa
   versione non conosce restano come sono. */
function repairStats(raw, prev, def) {
  const repaired = [];
  const p = isRecordObj(prev) ? prev : {};
  const out = Object.assign({}, def, raw);
  const count = (path, v, old, d) => {
    if (v === undefined) return d; // campo nuovo: predefinito, non è un danno
    if (isCount(v)) return v;
    repaired.push(path);
    const own = repairCount(v);
    return own !== undefined ? own : isCount(old) ? old : d;
  };
  for (const k of STAT_COUNTS) out[k] = count(k, raw[k], p[k], def[k]);
  if (raw.playTime !== undefined && !isDuration(raw.playTime)) {
    repaired.push("playTime");
    out.playTime = isDuration(p.playTime) ? p.playTime : def.playTime;
  }
  // gruppi di numeri: record per modalità, Spedizione, livelli della Spedizione
  for (const name of ["best", "exped", "expx"]) {
    const damaged = raw[name] !== undefined && !isRecordObj(raw[name]);
    if (damaged) repaired.push(name);
    const own = isRecordObj(raw[name]) ? raw[name] : {};
    const old = isRecordObj(p[name]) ? p[name] : {};
    const g = Object.assign({}, own);
    for (const k of Object.keys(def[name]))
      g[k] = damaged ? (isCount(old[k]) ? old[k] : def[name][k]) : count(name + "." + k, own[k], old[k], def[name][k]);
    out[name] = g;
  }
  // Giornaliera: un giorno danneggiato torna al valore precedente o sparisce, gli altri restano
  const dayDamaged = raw.daily !== undefined && !isRecordObj(raw.daily);
  if (dayDamaged) repaired.push("daily");
  const days = isRecordObj(raw.daily) ? raw.daily : {};
  const oldDays = isRecordObj(p.daily) ? p.daily : {};
  out.daily = {};
  for (const k of Object.keys(dayDamaged ? oldDays : days)) {
    if (!DAY_KEY.test(k)) continue;
    const v = dayDamaged ? oldDays[k] : count("daily." + k, days[k], oldDays[k], undefined);
    if (isCount(v)) out.daily[k] = v;
  }
  // elenchi di cose ottenute: oggetti semplici
  for (const name of ["ach", "skinSeen", "codex"]) {
    if (raw[name] === undefined || isRecordObj(raw[name])) out[name] = Object.assign({}, raw[name]);
    else {
      repaired.push(name);
      out[name] = isRecordObj(p[name]) ? Object.assign({}, p[name]) : {};
    }
  }
  // storico e missioni
  const list = Array.isArray(raw.history) ? raw.history : Array.isArray(p.history) ? p.history : [];
  out.history = list.filter(validHistoryEntry).slice(0, 20);
  if (raw.history !== undefined && (!Array.isArray(raw.history) || !raw.history.slice(0, 20).every(validHistoryEntry)))
    repaired.push("history");
  if (raw.missions !== undefined && raw.missions !== null && !validMissions(raw.missions)) {
    repaired.push("missions");
    out.missions = validMissions(p.missions) ? p.missions : null; // le missioni del giorno si ricreano
  }
  if (raw.missionLastDay !== undefined && typeof raw.missionLastDay !== "string") {
    repaired.push("missionLastDay");
    out.missionLastDay = typeof p.missionLastDay === "string" ? p.missionLastDay : "";
  }
  return { stats: out, repaired };
}
