/* [v1.9.4] Elenco dei file del gioco: UNA sola fonte, i tag <script> di index.html.
   Test, bot di bilanciamento, impronta dei report e fotografia (trace) leggono da qui,
   così aggiungere o spostare un modulo richiede di cambiare solo index.html (più sw.js,
   controllato da un test). */
"use strict";
const fs = require("fs");
const path = require("path");

// file facoltativi caricati dopo il nucleo: il gioco funziona anche senza (vedi i test)
const EXTRA_FILES = ["progress.js", "options.js", "welcome.js"];

function scriptFiles(root) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const out = [];
  const re = /<script\s+src="([^"?]+)/g; // solo l'attributo src dei tag <script> del nostro index.html
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}
// nucleo del gioco: tutto tranne i file facoltativi, nell'ordine di index.html
function coreFiles(root) {
  return scriptFiles(root).filter((f) => !EXTRA_FILES.includes(f));
}

module.exports = { scriptFiles, coreFiles, EXTRA_FILES };
