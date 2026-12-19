/* [v2.0.1] Test delle lingue (spagnolo, tedesco, francese) e delle rifiniture del Re (chiamati da tests/run.js).
   Ogni test stampa PASS/FAIL + evidenza misurata, come gli altri. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadGame, makeContext } = require("./harness.js");
const { scriptFiles } = require("../tools/game-files.js");

const ROOT = path.join(__dirname, "..");

// carica tutto il gioco come index.html, con la lingua del browser e i salvataggi indicati
function bootWith(language, store) {
  const ctx = makeContext(store);
  ctx.navigator = { language };
  for (const f of scriptFiles(ROOT))
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  return ctx;
}
const placeholders = (s) => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(",");

module.exports = function languageTests(check) {
  const h = loadGame();
  const run = (code) => vm.runInContext(code, h.ctx);

  // stesse chiavi dell'inglese in ogni lingua, nessun testo vuoto, stessi segnaposto ({n}, {s}...)
  {
    const all = run("({ langs: LANGS, i18n: I18N })");
    const en = all.i18n.en;
    const report = {};
    let ok = JSON.stringify(all.langs) === JSON.stringify(["en", "it", "es", "de", "fr"]);
    for (const l of all.langs) {
      const d = all.i18n[l] || {};
      const missing = Object.keys(en).filter((k) => !(k in d));
      const extra = Object.keys(d).filter((k) => !(k in en));
      const empty = Object.keys(d).filter((k) => typeof d[k] !== "string" || !d[k].trim());
      const ph = Object.keys(en).filter((k) => k in d && placeholders(en[k]) !== placeholders(d[k]));
      report[l] = { chiavi: Object.keys(d).length, mancanti: missing, extra, vuoti: empty, segnaposto: ph };
      if (missing.length || extra.length || empty.length || ph.length) ok = false;
    }
    check("Lingue: EN/IT/ES/DE/FR con le stesse chiavi, nessun testo vuoto, stessi segnaposto", ok,
      Object.entries(report).map(([l, r]) => `${l}=${r.chiavi}` + (r.mancanti.length + r.extra.length + r.vuoti.length + r.segnaposto.length ? JSON.stringify(r) : "")).join(" "));
  }

  // ogni testo usato dal gioco esiste in tutte le lingue (anche le chiavi composte, come card_ + id)
  {
    const res = run(`(() => {
      const keys = [];
      ACH.forEach((a) => keys.push("ach_" + a.id, "achd_" + a.id));
      MODES.forEach((m) => keys.push("mode_" + m));
      SKINS.forEach((s) => keys.push("skin_" + s.id));
      return LANGS.map((l) => { lang = l; return [l, keys.filter((k) => !(k in I18N[l]))]; });
    })()`);
    run('lang = "en"');
    check("Lingue: obiettivi, modalità e skin tradotti in tutte e cinque", res.every(([, miss]) => miss.length === 0),
      res.map(([l, m]) => `${l}:${m.length ? m.join("/") : "ok"}`).join(" "));
  }

  // lingua del browser: es-ES, de-AT, fr-CA riconosciute; una lingua che il gioco non ha resta in inglese
  {
    const got = ["es-ES", "de-AT", "fr-CA", "it-IT", "pt-BR", "en-GB"].map((l) => vm.runInContext("settings.lang", bootWith(l)));
    check("Lingue: scelta automatica dal browser (es, de, fr, it; altre = en)",
      got.join(",") === "es,de,fr,it,en,en", got.join(","));
  }

  // la lingua salvata resta dopo il riavvio; un valore sconosciuto torna a quella del browser
  {
    const kept = ["es", "de", "fr"].map((l) => bootWith("en-US", { ctcSettings: JSON.stringify({ lang: l, welcomeDone: true }) }));
    const bad = bootWith("de-DE", { ctcSettings: JSON.stringify({ lang: "xx", welcomeDone: true }) });
    const texts = kept.map((c) => vm.runInContext('t("start") + "|" + t("boss_name")', c));
    check("Lingue: scelta salvata mantenuta al riavvio, valore non valido ignorato",
      kept.map((c) => vm.runInContext("settings.lang", c)).join(",") === "es,de,fr" && vm.runInContext("settings.lang", bad) === "de" &&
        texts.join(" ") === "JUGAR|EL REY MURCIÉLAGO START|DER FLEDERMAUSKÖNIG JOUER|LE ROI DES CHAUVES-SOURIS",
      `salvate=${kept.map((c) => vm.runInContext("settings.lang", c))} non valida→${vm.runInContext("settings.lang", bad)} testi=${texts.join(" ")}`);
  }

  // cambio lingua dalle Impostazioni: pulsanti per tutte e cinque, salvataggio e testi aggiornati
  {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const btns = [...html.matchAll(/class="btn btn-small lang-btn" data-lang="([a-z]+)"/g)].map((m) => m[1]);
    run('setLang("fr")');
    const saved = JSON.parse(h.ctx.localStorage.getItem("ctcSettings")).lang;
    const txt = run('t("settings") + "|" + t("save_failed")');
    run('setLang("en")');
    check("Lingue: 5 pulsanti nelle Impostazioni, setLang salva e cambia i testi (anche gli avvisi di salvataggio)",
      btns.join(",") === "en,it,es,de,fr" && saved === "fr" && txt.startsWith("OPTIONS|Échec"),
      `pulsanti=${btns} salvata=${saved} testi=${txt}`);
  }

  // francese: prima di : ! ? ; uno spazio che non va a capo
  {
    const fr = run("I18N.fr");
    const bad = Object.keys(fr).filter((k) => / [:!?;]/.test(fr[k]));
    check("Lingue: francese con spazio indivisibile prima di : ! ? ;", bad.length === 0, bad.length ? bad.join(",") : "nessuno spazio normale");
  }

  // [v2.0.1] skin del Re senza aura nera; crediti delle tracce del boss con i titoli nuovi
  {
    const noAura = run('typeof drawKingAura === "undefined"');
    const files = ["index.html", "CREDITS.txt", "README.md"].map((f) => fs.readFileSync(path.join(ROOT, f), "utf8"));
    const credits = files.every((s) => s.includes("The Hollow Protocol (Corrupted)") && !/[\/d] "?Hollow Protocol/.test(s));
    check("Rifiniture del Re: niente aura sulla skin Re; crediti 'The Hollow Protocol (Corrupted)' ovunque", noAura && credits,
      `aura tolta=${noAura} crediti=${credits}`);
  }
};
