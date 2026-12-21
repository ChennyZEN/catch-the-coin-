/*
  Catch the Coin - [v1.7.2] "Benvenuto a bordo": impostazioni e salvataggi
  - schermata GRAFICA E ACCESSIBILITÀ: qualità, scuotimento, daltonici, alto contrasto,
    sensibilità (solo mouse/touch), vibrazione
  - schermata SALVATAGGI: esporta e importa i progressi (file o codice), RESET DATA
  Si carica DOPO game.js e progress.js e usa le loro variabili globali (settings, stats,
  SCHEMA, defaultStats, saveSettings, saveStats, t, I18N, onClick, $...).
  game.js applica le impostazioni da solo: se questo file mancasse, il gioco userebbe
  i valori predefiniti (uguali alla v1.7.1).
*/

// ---- GRAFICA E ACCESSIBILITÀ ----
const QUALITY_STEPS = ["auto", "high", "low"];
const SHAKE_STEPS = ["on", "low", "off"];
// sui PC il browser ha navigator.vibrate ma non vibra: il pulsante compare solo sui touch
const HAS_VIBRATE = typeof navigator.vibrate === "function" && IS_TOUCH;

function nextOf(list, value) {
  return list[(list.indexOf(value) + 1) % list.length];
}
function onOff(v) {
  return t(v ? "on" : "off");
}
function applyContrastClass() {
  if (document.body) document.body.classList.toggle("hc", !!settings.contrast);
}
function refreshAccess() {
  $("btn-quality").textContent = t("opt_quality") + ": " + t("q_" + settings.quality);
  $("btn-shake").textContent = t("opt_shake") + ": " + t("sh_" + settings.shake);
  $("btn-colorblind").textContent = t("opt_colorblind") + ": " + onOff(settings.colorblind);
  $("btn-contrast").textContent = t("opt_contrast") + ": " + onOff(settings.contrast);
  $("btn-vibrate").textContent = t("opt_vibrate") + ": " + onOff(settings.vibrate);
  $("btn-vibrate").classList.toggle("hidden", !HAS_VIBRATE);
  // [v1.8.0] aiuti visivi e schermo intero automatico (solo dove il browser lo permette)
  $("btn-aids").textContent = t("opt_aids") + ": " + onOff(settings.aids);
  $("btn-autofs").textContent = t("opt_autofs") + ": " + onOff(settings.autoFullscreen);
  $("btn-autofs").classList.toggle("hidden", !(IS_TOUCH && FS_OK));
  $("btn-dash-opt").textContent = t("opt_dash") + ": " + onOff(settings.dash); // [v1.9.2]
  $("btn-bossfx").textContent = t("opt_bossfx") + ": " + t(settings.bossFx ? "bossfx_full" : "bossfx_low"); // [v2.0.0]
  const pct = Math.round(settings.sensitivity * 100);
  $("sens-range").value = pct;
  $("sens-label").textContent = t("opt_sens") + ": " + pct + "%";
}
function changeSetting(key, value) {
  settings[key] = value;
  saveSettings();
  applyContrastClass();
  refreshAccess();
}

// ---- SALVATAGGI: ESPORTA ----
const SAVE_APP = "catch-the-coin";
const SAVE_FORMAT = 1;
const SAVE_PREFIX = "CTC1:";
const SAVE_MAX = 200000; // caratteri massimi accettati (circa 200 KB)

function gameVersion() {
  const v = document.querySelector(".version");
  return v && v.textContent ? v.textContent.trim().replace(/^v/, "") : "";
}
function savePayload() {
  return {
    app: SAVE_APP,
    format: SAVE_FORMAT,
    version: gameVersion(),
    exported: new Date().toISOString(),
    stats,
    settings
  };
}
// codice di testo: "CTC1:" + JSON in base64 (UTF-8), facile da copiare e incollare
function encodeSave(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return SAVE_PREFIX + btoa(bin);
}
function decodeSave(text) {
  text = String(text || "").trim();
  if (!text) throw new Error("empty");
  if (text.length > SAVE_MAX) throw new Error("too_big");
  let json = text;
  if (text.startsWith(SAVE_PREFIX)) {
    const bin = atob(text.slice(SAVE_PREFIX.length).replace(/\s+/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    json = new TextDecoder().decode(bytes);
  }
  return JSON.parse(json);
}
function todayStamp() {
  return todayKey(); // AAAA-MM-GG, da game.js
}
function downloadText(name, text) {
  try {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch (e) {
    return false;
  }
}
function setDataMsg(key, vars) {
  let text = key ? t(key) : "";
  for (const k in vars || {}) text = text.replace("{" + k + "}", vars[k]);
  $("data-msg").textContent = text;
}
function exportProgress() {
  disarmImport();
  saveStats();
  const payload = savePayload();
  const code = encodeSave(payload);
  const area = $("data-area");
  area.value = code;
  const saved = downloadText(
    "catch-the-coin-save-" + todayStamp() + ".json",
    JSON.stringify(payload, null, 2)
  );
  const done = (copied) =>
    setDataMsg(
      saved
        ? copied
          ? "exp_file_copied"
          : "exp_file_manual"
        : copied
          ? "exp_copied"
          : "exp_manual"
    );
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(code).then(
      () => done(true),
      () => {
        area.focus();
        area.select();
        done(false);
      }
    );
  } else {
    area.focus();
    area.select();
    done(false);
  }
}

// ---- SALVATAGGI: IMPORTA ----
function isPlainObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
// tiene solo valori semplici (numeri finiti, testi corti, sì/no)
function flatObj(o, maxKeys) {
  const out = {};
  let n = 0;
  for (const k of Object.keys(o)) {
    if (n >= maxKeys || k.length > 40) continue;
    const v = o[k];
    if (typeof v === "number" ? Number.isFinite(v) : typeof v === "boolean") out[k] = v;
    else if (typeof v === "string" && v.length <= 64) out[k] = v;
    else continue;
    n++;
  }
  return out;
}
// ripulisce le statistiche importate con la forma di defaultStats() (game.js);
// i controlli più fini (migrazione, XP iniziali) li fa game.js al ricaricamento
function cleanStats(s, schema) {
  const def = defaultStats();
  const out = {};
  for (const k of Object.keys(def)) {
    const v = s[k];
    const d = def[k];
    if (v === undefined) continue;
    if (typeof d === "number") {
      const num = Number(v);
      if (Number.isFinite(num) && num >= 0) out[k] = num;
    } else if (typeof d === "string") {
      if (typeof v === "string" && v.length <= 32) out[k] = v;
    } else if (Array.isArray(d)) {
      if (Array.isArray(v))
        out[k] = v
          .filter(isPlainObj)
          .slice(0, 20)
          .map((g) => flatObj(g, 40));
    } else if (d === null) {
      if (v === null || isPlainObj(v)) out[k] = v; // missioni del giorno
    } else if (isPlainObj(d)) {
      if (isPlainObj(v)) out[k] = flatObj(v, 400);
    }
  }
  out.schema = schema;
  return out;
}
function cleanSettings(s) {
  const out = {};
  if (!isPlainObj(s)) return out;
  for (const k of Object.keys(settings)) {
    if (typeof s[k] === typeof settings[k] && typeof s[k] !== "object") out[k] = s[k];
  }
  // [v1.9.4] come al caricamento: un salvataggio fatto con il Dash sperimentale (fino alla v1.9.3)
  // non porta con sé il vecchio "spento di default"
  if (s.dashOfficial !== true) {
    delete out.dash;
    delete out.dashOfficial;
  }
  return out;
}
// controlla un salvataggio: { ok: true, stats, settings } oppure { ok: false, error }
function checkSave(text) {
  let obj;
  try {
    obj = decodeSave(text);
  } catch (e) {
    return { ok: false, error: e.message === "too_big" ? "imp_too_big" : "imp_unreadable" };
  }
  if (!isPlainObj(obj) || obj.app !== SAVE_APP) return { ok: false, error: "imp_not_save" };
  if (obj.format !== SAVE_FORMAT) return { ok: false, error: "imp_format" };
  if (!isPlainObj(obj.stats)) return { ok: false, error: "imp_not_save" };
  const schema = Math.floor(Number(obj.stats.schema) || 1);
  if (schema > SCHEMA) return { ok: false, error: "imp_too_new" };
  // [v2.1.0] un record non valido ferma tutto prima di qualunque scrittura
  const bad = recordErrors(obj.stats);
  if (bad.length) return { ok: false, error: "imp_bad_record", vars: { f: bad.slice(0, 3).join(", ") } };
  return {
    ok: true,
    stats: cleanStats(obj.stats, schema),
    settings: cleanSettings(obj.settings),
    version: typeof obj.version === "string" ? obj.version.slice(0, 16) : ""
  };
}
function previewVars(res) {
  const s = res.stats;
  const lv =
    typeof levelInfo === "function" ? levelInfo(Math.max(0, Math.floor(s.xp || 0))).level : "-";
  return {
    lv,
    g: Math.floor(s.games || 0),
    r: Math.floor((isPlainObj(s.best) && s.best.classic) || 0),
    v: res.version || "?"
  };
}

let importPending = null;
let importTimer = null;
function disarmImport() {
  importPending = null;
  clearTimeout(importTimer);
  const b = $("btn-import");
  if (b) b.textContent = t("import");
}
// primo clic: controllo e anteprima; secondo clic entro 6 secondi: sostituzione
function importClick(text) {
  if (importPending) {
    applyImport(importPending);
    return;
  }
  const res = checkSave(text);
  if (!res.ok) {
    setDataMsg(res.error, res.vars);
    return;
  }
  importPending = res;
  setDataMsg("imp_preview", previewVars(res));
  $("btn-import").textContent = t("import_confirm");
  importTimer = setTimeout(() => {
    disarmImport();
    setDataMsg("");
  }, 6000);
}
// Conserva una copia recuperabile prima di un reset o di un'importazione.
// localStorage non ha transazioni tra chiavi. Ripristina solo le scritture riuscite.
const BACKUP_KEY = "ctcProgressBackup";
function replaceProgress(nextStats, nextSettings) {
  const written = [];
  function write(key, value) {
    const old = saves.get(key);
    if (old === value) return;
    saves.set(key, value);
    written.push({ key, old, value });
    if (saves.get(key) !== value) throw new Error("Save verification failed");
  }
  try {
    if (reloadingSave) return false;
    if (!checkSaveRevision() || saves.get("ctcSettings") !== settingsRevision) {
      setDataMsg("imp_conflict");
      return false;
    }
    const backup = JSON.stringify(savePayload());
    const next = JSON.stringify(nextStats);
    const prefs = nextSettings ? JSON.stringify({ ...settings, ...nextSettings }) : settingsRevision;
    if (!checkSave(backup).ok) throw new Error("Invalid backup");
    write(BACKUP_KEY, backup);
    if (nextSettings) write("ctcSettings", prefs);
    write("highScore", String(Number(nextStats.best?.classic) || 0));
    // Evita che il recupero automatico annulli un reset o un’importazione.
    write("ctcStatsPrevious", next);
    if (!checkSaveRevision()) throw new Error("Save changed");
    write("ctcStats", next);
    statsRevision = next;
    settingsRevision = prefs;
    clearRunSave(); // [v2.1.0] la corsa sospesa era dei progressi appena sostituiti
    $("btn-restore")?.classList.remove("hidden");
    return true;
  } catch (err) {
    let restored = true;
    for (const { key, old, value } of written.reverse()) {
      try {
        if (saves.get(key) !== value) {
          restored = false;
          continue;
        }
        if (old === null) saves.remove(key);
        else saves.set(key, old);
        if (saves.get(key) !== old) restored = false;
      } catch (rollbackError) {
        restored = false;
      }
    }
    if (!restored) showSaveWarning("storage");
    setDataMsg(restored ? "imp_storage" : "imp_partial");
    return false;
  } finally {
    disarmImport();
  }
}
function applyImport(res) {
  if (!replaceProgress(res.stats, res.settings)) return;
  reloadingSave = true;
  setDataMsg("imp_done");
  setTimeout(() => location.reload(), 600);
}
function previewBackup() {
  disarmImport();
  try {
    const text = saves.get(BACKUP_KEY);
    if (!text) return setDataMsg("imp_not_save");
    $("data-area").value = text;
    importClick(text);
  } catch (e) {
    setDataMsg("imp_storage");
  }
}
function readImportFile(file) {
  if (!file) return;
  if (file.size > SAVE_MAX) {
    setDataMsg("imp_too_big");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    $("data-area").value = String(reader.result || "");
    disarmImport();
    importClick($("data-area").value);
  };
  reader.onerror = () => setDataMsg("imp_unreadable");
  reader.readAsText(file);
}

// ---- SCHERMATE ----
function optionsRender(which) {
  if (which === "access") refreshAccess();
  if (which === "data") {
    disarmImport();
    setDataMsg("");
    $("data-area").placeholder = t("data_placeholder");
    try {
      $("btn-restore").classList.toggle("hidden", !saves.get(BACKUP_KEY));
    } catch (e) {
      $("btn-restore").classList.add("hidden");
    }
  }
}

// ---- TESTI EN / IT ----
Object.assign(I18N.en, {
  access: "GRAPHICS & ACCESSIBILITY",
  data: "SAVES",
  restore: "PREVIEW BACKUP",
  imp_conflict: "Data changed in another tab. Reload before replacing it.",
  imp_partial: "Restore incomplete. Check your backup before continuing.",
  on: "ON",
  off: "OFF",
  opt_quality: "QUALITY",
  q_auto: "AUTO",
  q_high: "HIGH",
  q_low: "LOW",
  opt_shake: "SCREEN SHAKE",
  sh_on: "ON",
  sh_low: "REDUCED",
  sh_off: "OFF",
  opt_colorblind: "COLORBLIND MODE",
  opt_contrast: "HIGH CONTRAST",
  opt_vibrate: "VIBRATION",
  opt_aids: "VISUAL AIDS", // [v1.8.0]
  opt_autofs: "AUTO FULL SCREEN",
  opt_sens: "Sensitivity (mouse / touch)",
  opt_dash: "DASH", // [v1.9.2]; [v1.9.4] ufficiale
  opt_note:
    "These options never change the rules: the Daily stays the same for everyone. Only exception: turning off the Dash (Classic, Daily and Practice).",
  data_info: "Move your progress between Itch.io, the website and the Windows app.",
  export: "EXPORT PROGRESS",
  import: "IMPORT CODE",
  import_file: "FROM FILE",
  import_confirm: "CONFIRM IMPORT",
  data_placeholder: "Your save code appears here. To import, paste a code here.",
  exp_file_copied: "File downloaded and code copied.",
  exp_file_manual: "File downloaded. Press Ctrl+C to copy the code too.",
  exp_copied: "Code copied. Keep it somewhere safe.",
  exp_manual: "Press Ctrl+C to copy the code.",
  imp_preview:
    "Save from v{v}: level {lv}, {g} games, Classic record {r}. This REPLACES your current progress. Press CONFIRM IMPORT.",
  imp_done: "Progress imported. Reloading...",
  imp_unreadable: "This code or file can't be read.",
  imp_not_save: "This is not a Catch the Coin save.",
  imp_format: "This save format is not supported.",
  imp_too_new: "This save comes from a newer version: update the game first.",
  imp_too_big: "This file is too big to be a save.",
  imp_bad_record: "This save has an invalid record ({f}). Nothing was changed.", // [v2.1.0]
  imp_storage: "The browser blocked saving. Nothing was changed."
});
Object.assign(I18N.it, {
  access: "GRAFICA E ACCESSIBILITÀ",
  data: "SALVATAGGI",
  restore: "ANTEPRIMA BACKUP",
  imp_conflict: "Dati modificati in un’altra scheda. Ricarica prima di sostituirli.",
  imp_partial: "Ripristino incompleto. Controlla il backup prima di continuare.",
  on: "SÌ",
  off: "NO",
  opt_quality: "QUALITÀ",
  q_auto: "AUTO",
  q_high: "ALTA",
  q_low: "BASSA",
  opt_shake: "SCUOTIMENTO",
  sh_on: "SÌ",
  sh_low: "RIDOTTO",
  sh_off: "NO",
  opt_colorblind: "DALTONICI",
  opt_contrast: "ALTO CONTRASTO",
  opt_vibrate: "VIBRAZIONE",
  opt_aids: "AIUTI VISIVI", // [v1.8.0]
  opt_autofs: "SCHERMO INTERO AUTOMATICO",
  opt_sens: "Sensibilità (mouse / touch)",
  opt_dash: "DASH", // [v1.9.2]; [v1.9.4] ufficiale
  opt_note:
    "Queste opzioni non cambiano le regole: la Giornaliera resta uguale per tutti. Unica eccezione: spegnere il Dash (Classic, Giornaliera e Allenamento).",
  data_info: "Porta i tuoi progressi tra Itch.io, il sito e l'app per Windows.",
  export: "ESPORTA PROGRESSI",
  import: "IMPORTA CODICE",
  import_file: "DA FILE",
  import_confirm: "CONFERMA IMPORTAZIONE",
  data_placeholder: "Qui compare il tuo codice. Per importare, incolla qui un codice.",
  exp_file_copied: "File scaricato e codice copiato.",
  exp_file_manual: "File scaricato. Premi Ctrl+C per copiare anche il codice.",
  exp_copied: "Codice copiato. Conservalo in un posto sicuro.",
  exp_manual: "Premi Ctrl+C per copiare il codice.",
  imp_preview:
    "Salvataggio della v{v}: livello {lv}, {g} partite, record Classic {r}. SOSTITUISCE i progressi attuali. Premi CONFERMA IMPORTAZIONE.",
  imp_done: "Progressi importati. Ricarico...",
  imp_unreadable: "Questo codice o file non si riesce a leggere.",
  imp_not_save: "Questo non è un salvataggio di Catch the Coin.",
  imp_format: "Questo formato di salvataggio non è supportato.",
  imp_too_new: "Questo salvataggio viene da una versione più nuova: aggiorna prima il gioco.",
  imp_too_big: "Questo file è troppo grande per essere un salvataggio.",
  imp_bad_record: "Questo salvataggio ha un record non valido ({f}). Non è cambiato nulla.", // [v2.1.0]
  imp_storage: "Il browser ha bloccato il salvataggio. Non è cambiato nulla."
});

// ---- COLLEGAMENTO CON game.js ----
window.CTC_OPTIONS = { render: optionsRender, checkSave, encodeSave, decodeSave };

onClick("btn-quality", () => changeSetting("quality", nextOf(QUALITY_STEPS, settings.quality)));
onClick("btn-shake", () => changeSetting("shake", nextOf(SHAKE_STEPS, settings.shake)));
onClick("btn-colorblind", () => changeSetting("colorblind", !settings.colorblind));
onClick("btn-contrast", () => changeSetting("contrast", !settings.contrast));
onClick("btn-vibrate", () => {
  changeSetting("vibrate", !settings.vibrate);
  vibrate(60); // piccola prova
});
onClick("btn-aids", () => changeSetting("aids", !settings.aids)); // [v1.8.0]
onClick("btn-autofs", () => changeSetting("autoFullscreen", !settings.autoFullscreen));
onClick("btn-dash-opt", () => changeSetting("dash", !settings.dash)); // [v1.9.2]
onClick("btn-bossfx", () => changeSetting("bossFx", !settings.bossFx)); // [v2.0.0]
$("sens-range").addEventListener("input", (e) => {
  const v = Math.min(150, Math.max(50, Number(e.target.value) || 100));
  changeSetting("sensitivity", Math.round(v / 10) / 10);
});
onClick("btn-restore", previewBackup);
$("data-area").addEventListener("input", () => {
  disarmImport();
  setDataMsg("");
});
onClick("btn-export", exportProgress);
onClick("btn-import", () => importClick($("data-area").value));
onClick("btn-import-file", () => $("import-file").click());
$("import-file").addEventListener("change", (e) => {
  readImportFile(e.target.files && e.target.files[0]);
  e.target.value = "";
});
applyContrastClass();
applyLang(); // traduce i pulsanti nuovi
