#!/usr/bin/env node
/* Controllo del catalogo di Musica Free.
   Gira senza dipendenze:  node strumenti/controlla-catalogo.mjs
   Esce con codice 1 se trova errori (file mancanti, tempi rotti, JSON non valido).
   Gli avvisi (per esempio righe in ritardo: oltre 6 secondi di pausa dopo la
   fine stimata della riga cantata prima) non bloccano. */
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const radice = resolve(dirname(fileURLToPath(import.meta.url)), "..");
let errori = 0;
let avvisi = 0;
function errore(msg) { errori++; console.log("ERRORE  " + msg); }
function avviso(msg) { avvisi++; console.log("AVVISO  " + msg); }

let cat;
try {
  cat = JSON.parse(readFileSync(resolve(radice, "catalogo.json"), "utf8"));
} catch (e) {
  console.log("ERRORE  catalogo.json non leggibile: " + e.message);
  process.exit(1);
}
const brani = Array.isArray(cat.brani) ? cat.brani : [];
if (!brani.length) errore("catalogo.json non contiene brani");

const sezione = (r) => /^\[.+\]$/.test(String(r).trim());

/* sillabe approssimate e durata stimata di una riga cantata (circa 0,3 s per sillaba) */
function sillabeRiga(r) {
  const t = String(r || "").toLowerCase().replace(/[^a-zàèéìòù\s']/g, " ");
  let n = 0;
  t.split(/\s+/).forEach((w) => { const m = w.match(/[aeiouàèéìòù]+/g); if (m) n += m.length; });
  return Math.max(3, n);
}
function durataRiga(r) { return Math.min(8, Math.max(1.5, 0.3 * sillabeRiga(r))); }

function controllaFile(percorso, etichetta, limiteMB, obbligatorio) {
  if (!percorso) {
    if (obbligatorio) errore(etichetta + " non indicato");
    return;
  }
  const pieno = resolve(radice, percorso);
  if (!existsSync(pieno)) {
    errore(etichetta + " mancante: " + percorso);
    return;
  }
  const mb = statSync(pieno).size / 1048576;
  if (mb < 0.01) errore(etichetta + " vuoto: " + percorso);
  if (mb > limiteMB) avviso(etichetta + " pesante (" + mb.toFixed(1) + " MB, limite " + limiteMB + " MB): " + percorso);
}

const visti = new Set();
brani.forEach((b, n) => {
  const nome = "[" + (n + 1) + "] " + (b.titolo || b.id || "?");
  if (!b.id) errore(nome + ": manca l'id");
  else if (visti.has(b.id)) errore(nome + ": id duplicato " + b.id);
  else visti.add(b.id);
  if (!b.titolo) errore(nome + ": manca il titolo");
  if (!/^\d{4}$/.test(String(b.anno || ""))) errore(nome + ": anno non valido");
  if (!b.tipologia) errore(nome + ": manca la tipologia");
  controllaFile(b.file_mp3, "MP3", 12, true);
  controllaFile(b.file_pdf, "PDF", 5, true);
  if (b.file_mp3_leggero) controllaFile(b.file_mp3_leggero, "MP3 leggero", 5, false);
  const righe = String(b.testo || "").split("\n").map((r) => r.trim()).filter((r) => r.length > 0);
  if (!righe.length) errore(nome + ": testo vuoto");
  if (b.tempi !== undefined) {
    if (!Array.isArray(b.tempi)) errore(nome + ": tempi non è una lista");
    else if (b.tempi.length !== righe.length) errore(nome + ": tempi " + b.tempi.length + " ma righe " + righe.length);
    else {
      let prec = -1;
      let precCantato = -1;
      let precCantatoRiga = -1;
      b.tempi.forEach((t, i) => {
        if (typeof t !== "number" || !isFinite(t) || t < 0) {
          errore(nome + ": tempo non valido alla riga " + (i + 1));
          return;
        }
        if (t < prec) errore(nome + ": riga " + (i + 1) + " fuori ordine");
        prec = t;
        if (sezione(righe[i])) return;
        if (precCantato >= 0 && t - (precCantato + durataRiga(righe[precCantatoRiga])) > 6) {
          avviso(nome + ": riga " + (i + 1) + " in ritardo di " + (t - (precCantato + durataRiga(righe[precCantatoRiga]))).toFixed(1) + " s");
        }
        precCantato = t;
        precCantatoRiga = i;
      });
    }
  }
});

(Array.isArray(cat.ultimi) ? cat.ultimi : []).forEach((id) => {
  if (!visti.has(id)) errore("ultimi: id non presente tra i brani: " + id);
});

console.log("\nControllo finito: " + brani.length + " brani, " + errori + " errori, " + avvisi + " avvisi.");
process.exit(errori ? 1 : 0);
