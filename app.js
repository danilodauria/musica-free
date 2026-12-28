/* Musica Free — like anonimi, conteggio download, Karaoke e Jukebox.
   Nessun server: i numeri arrivano da Abacus (contatore pubblico, senza account).
   Tutto il resto vive nel browser. */
(function () {
  "use strict";

  var ABACUS = "https://abacus.jasoncameron.dev";
  var NAMESPACE = "danilodauria-musica-free";
  var DURATA_CACHE = 2 * 60 * 1000;

  function catalogo() {
    return (window.MF && typeof window.MF.brani === "function") ? window.MF.brani() : [];
  }
  function branoDa(id) {
    var lista = catalogo();
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
    return null;
  }
  function numero(n) {
    if (typeof n !== "number" || isNaN(n)) return "—";
    return n.toLocaleString("it-IT");
  }
  function secondi(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ":" + (s < 10 ? "0" + s : s);
  }
  function leggi(chiave, difetto) {
    try { var v = localStorage.getItem(chiave); return v === null ? difetto : v; } catch (e) { return difetto; }
  }
  function scrivi(chiave, valore) {
    try { localStorage.setItem(chiave, valore); } catch (e) {}
  }

  /* --- memoria del punto di ascolto: si riprende da dove si era rimasti ---
     il karaoke di prova dell'Area autore (non pubblicato) non si ricorda mai --- */
  var ID_PROVA = "prova-autore";
  function ricordaBrano(id) { return !!id && id !== ID_PROVA; }
  function posLeggi(id) {
    if (!ricordaBrano(id)) return 0;
    var v = parseFloat(leggi("mf-pos-" + id, ""));
    return isFinite(v) && v > 0 ? v : 0;
  }
  function posScrivi(id, t) {
    if (!ricordaBrano(id) || !isFinite(t) || t < 0) return;
    scrivi("mf-pos-" + id, String(Math.round(t * 10) / 10));
  }
  function ultimoScrivi(id) {
    if (!ricordaBrano(id)) return;
    scrivi("mf-ultimo", JSON.stringify({ id: id, quando: Date.now() }));
  }
  function ultimoLeggi() {
    try { var d = JSON.parse(leggi("mf-ultimo", "")); return (d && d.id) ? d : null; } catch (e) { return null; }
  }

  /* --- file da ascoltare: la versione leggera se c'è, altrimenti l'originale --- */
  function fileAscolto(b) {
    return (b && (b.file_mp3_leggero || b.file_mp3)) || "";
  }

  /* --- brani tenuti offline su questo dispositivo (cache dedicata) --- */
  var CACHE_OFFLINE = "musica-free-offline";
  function offlineFatto(id) { return leggi("mf-offline-" + id, "") === "1"; }
  function segnaOffline(btn, id) {
    var fatto = offlineFatto(id);
    btn.textContent = fatto ? "✓ Offline" : "⇩ Tieni offline";
    btn.classList.toggle("offline-fatto", fatto);
  }
  function tieniOffline(btn) {
    var b = branoDa(btn.getAttribute("data-id"));
    if (!b) return;
    if (offlineFatto(b.id)) { segnaOffline(btn, b.id); return; }
    if (!("caches" in window)) { btn.textContent = "Offline non disponibile"; return; }
    btn.disabled = true;
    btn.textContent = "Scarico…";
    var urls = [fileAscolto(b), b.file_pdf].filter(Boolean);
    caches.open(CACHE_OFFLINE).then(function (c) {
      var i = 0;
      function passo() {
        if (i >= urls.length) return Promise.resolve();
        var url = urls[i++];
        return fetch(url, { cache: "no-store" }).then(function (r) {
          if (!r.ok) throw new Error(String(r.status));
          return c.put(url, r.clone());
        }).then(passo);
      }
      return passo();
    }).then(function () {
      scrivi("mf-offline-" + b.id, "1");
      btn.disabled = false;
      segnaOffline(btn, b.id);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = "Riprova offline";
    });
  }

  /* --- controlli sul blocco schermo del telefono (Media Session) --- */
  function sessioneMedia(audio, brano, extra) {
    if (!("mediaSession" in navigator) || !brano) return;
    try {
      if (typeof window.MediaMetadata === "function") {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: brano.titolo,
          artist: "Danilo D'Auria",
          album: "Musica Free " + (brano.anno || ""),
          artwork: [
            { src: "icona-192.png", sizes: "192x192", type: "image/png" },
            { src: "icona-512.png", sizes: "512x512", type: "image/png" }
          ]
        });
      }
      navigator.mediaSession.setActionHandler("play", function () { audio.play().catch(function () {}); });
      navigator.mediaSession.setActionHandler("pause", function () { audio.pause(); });
      navigator.mediaSession.setActionHandler("seekto", function (d) {
        if (d && typeof d.seekTime === "number") audio.currentTime = d.seekTime;
      });
      navigator.mediaSession.setActionHandler("previoustrack", (extra && extra.indietro) ? extra.indietro : null);
      navigator.mediaSession.setActionHandler("nexttrack", (extra && extra.avanti) ? extra.avanti : null);
    } catch (e) {}
  }
  function posizioneMedia(audio) {
    if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    try {
      var d = audio.duration;
      if (isFinite(d) && d > 0) {
        navigator.mediaSession.setPositionState({
          duration: d,
          position: Math.min(d, Math.max(0, audio.currentTime)),
          playbackRate: audio.playbackRate || 1
        });
      }
    } catch (e) {}
  }

  /* ===================================================================
     1. Contatori anonimi: like e download
     =================================================================== */
  var memoria = {};
  var contatoriCaricati = false;

  function contatoreGet(chiave, forza) {
    var c = memoria[chiave];
    if (!forza && c && (Date.now() - c.quando) < DURATA_CACHE) return Promise.resolve(c.valore);
    return fetch(ABACUS + "/get/" + NAMESPACE + "/" + encodeURIComponent(chiave), { cache: "no-store", mode: "cors" })
      .then(function (r) {
        // 404 vuol dire contatore mai usato: resta il trattino, nessun numero inventato
        if (r.status === 404) return { value: null };
        if (r.status === 429) throw new Error("troppe richieste");
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (d) {
        var v = (d && typeof d.value === "number") ? d.value : null;
        if (v === null) return null;
        memoria[chiave] = { valore: v, quando: Date.now() };
        return v;
      });
  }

  /* usata dall'Area autore quando pubblica un brano nuovo */
  window.MFPreparaContatori = function (id) {
    return Promise.all([preparaContatore(id + "__like"), preparaContatore(id + "__download")]);
  };

  /* crea il contatore a 0 la prima volta, così le letture non danno 404 */
  function preparaContatore(chiave) {
    if (memoria[chiave]) return Promise.resolve(memoria[chiave].valore);
    return fetch(ABACUS + "/create/" + NAMESPACE + "/" + encodeURIComponent(chiave) + "?initializer=0", { cache: "no-store", mode: "cors" })
      .then(function (r) {
        if (r.status === 201) { memoria[chiave] = { valore: 0, quando: Date.now() }; return 0; }
        if (r.status === 409) return 0; // esisteva già
        return null;
      })
      .catch(function () { return null; });
  }

  function contatoreHit(chiave, tentativo) {
    tentativo = tentativo || 0;
    return fetch(ABACUS + "/hit/" + NAMESPACE + "/" + encodeURIComponent(chiave), { cache: "no-store", mode: "cors" })
      .then(function (r) {
        if (r.status === 429 && tentativo < 2) throw new Error("riprova");
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (d) {
        var v = (d && typeof d.value === "number") ? d.value : null;
        if (v !== null) memoria[chiave] = { valore: v, quando: Date.now() };
        return v;
      })
      .catch(function (err) {
        if (String(err.message) === "riprova" && tentativo < 2) {
          return new Promise(function (ok) { setTimeout(ok, 1200 * (tentativo + 1)); })
            .then(function () { return contatoreHit(chiave, tentativo + 1); });
        }
        throw err;
      });
  }

  function mostraContatore(chiave, valore) {
    var nodi = document.querySelectorAll('[data-contatore="' + chiave + '"]');
    for (var i = 0; i < nodi.length; i++) {
      nodi[i].textContent = nodi[i].classList.contains("cuore-jb") ? "♥ " + numero(valore) : numero(valore);
    }
  }

  function aggiornaDaMemoria() {
    var nodi = document.querySelectorAll("[data-contatore]");
    for (var i = 0; i < nodi.length; i++) {
      var c = memoria[nodi[i].getAttribute("data-contatore")];
      if (c) mostraContatore(nodi[i].getAttribute("data-contatore"), c.valore);
    }
  }

  function caricaContatori() {
    if (contatoriCaricati) return;
    contatoriCaricati = true;
    var chiavi = [];
    catalogo().forEach(function (b) {
      chiavi.push(b.id + "__like");
      chiavi.push(b.id + "__download");
    });
    // una richiesta alla volta: il servizio accetta 30 richieste ogni 3 secondi
    var i = 0;
    (function passo() {
      if (i >= chiavi.length) return;
      var chiave = chiavi[i++];
      contatoreGet(chiave).then(function (v) {
        if (v !== null) mostraContatore(chiave, v);
      }).catch(function () {}).then(function () {
        setTimeout(passo, 220);
      });
    })();
  }

  function caricaLike(chiave) {
    contatoreGet(chiave, true).then(function (v) { if (v !== null) mostraContatore(chiave, v); }).catch(function () {});
  }

  function segnaLike(btn) {
    var id = btn.getAttribute("data-id");
    var chiave = id + "__like";
    var fato = "mf-like-" + id;

    function aggiorna() {
      var gia = leggi(fato, "") === "1";
      btn.classList.toggle("messo", gia);
      btn.setAttribute("aria-pressed", gia ? "true" : "false");
      btn.querySelector(".etichetta-like").textContent = gia ? "Ti piace" : "Mi piace";
    }
    aggiorna();

    btn.addEventListener("click", function () {
      if (leggi(fato, "") === "1") return;
      btn.disabled = true;
      contatoreHit(chiave).then(function (v) {
        scrivi(fato, "1");
        if (v !== null) mostraContatore(chiave, v);
        aggiorna();
      }).catch(function () {
        btn.disabled = false;
      }).then(function () {
        btn.disabled = false;
      });
    });
  }

  function contaDownload(id) {
    var chiave = id + "__download";
    try {
      var tot = parseInt(localStorage.getItem("mf-download-locali") || "0", 10) || 0;
      tot += 1;
      localStorage.setItem("mf-download-locali", String(tot));
      var per = parseInt(localStorage.getItem("mf-download-" + id) || "0", 10) || 0;
      localStorage.setItem("mf-download-" + id, String(per + 1));
      aggiornaDownloadLocali();
    } catch (e) {}
    contatoreHit(chiave).then(function (v) { if (v !== null) mostraContatore(chiave, v); }).catch(function () {});
  }

  function aggiornaDownloadLocali() {
    var dl = document.getElementById("download-locali");
    if (!dl) return;
    var tot = 0;
    try { tot = parseInt(localStorage.getItem("mf-download-locali") || "0", 10) || 0; } catch (e) {}
    dl.textContent = tot ? "Download segnati da questo browser: " + tot : "";
    dl.hidden = !tot;
  }

  /* ===================================================================
     2. Karaoke
     =================================================================== */
  var kar = {
    finestra: document.getElementById("karaoke"),
    audio: document.getElementById("kar-audio"),
    titolo: document.getElementById("kar-titolo"),
    anno: document.getElementById("kar-anno"),
    prima: document.getElementById("kar-prima"),
    riga: document.getElementById("kar-riga"),
    dopo: document.getElementById("kar-dopo"),
    avvia: document.getElementById("kar-avvia"),
    progresso: document.getElementById("kar-progresso"),
    tempo: document.getElementById("kar-tempo"),
    durata: document.getElementById("kar-durata"),
    velocita: document.getElementById("kar-velocita"),
    tono: document.getElementById("kar-tono"),
    volume: document.getElementById("kar-volume"),
    scarto: document.getElementById("kar-scarto"),
    regia: document.getElementById("kar-regia"),
    sezione: document.getElementById("kar-sezione"),
    conto: document.getElementById("kar-conto"),
    brano: null,
    righe: [],
    tempi: [],
    indice: -1,
    scartoVal: 0,
    inRegia: false,
    giro: null
  };

  function spezzaTesto(testo) {
    return String(testo || "").split("\n").map(function (r) { return r.trim(); }).filter(function (r) { return r.length > 0; });
  }

  function stimaTempi(righe, durata) {
    var inizio = Math.min(2, durata * 0.06);
    var fine = Math.max(inizio + 1, durata - Math.min(3, durata * 0.05));
    var pesi = righe.map(function (r) { return Math.max(6, r.replace(/[\[\]]/g, "").length); });
    var totale = pesi.reduce(function (a, b) { return a + b; }, 0);
    var tempi = [], acc = inizio;
    for (var i = 0; i < righe.length; i++) {
      tempi.push(Math.round(acc * 100) / 100);
      acc += (pesi[i] / totale) * (fine - inizio);
    }
    return tempi;
  }

  /* --- Analisi della traccia: trova i momenti in cui canta la voce --- */

  function fft(ri, ii) {
    var n = ri.length, i, j, bit, t;
    for (i = 1, j = 0; i < n; i++) {
      bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        t = ri[i]; ri[i] = ri[j]; ri[j] = t;
        t = ii[i]; ii[i] = ii[j]; ii[j] = t;
      }
    }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len;
      var wr = Math.cos(ang), wi = Math.sin(ang);
      var mezzo = len >> 1;
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (var k = 0; k < mezzo; k++) {
          var ur = ri[i + k], ui = ii[i + k];
          var xr = ri[i + k + mezzo], xi = ii[i + k + mezzo];
          var vr = xr * cr - xi * ci;
          var vi = xr * ci + xi * cr;
          ri[i + k] = ur + vr; ii[i + k] = ui + vi;
          ri[i + k + mezzo] = ur - vr; ii[i + k + mezzo] = ui - vi;
          var ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }

  function percentuale(lista, p) {
    var copia = lista.slice().sort(function (a, b) { return a - b; });
    var i = Math.min(copia.length - 1, Math.max(0, Math.round((copia.length - 1) * p)));
    return copia[i];
  }

  /* restituisce l'elenco dei fraseggi cantati, in secondi */
  function fraseggiCantati(audio) {
    var sorgente = audio.getChannelData(0);
    var sr = audio.sampleRate;
    var passo = Math.max(1, Math.round(sr / 8000));
    var n = Math.floor(sorgente.length / passo);
    var segnale = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var somma = 0;
      for (var k = 0; k < passo; k++) somma += sorgente[i * passo + k];
      segnale[i] = somma / passo;
    }
    var fs = sr / passo;
    var N = 512, hop = Math.max(64, Math.round(fs * 0.032));
    var ri = new Float32Array(N), ii = new Float32Array(N);
    var hann = new Float32Array(N);
    for (var h = 0; h < N; h++) hann[h] = 0.5 - 0.5 * Math.cos((2 * Math.PI * h) / (N - 1));
    var bLo = Math.max(1, Math.round(280 / (fs / N)));
    var bHi = Math.round(3600 / (fs / N));
    var bTot = Math.max(2, Math.round(70 / (fs / N)));
    var bBassi = Math.round(180 / (fs / N));
    var db = [], ratio = [], tempi = [];
    for (var pos = 0; pos + N <= segnale.length; pos += hop) {
      for (var q = 0; q < N; q++) { ri[q] = segnale[pos + q] * hann[q]; ii[q] = 0; }
      fft(ri, ii);
      var tot = 0, voc = 0, bassi = 0;
      for (var b = bTot; b < N / 2; b++) {
        var e = ri[b] * ri[b] + ii[b] * ii[b];
        tot += e;
        if (b >= bLo && b <= bHi) voc += e;
        if (b <= bBassi) bassi += e;
      }
      db.push(10 * Math.log10(tot + 1e-9));
      ratio.push(tot > 0 ? voc / tot : 0);
      tempi.push(pos / fs);
    }
    if (!db.length) return [];
    var pavimento = percentuale(db, 0.2);
    var cima = percentuale(db, 0.95);
    var soglia = pavimento + 0.25 * (cima - pavimento);
    var attivo = db.map(function (v, i2) { return v > soglia && ratio[i2] > 0.30; });
    // unisco i fotogrammi vicini e scarto i pezzi troppo corti
    var pezzi = [], inCorso = null;
    for (var f = 0; f < attivo.length; f++) {
      if (attivo[f]) {
        if (!inCorso) inCorso = { inizio: tempi[f], fine: tempi[f] };
        else inCorso.fine = tempi[f];
      } else if (inCorso) {
        pezzi.push(inCorso); inCorso = null;
      }
    }
    if (inCorso) pezzi.push(inCorso);
    var uniti = [];
    pezzi.forEach(function (p) {
      var ultimo = uniti[uniti.length - 1];
      if (ultimo && p.inizio - ultimo.fine < 0.55) ultimo.fine = p.fine;
      else uniti.push({ inizio: p.inizio, fine: p.fine });
    });
    return uniti.filter(function (p) { return (p.fine - p.inizio) >= 0.30; });
  }

  /* quanto «dura» una riga: numero di sillabe, con un minimo */
  function pesoRiga(r) {
    var testo = String(r || "").toLowerCase().replace(/[^a-zàèéìòù\s']/g, " ");
    var n = 0;
    testo.split(/\s+/).forEach(function (parola) {
      var gruppi = parola.match(/[aeiouàèéìòù]+/g);
      if (gruppi) n += gruppi.length;
    });
    return Math.max(3, n);
  }

  /* distribuisce le righe del testo sul tempo in cui si canta davvero,
     dando a ogni riga una fetta proporzionale alle sue sillabe */
  function allineaRighe(righe, pezzi, durata) {
    var tempi = new Array(righe.length);
    if (!pezzi.length) return stimaTempi(righe, durata);
    var cantabile = pezzi.filter(function (p) { return (p.fine - p.inizio) >= 0.45; });
    if (!cantabile.length) cantabile = pezzi;
    var totale = 0;
    cantabile.forEach(function (p) { totale += (p.fine - p.inizio); });
    var indici = [];
    for (var i = 0; i < righe.length; i++) indici.push(eSezione(righe[i]) ? null : i);
    var cantabili = indici.filter(function (x) { return x !== null; });
    var pesi = cantabili.map(function (riga) { return pesoRiga(righe[riga]); });
    var totalePesi = 0;
    pesi.forEach(function (p) { totalePesi += p; });
    if (!totalePesi) { pesi = cantabili.map(function () { return 1; }); totalePesi = cantabili.length || 1; }
    // 1. assegno ogni riga a un fraseggio, in proporzione alle sillabe
    var perFrase = cantabile.map(function () { return []; });
    var accPeso = 0;
    cantabili.forEach(function (riga, pos) {
      var t = (accPeso / totalePesi) * totale;
      accPeso += pesi[pos];
      var acc = 0, s = 0;
      for (; s < cantabile.length - 1; s++) {
        var durataPezzo = cantabile[s].fine - cantabile[s].inizio;
        if (t <= acc + durataPezzo) break;
        acc += durataPezzo;
      }
      perFrase[s].push({ riga: riga, peso: pesi[pos] });
    });
    // 2. dentro ogni fraseggio le righe si dividono il tempo in proporzione alle sillabe
    perFrase.forEach(function (elenco, s) {
      if (!elenco.length) return;
      var d = cantabile[s].fine - cantabile[s].inizio;
      var somma = 0;
      elenco.forEach(function (e) { somma += e.peso; });
      var prima = 0;
      elenco.forEach(function (e) {
        var dentro = somma > 0 ? (prima / somma) * 0.92 : 0;
        tempi[e.riga] = Math.round((cantabile[s].inizio + d * dentro) * 100) / 100;
        prima += e.peso;
      });
    });
    // due versi non possono entrare quasi insieme: almeno 0,45 secondi l'uno dall'altro
    var ultimo = -99;
    cantabili.forEach(function (riga) {
      if (tempi[riga] < ultimo + 0.45) tempi[riga] = Math.round((ultimo + 0.45) * 100) / 100;
      ultimo = tempi[riga];
    });
    // le targhette [Strofa] prendono il tempo della riga dopo
    for (var j = righe.length - 1; j >= 0; j--) {
      if (tempi[j] !== null && tempi[j] !== undefined) continue;
      var dopo = j + 1;
      while (dopo < righe.length && (tempi[dopo] === null || tempi[dopo] === undefined)) dopo++;
      if (dopo < righe.length) tempi[j] = Math.max(0, Math.round((tempi[dopo] - 0.15) * 100) / 100);
      else if (j > 0 && tempi[j - 1] !== undefined && tempi[j - 1] !== null) tempi[j] = Math.round((tempi[j - 1] + 2) * 100) / 100;
      else tempi[j] = 0;
    }
    for (var z = 1; z < tempi.length; z++) if (tempi[z] < tempi[z - 1]) tempi[z] = tempi[z - 1];
    return tempi;
  }

  /* misura un audio già decodificato: usata sia dal karaoke sia dall'Area autore */
  function analizzaAudio(buf, righe) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return Promise.reject(new Error("Audio non disponibile"));
    var ctx = new Ctx();
    return new Promise(function (ok, ko) {
      ctx.decodeAudioData(buf,
        function (audio) {
          try {
            var pezzi = fraseggiCantati(audio);
            var tempi = allineaRighe(righe, pezzi, audio.duration);
            if (ctx.close) ctx.close();
            ok({ tempi: tempi, pezzi: pezzi, durata: audio.duration });
          } catch (e) {
            if (ctx.close) ctx.close();
            ko(e);
          }
        },
        function (e) {
          if (ctx.close) ctx.close();
          ko(e || new Error("Traccia non decodificabile"));
        });
    });
  }

  function analizzaTraccia(url, righe) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("Traccia non trovata");
      return r.arrayBuffer();
    }).then(function (buf) { return analizzaAudio(buf, righe); });
  }

  window.MFAnalisi = function (url, righe) { return analizzaTraccia(url, righe); };

  /* misura un file scelto dall'utente, prima di caricarlo: serve all'Area autore */
  window.MFAnalisiFile = function (file, righe) {
    if (!file || !file.arrayBuffer) return Promise.reject(new Error("File non leggibile"));
    return file.arrayBuffer().then(function (buf) { return analizzaAudio(buf, righe); });
  };

  function tempiDi(id) {
    var salvati = leggi("mf-tempi-" + id, "");
    if (salvati) {
      try {
        var a = JSON.parse(salvati);
        if (Array.isArray(a) && a.length) return a;
      } catch (e) {}
    }
    return null;
  }

  function durataNota() {
    return isFinite(kar.audio.duration) ? kar.audio.duration : 0;
  }

  function preparaTempi() {
    var durata = durataNota() || 210;
    var b = kar.brano;
    var n = kar.righe.length;
    var tempi = null;

    // 1. i tempi segnati a mano valgono di più di tutto
    var manuali = tempiDi(b.id);
    if (manuali && manuali.length === n) tempi = manuali.slice();

    // 2. i tempi misurati sulla traccia e già salvati
    if (!tempi && Array.isArray(b.tempi) && b.tempi.length === n) tempi = b.tempi.slice();

    // 3. i tempi misurati in questo browser, la volta prima
    if (!tempi) {
      var auto = leggi("mf-auto-" + b.id, "");
      if (auto) {
        try {
          var a = JSON.parse(auto);
          if (Array.isArray(a) && a.length === n) tempi = a;
        } catch (e) {}
      }
    }

    if (tempi) {
      kar.tempi = tempi;
    } else {
      // 4. nessun tempo pronto: parte la stima e intanto misuro la traccia
      kar.tempi = stimaTempi(kar.righe, durata);
      var idBrano = b.id;
      analizzaTraccia(fileAscolto(b), kar.righe).then(function (r) {
        if (!kar.brano || kar.brano.id !== idBrano) return;
        if (!r.tempi || r.tempi.length !== kar.righe.length) return;
        kar.tempi = r.tempi;
        scrivi("mf-auto-" + idBrano, JSON.stringify(r.tempi));
        kar.indice = -1;
        aggiorna();
      }).catch(function () {});
    }

    kar.scartoVal = parseFloat(leggi("mf-scarto-" + b.id, "0")) || 0;
    if (kar.scarto) kar.scarto.textContent = (kar.scartoVal > 0 ? "+" : "") + kar.scartoVal.toFixed(1) + " s";
  }

  function salvaTempi() {
    scrivi("mf-tempi-" + kar.brano.id, JSON.stringify(kar.tempi));
  }

  function indiceA(t) {
    var i = 0;
    for (var k = 0; k < kar.tempi.length; k++) if (t + 0.001 >= kar.tempi[k]) i = k; else break;
    return i;
  }

  function disegna() {
    if (!kar.righe.length) return;
    var i = kar.indice;
    // il nome della sezione (Strofa, Ritornello…) resta in una targhetta in alto
    var sezione = "";
    for (var k = i; k >= 0; k--) {
      if (eSezione(kar.righe[k])) { sezione = kar.righe[k].replace(/[\[\]]/g, ""); break; }
    }
    if (kar.sezione) kar.sezione.textContent = sezione;
    // se la riga corrente è una targhetta, mostro il primo verso che viene dopo
    var corrente = i;
    while (corrente < kar.righe.length && eSezione(kar.righe[corrente])) corrente++;
    if (corrente >= kar.righe.length) corrente = kar.righe.length - 1;
    var prima = corrente - 1;
    while (prima >= 0 && eSezione(kar.righe[prima])) prima--;
    var dopo = corrente + 1;
    while (dopo < kar.righe.length && eSezione(kar.righe[dopo])) dopo++;
    kar.prima.textContent = prima >= 0 ? kar.righe[prima] : "";
    kar.riga.textContent = kar.righe[corrente] || "";
    kar.dopo.textContent = (dopo < kar.righe.length) ? kar.righe[dopo] : "Fine del brano";
    kar.riga.classList.toggle("segnata", kar.inRegia);
    kar.riga.classList.remove("trovata");
  }

  function eSezione(r) {
    return /^\[.+\]$/.test(String(r).trim());
  }

  function aggiorna() {
    var t = kar.audio.currentTime;
    var d = durataNota();
    if (kar.progresso && d) kar.progresso.value = String(Math.round((t / d) * 1000));
    if (kar.tempo) kar.tempo.textContent = secondi(t);
    if (kar.durata) kar.durata.textContent = secondi(d);
    var i = indiceA(t - kar.scartoVal);
    if (i !== kar.indice) {
      kar.indice = i;
      disegna();
    }
  }

  function ciclo() {
    if (kar.finestra.open) {
      aggiorna();
      kar.giro = requestAnimationFrame(ciclo);
    }
  }

  function parti() {
    if (kar.audio.paused) kar.audio.play().catch(function () {}); else kar.audio.pause();
  }

  function aggiornaPulsante() {
    if (!kar.avvia) return;
    kar.avvia.textContent = kar.audio.paused ? "▶" : "❚❚";
    kar.avvia.setAttribute("aria-label", kar.audio.paused ? "Riproduci" : "Pausa");
  }

  function apriKaraoke(id) {
    var b = branoDa(id);
    if (!b) return;
    apriBrano(b);
  }

  /* apre il karaoke su un brano qualsiasi, anche non ancora nel catalogo */
  function apriBrano(b) {
    if (!b || !kar.finestra) return;
    kar.brano = b;
    kar.righe = spezzaTesto(b.testo);
    if (!kar.righe.length) kar.righe = ["Testo non ancora inserito per questo brano."];
    kar.indice = -1;
    kar.inRegia = false;
    kar.regia.hidden = true;
    if (kar.titolo) kar.titolo.textContent = b.titolo;
    if (kar.anno) kar.anno.textContent = b.anno + " · " + b.tipologia;
    kar.audio.src = fileAscolto(b);
    kar.audio.playbackRate = 1;
    kar.audio.preservesPitch = true;
    kar.audio.mozPreservesPitch = true;
    kar.audio.webkitPreservesPitch = true;
    kar.audio.volume = 1;
    if (kar.volume) kar.volume.value = "100";
    if (kar.velocita) kar.velocita.value = "100";
    if (kar.tono) kar.tono.value = "0";
    if (kar.progresso) kar.progresso.value = "0";
    if (typeof kar.finestra.showModal === "function") { if (!kar.finestra.open) kar.finestra.showModal(); }
    else kar.finestra.setAttribute("open", "");
    kar.riga.textContent = "Carico il brano…";
    kar.prima.textContent = "";
    kar.dopo.textContent = "";
    sessioneMedia(kar.audio, b, {
      indietro: function () { branoVicino(-1); },
      avanti: function () { branoVicino(1); }
    });
    kar.audio.load();
    aggiornaPulsante();
    if (kar.giro) cancelAnimationFrame(kar.giro);
    ciclo();
  }

  /* prova dall'Area autore: MP3 locale e tempi appena misurati */
  window.MFKaraokeProva = function (dati) {
    if (!dati || !dati.url) return;
    apriBrano({
      id: ID_PROVA,
      titolo: dati.titolo || "Prova dei tempi",
      anno: dati.anno || new Date().getFullYear(),
      tipologia: "prova, non ancora pubblicato",
      file_mp3: dati.url,
      file_pdf: "",
      testo: dati.testo || "",
      tempi: Array.isArray(dati.tempi) ? dati.tempi : null
    });
    if (Array.isArray(dati.tempi) && dati.tempi.length) kar.tempi = dati.tempi.slice();
  };

  function chiudiKaraoke() {
    if (st.finestra && st.finestra.open) st.finestra.close();
    kar.audio.pause();
    if (kar.giro) cancelAnimationFrame(kar.giro);
    kar.giro = null;
    if (kar.finestra.open) kar.finestra.close();
  }

  function vaiAllaRiga(delta) {
    var i = Math.min(kar.righe.length - 1, Math.max(0, kar.indice + delta));
    kar.audio.currentTime = Math.max(0, kar.tempi[i] + kar.scartoVal);
    kar.indice = i;
    disegna();
  }

  function branoVicino(delta) {
    var lista = catalogo();
    var pos = -1;
    for (var i = 0; i < lista.length; i++) if (lista[i].id === kar.brano.id) pos = i;
    var nuovo = lista[(pos + delta + lista.length) % lista.length];
    if (nuovo) apriKaraoke(nuovo.id);
  }

  function collegaKaraoke() {
    if (!kar.finestra) return;
    var ultimoPassoPos = -1;

    kar.audio.addEventListener("loadedmetadata", function () {
      preparaTempi();
      kar.indice = -1;
      // riprendo dal punto in cui ci si era fermati, se non è quasi all'inizio o alla fine
      if (kar.brano) {
        var punto = posLeggi(kar.brano.id);
        var durata = durataNota();
        if (punto > 5 && (!durata || punto < durata - 8)) {
          try { kar.audio.currentTime = punto; } catch (e) {}
        }
      }
      aggiorna();
      if (kar.durata) kar.durata.textContent = secondi(durataNota());
    });
    kar.audio.addEventListener("play", function () {
      aggiornaPulsante();
      if (kar.brano) ultimoScrivi(kar.brano.id);
    });
    kar.audio.addEventListener("timeupdate", function () {
      if (!kar.brano) return;
      var s = Math.floor(kar.audio.currentTime / 2);
      if (s !== ultimoPassoPos) {
        ultimoPassoPos = s;
        posScrivi(kar.brano.id, kar.audio.currentTime);
      }
      posizioneMedia(kar.audio);
    });
    kar.audio.addEventListener("pause", function () {
      aggiornaPulsante();
      if (kar.brano) posScrivi(kar.brano.id, kar.audio.currentTime);
    });
    kar.audio.addEventListener("ended", function () {
      aggiornaPulsante();
      if (kar.brano) posScrivi(kar.brano.id, 0);
    });

    kar.avvia.addEventListener("click", parti);
    document.getElementById("kar-chiudi").addEventListener("click", chiudiKaraoke);
    document.getElementById("kar-inizio").addEventListener("click", function () {
      kar.audio.currentTime = 0;
      if (kar.brano) posScrivi(kar.brano.id, 0);
      kar.indice = -1;
      aggiorna();
    });
    document.getElementById("kar-indietro").addEventListener("click", function () { vaiAllaRiga(-1); });
    document.getElementById("kar-avanti").addEventListener("click", function () { vaiAllaRiga(1); });
    document.getElementById("kar-precedente-brano").addEventListener("click", function () { branoVicino(-1); });
    document.getElementById("kar-brano-dopo").addEventListener("click", function () { branoVicino(1); });

    kar.progresso.addEventListener("input", function () {
      var d = durataNota();
      if (d) kar.audio.currentTime = (parseInt(kar.progresso.value, 10) / 1000) * d;
    });

    kar.volume.addEventListener("input", function () {
      kar.audio.volume = Math.max(0, Math.min(1, parseInt(kar.volume.value, 10) / 100));
    });

    kar.velocita.addEventListener("input", function () {
      var v = parseInt(kar.velocita.value, 10) / 100;
      kar.audio.playbackRate = v;
      document.getElementById("kar-velocita-num").textContent = Math.round(v * 100) + "%";
    });

    kar.tono.addEventListener("input", function () {
      var semitoni = parseInt(kar.tono.value, 10);
      var velocita = parseInt(kar.velocita.value, 10) / 100;
      var fattore = Math.pow(2, semitoni / 12);
      // con tono diverso da 0 il browser cambia altezza e velocità insieme, come un nastro
      var cambiaAltezza = semitoni !== 0;
      kar.audio.preservesPitch = !cambiaAltezza;
      kar.audio.mozPreservesPitch = !cambiaAltezza;
      kar.audio.webkitPreservesPitch = !cambiaAltezza;
      kar.audio.playbackRate = Math.max(0.25, Math.min(4, velocita * fattore));
      document.getElementById("kar-tono-num").textContent = (semitoni > 0 ? "+" : "") + semitoni;
    });

    function cambiaScarto(delta) {
      kar.scartoVal = Math.round((kar.scartoVal + delta) * 10) / 10;
      scrivi("mf-scarto-" + kar.brano.id, String(kar.scartoVal));
      kar.scarto.textContent = (kar.scartoVal > 0 ? "+" : "") + kar.scartoVal.toFixed(1) + " s";
    }
    document.getElementById("kar-scarto-meno").addEventListener("click", function () { cambiaScarto(-0.2); });
    document.getElementById("kar-scarto-piu").addEventListener("click", function () { cambiaScarto(0.2); });

    document.getElementById("kar-testo-piu").addEventListener("click", function () {
      var p = kar.riga.style.fontSize ? parseFloat(kar.riga.style.fontSize) : 0;
      var nuovo = p ? Math.min(4.6, p * 1.12) : parseFloat(getComputedStyle(kar.riga).fontSize) * 1.12;
      kar.riga.style.fontSize = nuovo + "px";
    });
    document.getElementById("kar-testo-meno").addEventListener("click", function () {
      var p = kar.riga.style.fontSize ? parseFloat(kar.riga.style.fontSize) : 0;
      var nuovo = p ? Math.max(18, p / 1.12) : parseFloat(getComputedStyle(kar.riga).fontSize) / 1.12;
      kar.riga.style.fontSize = nuovo + "px";
    });

    document.getElementById("kar-schermo").addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (kar.finestra.requestFullscreen) kar.finestra.requestFullscreen();
    });

    // Regia dei tempi: si segna l'inizio di ogni riga
    document.getElementById("kar-regia-apri").addEventListener("click", function () {
      kar.inRegia = !kar.inRegia;
      kar.regia.hidden = !kar.inRegia;
      this.setAttribute("aria-pressed", kar.inRegia ? "true" : "false");
      disegna();
    });
    document.getElementById("kar-segna").addEventListener("click", function () {
      kar.tempi[kar.indice] = Math.round((kar.audio.currentTime - kar.scartoVal) * 100) / 100;
      salvaTempi();
      document.getElementById("kar-regia-stato").textContent =
        "Riga " + (kar.indice + 1) + " segnata a " + secondi(kar.tempi[kar.indice]) + ". Vai alla riga dopo.";
      vaiAllaRiga(1);
    });
    document.getElementById("kar-annulla-tempo").addEventListener("click", function () {
      kar.tempi = stimaTempi(kar.righe, durataNota() || 210);
      try { localStorage.removeItem("mf-tempi-" + kar.brano.id); } catch (e) {}
      document.getElementById("kar-regia-stato").textContent = "Tempi riportati alla stima automatica.";
      kar.indice = -1; aggiorna();
    });
    var btnExport = document.getElementById("kar-export-tempi");
    if (btnExport) btnExport.addEventListener("click", function () {
      if (!kar.brano) return;
      var dati = { id: kar.brano.id, titolo: kar.brano.titolo, tempi: kar.tempi };
      var blob = new Blob([JSON.stringify(dati, null, 2) + "\n"], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = kar.brano.id + "_tempi.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      document.getElementById("kar-regia-stato").textContent = "Tempi esportati in " + a.download + ".";
    });
    var btnSalva = document.getElementById("kar-salva-catalogo");
    if (btnSalva) btnSalva.addEventListener("click", async function () {
      if (!kar.brano) return;
      var stato = document.getElementById("kar-regia-stato");
      if (!window.MFSalvaTempi) { stato.textContent = "Salvataggio non disponibile in questa pagina."; return; }
      stato.textContent = "Salvo i tempi nel catalogo…";
      try {
        await window.MFSalvaTempi(kar.brano.id, kar.tempi);
        stato.textContent = "Tempi salvati in catalogo.json. Tra 30–60 secondi valgono per tutti.";
      } catch (err) {
        stato.textContent = "Errore: " + err.message;
      }
    });

    // "Da questa riga": fa ripartire l'audio dal verso in mostra
    var btnDaRiga = document.getElementById("kar-da-riga");
    if (btnDaRiga) btnDaRiga.addEventListener("click", function () {
      if (!kar.brano || !kar.tempi.length) return;
      var i = Math.max(0, kar.indice);
      kar.audio.currentTime = Math.max(0, (kar.tempi[i] || 0) + kar.scartoVal);
      kar.audio.play().catch(function () {});
    });

    // import dei tempi nella Regia: JSON esportato dalla Regia oppure file LRC
    var btnImportaTempi = document.getElementById("kar-importa-tempi");
    var fileTempi = document.getElementById("kar-file-tempi");
    function statoRegia(msg) {
      var s = document.getElementById("kar-regia-stato");
      if (s) s.textContent = msg;
    }
    function normalizzaRiga(s) {
      return String(s || "").toLowerCase()
        .replace(/[àáâä]/g, "a").replace(/[èéêë]/g, "e").replace(/[ìíîï]/g, "i")
        .replace(/[òóôö]/g, "o").replace(/[ùúûü]/g, "u")
        .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    }
    function tempiDaTesto(testo, righe) {
      var voci = [];
      String(testo).split(/\r?\n/).forEach(function (r) {
        var t = r.trim();
        if (!t || /^\[(ti|ar|al|by|re|length|ve|offset|la|au):/i.test(t)) return;
        var re = /\[(\d{1,2}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g, m, tempiRiga = [], fine = 0;
        while ((m = re.exec(r))) {
          tempiRiga.push(parseInt(m[1], 10) * 60 + parseFloat(m[2].replace(",", ".")));
          fine = re.lastIndex;
        }
        if (!tempiRiga.length) return;
        var testoRiga = r.slice(fine).trim();
        tempiRiga.forEach(function (x) { voci.push({ t: x, testo: testoRiga }); });
      });
      if (!voci.length) return null;
      var tempi = new Array(righe.length).fill(null);
      var usati = [], da = 0;
      var lrcBasso = voci.map(function (v) { return normalizzaRiga(v.testo); });
      for (var i = 0; i < righe.length; i++) {
        if (eSezione(righe[i])) continue;
        var nr = normalizzaRiga(righe[i]), trovato = -1;
        for (var k = da; k < voci.length; k++) {
          if (usati.indexOf(k) !== -1) continue;
          var lr = lrcBasso[k];
          if (lr && (lr === nr || lr.indexOf(nr) !== -1 || nr.indexOf(lr) !== -1)) { trovato = k; break; }
        }
        if (trovato === -1) {
          for (var k2 = da; k2 < voci.length; k2++) if (usati.indexOf(k2) === -1) { trovato = k2; break; }
        }
        if (trovato === -1) return null;
        usati.push(trovato);
        da = trovato + 1;
        tempi[i] = Math.round(voci[trovato].t * 100) / 100;
      }
      for (var j = righe.length - 1; j >= 0; j--) {
        if (tempi[j] !== null) continue;
        var dopo = j + 1;
        while (dopo < righe.length && tempi[dopo] === null) dopo++;
        if (dopo < righe.length) tempi[j] = Math.max(0, Math.round((tempi[dopo] - 0.15) * 100) / 100);
        else if (j > 0 && tempi[j - 1] !== null) tempi[j] = Math.round((tempi[j - 1] + 2) * 100) / 100;
        else tempi[j] = 0;
      }
      for (var z = 1; z < tempi.length; z++) if (tempi[z] < tempi[z - 1]) tempi[z] = tempi[z - 1];
      return tempi;
    }
    if (btnImportaTempi && fileTempi) {
      btnImportaTempi.addEventListener("click", function () { fileTempi.click(); });
      fileTempi.addEventListener("change", function () {
        var f = fileTempi.files && fileTempi.files[0];
        if (!f || !kar.brano) return;
        var lettore = new FileReader();
        lettore.onload = function () {
          var testo = String(lettore.result || "");
          var nuovi = null;
          try {
            var d = JSON.parse(testo);
            if (d && Array.isArray(d.tempi)) nuovi = d.tempi.map(function (x) { return typeof x === "number" ? x : parseFloat(x); });
          } catch (e) { nuovi = null; }
          if (!nuovi) nuovi = tempiDaTesto(testo, kar.righe);
          if (nuovi && nuovi.length === kar.righe.length && nuovi.every(function (x) { return isFinite(x) && x >= 0; })) {
            kar.tempi = nuovi;
            salvaTempi();
            kar.indice = -1;
            aggiorna();
            statoRegia("Tempi importati: " + nuovi.length + " righe. Restano su questo dispositivo finché non premi «Salva nel catalogo».");
          } else {
            statoRegia("File non valido: servono " + kar.righe.length + " tempi (JSON esportato dalla Regia o LRC con le stesse righe).");
          }
          fileTempi.value = "";
        };
        lettore.readAsText(f);
      });
    }

    kar.finestra.addEventListener("close", function () {
      if (kar.brano) posScrivi(kar.brano.id, kar.audio.currentTime);
      kar.audio.pause();
      if (kar.giro) cancelAnimationFrame(kar.giro);
      kar.giro = null;
    });

    // solo testo: entra e esce
    var apriTesto = document.getElementById("kar-solo-testo");
    if (apriTesto) apriTesto.addEventListener("click", apriSoloTesto);
    if (st.esci) st.esci.addEventListener("click", chiudiSoloTesto);
    if (st.finestra) {
      st.finestra.addEventListener("close", function () { stFerma(); });
      // Esc chiude solo il solo testo e lascia aperto il karaoke
      st.finestra.addEventListener("cancel", function (ev) { ev.preventDefault(); chiudiSoloTesto(); });
    }

    // ricerca dentro il testo: salta alla riga che contiene la parola
    var cerca = document.getElementById("kar-cerca");
    var cercaBtn = document.getElementById("kar-cerca-vai");
    var cercaStato = document.getElementById("kar-cerca-stato");
    function righeCheTrovano(q) {
      var trov = [];
      var basso = String(q || "").toLowerCase();
      if (!basso) return trov;
      for (var i = 0; i < kar.righe.length; i++) {
        if (eSezione(kar.righe[i])) continue;
        if (kar.righe[i].toLowerCase().indexOf(basso) !== -1) trov.push(i);
      }
      return trov;
    }
    function cercaAvanti() {
      if (!cerca || !cercaStato) return;
      var q = cerca.value.trim();
      if (!q) { cercaStato.textContent = ""; kar.riga.classList.remove("trovata"); return; }
      var trov = righeCheTrovano(q);
      if (!trov.length) {
        cercaStato.textContent = "Nessuna riga contiene «" + q + "».";
        kar.riga.classList.remove("trovata");
        return;
      }
      var scelta = trov[0];
      for (var k = 0; k < trov.length; k++) {
        if (trov[k] > kar.indice) { scelta = trov[k]; break; }
      }
      kar.audio.currentTime = Math.max(0, (kar.tempi[scelta] || 0) + kar.scartoVal);
      kar.indice = scelta;
      disegna();
      kar.riga.classList.add("trovata");
      cercaStato.textContent = "Riga " + (scelta + 1) + " · " + trov.length + (trov.length === 1 ? " risultato" : " risultati");
    }
    if (cerca) {
      cerca.addEventListener("input", function () {
        var q = cerca.value.trim();
        if (!cercaStato) return;
        if (!q) { cercaStato.textContent = ""; return; }
        var n = righeCheTrovano(q).length;
        cercaStato.textContent = n ? n + (n === 1 ? " riga trovata: premi Invio" : " righe trovate: premi Invio") : "nessuna riga trovata";
      });
      cerca.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); cercaAvanti(); }
      });
    }
    if (cercaBtn) cercaBtn.addEventListener("click", cercaAvanti);

    // scorciatoie da tastiera
    document.addEventListener("keydown", function (ev) {
      if (st.finestra && st.finestra.open) {
        // nella modalità solo testo resta solo la barra spaziatrice;
        // Esc passa al browser, che chiude il solo testo e non il karaoke
        if (ev.key === " ") { ev.preventDefault(); parti(); }
        return;
      }
      if (!kar.finestra.open) return;
      var t = ev.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      if (ev.key === " ") { ev.preventDefault(); parti(); }
      else if (ev.key === "ArrowRight") { ev.preventDefault(); vaiAllaRiga(1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); vaiAllaRiga(-1); }
      else if (ev.key === "Escape") { chiudiKaraoke(); }
    });
  }

  /* ===================================================================
     2b. Modalità solo testo: il testo scorre a tutto schermo
     =================================================================== */
  var st = {
    finestra: document.getElementById("solo-testo"),
    righeEl: document.getElementById("st-righe"),
    esci: document.getElementById("st-esci"),
    t: 0,
    ultimo: 0,
    y: 0,
    giro: null
  };

  function stDisegna() {
    if (!st.righeEl) return;
    st.righeEl.textContent = "";
    kar.righe.forEach(function (testo, i) {
      var p = document.createElement("p");
      if (eSezione(testo)) {
        p.className = "sezione";
        p.textContent = testo.replace(/[\[\]]/g, "");
      } else {
        p.textContent = testo;
      }
      p.setAttribute("data-riga", String(i));
      st.righeEl.appendChild(p);
    });
  }

  function stScorri() {
    if (!st.righeEl) return;
    var corrente = indiceA(st.t - kar.scartoVal);
    while (corrente < kar.righe.length && eSezione(kar.righe[corrente])) corrente++;
    if (corrente >= kar.righe.length) corrente = kar.righe.length - 1;
    var nodo = st.righeEl.querySelector('[data-riga="' + corrente + '"]');
    var accesi = st.righeEl.querySelectorAll(".ora");
    for (var a = 0; a < accesi.length; a++) accesi[a].classList.remove("ora");
    if (nodo) nodo.classList.add("ora");
    // la sezione in corso resta accesa in oro
    for (var k = corrente; k >= 0; k--) {
      if (eSezione(kar.righe[k])) {
        var s = st.righeEl.querySelector('[data-riga="' + k + '"]');
        if (s) s.classList.add("ora");
        break;
      }
    }
    if (!nodo) return;
    var H = st.finestra.clientHeight || window.innerHeight;
    var meta = H / 2;
    var target = meta - (nodo.offsetTop + nodo.offsetHeight / 2);
    st.y += (target - st.y) * 0.16;
    if (Math.abs(target - st.y) < 0.4) st.y = target;
    st.righeEl.style.transform = "translate3d(0," + st.y.toFixed(2) + "px,0)";
  }

  function stPasso() {
    if (!st.finestra || !st.finestra.open) { stFerma(); return; }
    var ora = performance.now();
    var dt = st.ultimo ? Math.min(0.25, (ora - st.ultimo) / 1000) : 0;
    st.ultimo = ora;
    if (kar.audio && !kar.audio.paused) {
      st.t = kar.audio.currentTime; // segue la musica
    } else {
      st.t += dt; // senza musica il testo scorre lo stesso, allo stesso ritmo
      var fine = durataNota();
      if (fine && st.t > fine) st.t = fine;
    }
    stScorri();
  }

  function stFerma() {
    if (st.giro) clearInterval(st.giro);
    st.giro = null;
    st.ultimo = 0;
  }

  function apriSoloTesto() {
    if (!st.finestra || !kar.brano) return;
    stDisegna();
    // se i tempi non ci sono ancora, uso la stima: il testo scorre lo stesso
    if (!kar.tempi || !kar.tempi.length || kar.tempi.length !== kar.righe.length) {
      kar.tempi = stimaTempi(kar.righe, durataNota() || 210);
    }
    st.t = kar.audio.currentTime || 0;
    st.y = 0;
    st.ultimo = 0;
    if (st.righeEl) st.righeEl.style.transform = "translate3d(0,0,0)";
    if (typeof st.finestra.showModal === "function") { if (!st.finestra.open) st.finestra.showModal(); }
    else st.finestra.setAttribute("open", "");
    document.body.style.overflow = "hidden";
    stScorri();
    stFerma();
    st.giro = setInterval(stPasso, 33);
  }

  function chiudiSoloTesto() {
    stFerma();
    // se il brano era fermo, la lettura riporta il karaoke dove siamo arrivati
    if (kar.audio && kar.audio.paused && isFinite(st.t)) {
      var d = durataNota();
      kar.audio.currentTime = Math.max(0, d ? Math.min(d, st.t) : st.t);
    }
    document.body.style.overflow = "";
    if (st.finestra && st.finestra.open) st.finestra.close();
  }

  /* ===================================================================
     3. Jukebox
     =================================================================== */
  var jb = {
    finestra: document.getElementById("jukebox"),
    audio: document.getElementById("jb-audio"),
    griglia: document.getElementById("jb-griglia"),
    coda: document.getElementById("jb-coda"),
    codaVuota: document.getElementById("jb-coda-vuota"),
    titolo: document.getElementById("jb-titolo"),
    stato: document.getElementById("jb-stato"),
    disco: document.getElementById("jb-disco"),
    gettoni: document.getElementById("jb-gettoni"),
    storico: document.getElementById("jb-storico"),
    codaBrani: [],
    attuale: null,
    gettoniVal: 3,
    giocando: false
  };

  function codice(i) {
    var lettere = "ABCD";
    var lettera = lettere[Math.floor(i / 8) % lettere.length];
    return lettera + ((i % 8) + 1);
  }

  function disegnaGriglia() {
    if (!jb.griglia) return;
    jb.griglia.textContent = "";
    catalogo().forEach(function (b, i) {
      var tasto = document.createElement("button");
      tasto.type = "button";
      tasto.className = "jb-tasto";
      tasto.setAttribute("data-id", b.id);
      if (jb.codaBrani.indexOf(b.id) !== -1) tasto.classList.add("in-coda");
      var cod = document.createElement("span");
      cod.className = "codice";
      cod.textContent = codice(i) + " · " + b.anno;
      var nome = document.createElement("span");
      nome.className = "nome";
      nome.textContent = b.titolo;
      var cuore = document.createElement("span");
      cuore.className = "cuore-jb";
      cuore.setAttribute("data-contatore", b.id + "__like");
      cuore.textContent = "♥ —";
      tasto.appendChild(cod);
      tasto.appendChild(nome);
      tasto.appendChild(cuore);
      tasto.addEventListener("click", function () { inCoda(b.id); });
      jb.griglia.appendChild(tasto);
    });
    aggiornaDaMemoria();
    caricaContatori();
  }

  function disegnaCoda() {
    if (!jb.coda) return;
    jb.coda.textContent = "";
    jb.codaVuota.hidden = jb.codaBrani.length !== 0;
    jb.codaBrani.forEach(function (id, i) {
      var b = branoDa(id);
      if (!b) return;
      var li = document.createElement("li");
      var pos = document.createElement("span");
      pos.className = "pos";
      pos.textContent = String(i + 1).padStart(2, "0");
      var nome = document.createElement("span");
      nome.textContent = b.titolo;
      var via = document.createElement("button");
      via.type = "button";
      via.className = "via";
      via.setAttribute("aria-label", "Togli " + b.titolo + " dalla coda");
      via.textContent = "×";
      via.addEventListener("click", function () {
        jb.codaBrani.splice(i, 1);
        disegnaCoda();
        disegnaGriglia();
      });
      li.appendChild(pos); li.appendChild(nome); li.appendChild(via);
      jb.coda.appendChild(li);
    });
    var tasti = jb.griglia ? jb.griglia.querySelectorAll(".jb-tasto") : [];
    for (var k = 0; k < tasti.length; k++) {
      tasti[k].classList.toggle("in-coda", jb.codaBrani.indexOf(tasti[k].getAttribute("data-id")) !== -1);
    }
    salvaCodaJb();
  }

  function salvaCodaJb() {
    scrivi("mf-jukebox-coda", JSON.stringify(jb.codaBrani));
  }

  function caricaCodaJb() {
    var salvata = leggi("mf-jukebox-coda", "");
    if (salvata) {
      try {
        var a = JSON.parse(salvata);
        if (Array.isArray(a)) {
          jb.codaBrani = a.filter(function (id, i) { return i < 8 && a.indexOf(id) === i && !!branoDa(id); });
        }
      } catch (e) {}
    }
    if (jb.codaBrani.length && jb.stato) {
      jb.stato.textContent = "coda ripristinata: " + jb.codaBrani.length + (jb.codaBrani.length === 1 ? " disco" : " dischi");
    }
    disegnaCoda();
  }

  function mostraGettoni() {
    if (!jb.gettoni) return;
    jb.gettoni.textContent = jb.gettoniVal === 1 ? "1 gettone" : jb.gettoniVal + " gettoni";
  }

  function aggiungiGettoni(n) {
    jb.gettoniVal = Math.min(99, jb.gettoniVal + n);
    mostraGettoni();
  }

  function inCoda(id) {
    if (jb.codaBrani.indexOf(id) !== -1) {
      jb.stato.textContent = "già in coda";
      return;
    }
    if (jb.codaBrani.length >= 8) {
      jb.stato.textContent = "coda piena (8)";
      return;
    }
    jb.codaBrani.push(id);
    disegnaCoda();
    disegnaGriglia();
    if (!jb.giocando) suonaProssimo();
  }

  function suonaProssimo() {
    if (!jb.codaBrani.length) {
      jb.giocando = false;
      jb.attuale = null;
      jb.titolo.textContent = "Nessun disco scelto";
      jb.stato.textContent = "scegli un tasto da A1 in poi";
      jb.disco.classList.remove("gira");
      return;
    }
    if (jb.gettoniVal <= 0) {
      jb.giocando = false;
      jb.stato.textContent = "gettoni finiti: premi «Inserisci gettone»";
      jb.disco.classList.remove("gira");
      return;
    }
    jb.gettoniVal -= 1;
    mostraGettoni();
    var id = jb.codaBrani.shift();
    var b = branoDa(id);
    if (!b) return suonaProssimo();
    jb.attuale = b;
    jb.giocando = true;
    jb.titolo.textContent = b.titolo;
    jb.stato.textContent = "in riproduzione · " + b.tipologia;
    jb.audio.src = fileAscolto(b);
    sessioneMedia(jb.audio, b, { avanti: function () { if (jb.attuale) registraStorico(jb.attuale); suonaProssimo(); } });
    jb.audio.volume = (parseInt(document.getElementById("jb-volume").value, 10) || 80) / 100;
    jb.audio.play().catch(function () {
      jb.stato.textContent = "premi di nuovo per partire";
    });
    disegnaCoda();
    disegnaGriglia();
  }

  function registraStorico(b) {
    if (!jb.storico) return;
    var li = document.createElement("li");
    var nome = document.createElement("span");
    nome.textContent = b.titolo;
    var ora = document.createElement("span");
    ora.textContent = new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    li.appendChild(nome); li.appendChild(ora);
    jb.storico.insertBefore(li, jb.storico.firstChild);
    while (jb.storico.children.length > 6) jb.storico.removeChild(jb.storico.lastChild);
  }

  function apriJukebox() {
    if (!jb.finestra) return;
    disegnaGriglia();
    disegnaCoda();
    mostraGettoni();
    if (typeof jb.finestra.showModal === "function") { if (!jb.finestra.open) jb.finestra.showModal(); }
    else jb.finestra.setAttribute("open", "");
  }

  function collegaJukebox() {
    if (!jb.finestra) return;

    jb.audio.addEventListener("play", function () {
      jb.disco.classList.add("gira");
      document.getElementById("jb-avvia").textContent = "❚❚ Pausa";
      if (jb.attuale) ultimoScrivi(jb.attuale.id);
    });
    jb.audio.addEventListener("timeupdate", function () { posizioneMedia(jb.audio); });
    jb.audio.addEventListener("pause", function () {
      jb.disco.classList.remove("gira");
      document.getElementById("jb-avvia").textContent = "▶ Riproduci";
    });
    jb.audio.addEventListener("ended", function () {
      if (jb.attuale) registraStorico(jb.attuale);
      suonaProssimo();
    });
    jb.audio.addEventListener("error", function () {
      jb.stato.textContent = "disco non leggibile, passo al prossimo";
      setTimeout(suonaProssimo, 1200);
    });

    document.getElementById("jb-chiudi").addEventListener("click", function () {
      jb.audio.pause();
      jb.finestra.close();
    });
    document.getElementById("jb-avvia").addEventListener("click", function () {
      if (!jb.attuale) { suonaProssimo(); return; }
      if (jb.audio.paused) jb.audio.play().catch(function () {}); else jb.audio.pause();
    });
    document.getElementById("jb-dopo").addEventListener("click", function () {
      if (jb.attuale) registraStorico(jb.attuale);
      suonaProssimo();
    });
    document.getElementById("jb-pulisci").addEventListener("click", function () {
      jb.codaBrani = [];
      disegnaCoda();
      disegnaGriglia();
      jb.stato.textContent = "coda svuotata";
    });
    document.getElementById("jb-sorpresa").addEventListener("click", function () {
      var lista = catalogo().filter(function (b) { return jb.codaBrani.indexOf(b.id) === -1; });
      if (!lista.length) return;
      var scelto = lista[Math.floor(Math.random() * lista.length)];
      inCoda(scelto.id);
      jb.stato.textContent = "sorpresa: " + scelto.titolo;
    });
    document.getElementById("jb-gettone").addEventListener("click", function () {
      aggiungiGettoni(3);
      jb.stato.textContent = "3 gettoni in più, offerti dalla casa";
      if (!jb.giocando && jb.codaBrani.length) setTimeout(suonaProssimo, 400);
    });
    document.getElementById("jb-volume").addEventListener("input", function () {
      jb.audio.volume = Math.max(0, Math.min(1, parseInt(this.value, 10) / 100));
    });
    jb.finestra.addEventListener("close", function () {
      jb.audio.pause();
      jb.disco.classList.remove("gira");
    });
  }

  /* ===================================================================
     3b. Controllo sincrono dei tempi
     =================================================================== */
  /* sillabe approssimate e durata stimata di una riga cantata (circa 0,3 s per sillaba) */
  function sillabeRiga(r) {
    var t = String(r || "").toLowerCase().replace(/[^a-zàèéìòù\s']/g, " ");
    var n = 0;
    t.split(/\s+/).forEach(function (w) { var m = w.match(/[aeiouàèéìòù]+/g); if (m) n += m.length; });
    return Math.max(3, n);
  }
  function durataRiga(r) { return Math.min(8, Math.max(1.5, 0.3 * sillabeRiga(r))); }

  function tempiEffettivi(b) {
    var righe = spezzaTesto(b.testo);
    var manuali = tempiDi(b.id);
    if (manuali && manuali.length === righe.length) return manuali;
    if (Array.isArray(b.tempi) && b.tempi.length === righe.length) return b.tempi.slice();
    return null;
  }

  function analizzaTempi(b) {
    var righe = spezzaTesto(b.testo);
    var t = tempiEffettivi(b);
    var problemi = [];
    if (!t) return { righe: righe, tempi: null, problemi: [{ tipo: "nessun-tempo", testo: "Nessun tempo salvato: il karaoke lo misura al primo ascolto." }] };
    for (var i = 1; i < t.length; i++) {
      if (t[i] < t[i - 1]) {
        problemi.push({ tipo: "ordine", riga: i, testo: righe[i] || "", quando: t[i] });
      }
    }
    var prevSung = -1;
    for (var k = 0; k < t.length; k++) {
      if (eSezione(righe[k])) continue;
      if (prevSung >= 0) {
        // la pausa si misura dalla fine stimata della riga cantata prima
        var finePrima = t[prevSung] + durataRiga(righe[prevSung]);
        if (t[k] - finePrima > 6) {
          problemi.push({ tipo: "ritardo", riga: k, testo: righe[k] || "", quando: t[k], gap: t[k] - finePrima });
        }
      }
      prevSung = k;
    }
    return { righe: righe, tempi: t, problemi: problemi };
  }
  /* usata dal controllo del catalogo nell'Area autore */
  window.MFControllaTempi = analizzaTempi;

  function apriControllo() {
    var finestra = document.getElementById("controllo");
    var corpo = document.getElementById("controllo-corpo");
    if (!finestra || !corpo) return;
    corpo.textContent = "";
    var totale = 0;
    catalogo().forEach(function (b) {
      var r = analizzaTempi(b);
      if (!r.problemi.length) return;
      totale += r.problemi.length;
      var blocco = document.createElement("div");
      blocco.className = "controllo-brano";
      var h = document.createElement("p");
      h.className = "controllo-titolo";
      var forte = document.createElement("b");
      forte.textContent = b.titolo;
      h.appendChild(forte);
      h.appendChild(document.createTextNode(" · " + r.problemi.length + " segnalazioni"));
      blocco.appendChild(h);
      var ul = document.createElement("ul");
      ul.className = "controllo-lista";
      r.problemi.forEach(function (pr) {
        var li = document.createElement("li");
        if (pr.tipo === "ritardo") li.textContent = "Riga " + (pr.riga + 1) + " in ritardo di " + pr.gap.toFixed(1) + " s: " + pr.testo.slice(0, 60) + (pr.testo.length > 60 ? "…" : "");
        else if (pr.tipo === "ordine") li.textContent = "Riga " + (pr.riga + 1) + " fuori ordine: " + pr.testo.slice(0, 60);
        else li.textContent = pr.testo;
        ul.appendChild(li);
      });
      blocco.appendChild(ul);
      var apri = document.createElement("button");
      apri.type = "button";
      apri.className = "bottone chiaro minuto";
      apri.textContent = "Apri il karaoke";
      apri.addEventListener("click", function () { if (finestra.open) finestra.close(); apriKaraoke(b.id); });
      blocco.appendChild(apri);
      corpo.appendChild(blocco);
    });
    if (!totale) {
      var ok = document.createElement("p");
      ok.textContent = "Tutto a posto: nessuna riga in ritardo oltre 6 secondi di pausa e nessuna riga fuori ordine.";
      corpo.appendChild(ok);
    }
    if (typeof finestra.showModal === "function") { if (!finestra.open) finestra.showModal(); }
    else finestra.setAttribute("open", "");
  }

  /* ===================================================================
     3c. Ascolta e segui: testo intero con la riga accesa
     =================================================================== */
  var sg = {
    finestra: document.getElementById("segui-testo"),
    audio: document.getElementById("segui-audio"),
    righeEl: document.getElementById("segui-righe"),
    titolo: document.getElementById("segui-titolo"),
    brano: null,
    righe: [],
    tempi: [],
    giro: null,
    indice: -1,
    ultimoPasso: -1
  };

  function seguiDisegna() {
    if (!sg.righeEl) return;
    sg.righeEl.textContent = "";
    sg.righe.forEach(function (testo, i) {
      var p = document.createElement("p");
      if (eSezione(testo)) { p.className = "sezione"; p.textContent = testo.replace(/[\[\]]/g, ""); }
      else p.textContent = testo;
      p.setAttribute("data-riga", String(i));
      sg.righeEl.appendChild(p);
    });
  }
  function seguiAggiorna() {
    if (!sg.audio || !sg.righeEl) return;
    var tempi = sg.tempi;
    if (!tempi || !tempi.length) return;
    var t = sg.audio.currentTime;
    var i = 0;
    for (var k = 0; k < tempi.length; k++) if (t + 0.001 >= tempi[k]) i = k; else break;
    var corrente = i;
    while (corrente < sg.righe.length && eSezione(sg.righe[corrente])) corrente++;
    if (corrente >= sg.righe.length) corrente = sg.righe.length - 1;
    if (corrente !== sg.indice) {
      sg.indice = corrente;
      var accesi = sg.righeEl.querySelectorAll(".ora");
      for (var a = 0; a < accesi.length; a++) accesi[a].classList.remove("ora");
      var nodo = sg.righeEl.querySelector('[data-riga="' + corrente + '"]');
      if (nodo) { nodo.classList.add("ora"); nodo.scrollIntoView({ block: "center", behavior: "smooth" }); }
    }
  }
  function seguiCiclo() {
    if (!sg.finestra || !sg.finestra.open) { seguiFerma(); return; }
    seguiAggiorna();
    sg.giro = requestAnimationFrame(seguiCiclo);
  }
  function seguiFerma() { if (sg.giro) cancelAnimationFrame(sg.giro); sg.giro = null; }
  function apriSegui(id) {
    var b = branoDa(id);
    if (!b || !sg.finestra) return;
    sg.brano = b;
    sg.righe = spezzaTesto(b.testo);
    if (!sg.righe.length) sg.righe = ["Testo non ancora inserito per questo brano."];
    sg.tempi = tempiEffettivi(b) || stimaTempi(sg.righe, 210);
    sg.indice = -1;
    sg.titolo.textContent = "Ascolta e segui · " + b.titolo;
    seguiDisegna();
    sg.audio.src = fileAscolto(b);
    sessioneMedia(sg.audio, b);
    sg.audio.play().catch(function () {});
    if (typeof sg.finestra.showModal === "function") { if (!sg.finestra.open) sg.finestra.showModal(); }
    else sg.finestra.setAttribute("open", "");
    seguiFerma();
    seguiCiclo();
  }
  function collegaSegui() {
    if (!sg.finestra) return;
    var chiudi = document.getElementById("segui-chiudi");
    if (chiudi) chiudi.addEventListener("click", function () { sg.audio.pause(); sg.finestra.close(); });
    sg.finestra.addEventListener("close", function () { sg.audio.pause(); seguiFerma(); });
    sg.audio.addEventListener("loadedmetadata", function () {
      if (sg.brano && !tempiEffettivi(sg.brano)) sg.tempi = stimaTempi(sg.righe, sg.audio.duration || 210);
      // riprendo dal punto in cui ci si era fermati
      if (sg.brano) {
        var punto = posLeggi(sg.brano.id);
        var durata = sg.audio.duration;
        if (punto > 5 && (!isFinite(durata) || punto < durata - 8)) {
          try { sg.audio.currentTime = punto; } catch (e) {}
        }
      }
    });
    sg.audio.addEventListener("play", function () { if (sg.brano) ultimoScrivi(sg.brano.id); });
    sg.audio.addEventListener("timeupdate", function () {
      if (!sg.brano) return;
      var s = Math.floor(sg.audio.currentTime / 2);
      if (s !== sg.ultimoPasso) { sg.ultimoPasso = s; posScrivi(sg.brano.id, sg.audio.currentTime); }
      posizioneMedia(sg.audio);
    });
    sg.audio.addEventListener("pause", function () {
      if (sg.brano && !sg.audio.ended) posScrivi(sg.brano.id, sg.audio.currentTime);
    });
    sg.audio.addEventListener("ended", function () { if (sg.brano) posScrivi(sg.brano.id, 0); });
  }

  function condividi(id) {
    var b = branoDa(id);
    if (!b) return;
    var url = location.origin + location.pathname + "?brano=" + encodeURIComponent(b.id);
    if (navigator.share) {
      navigator.share({ title: b.titolo + " · Musica Free", text: "Ascolta " + b.titolo + " di Danilo D'Auria", url: url }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { alert("Link copiato: " + url); }).catch(function () { prompt("Copia il link:", url); });
    } else {
      prompt("Copia il link:", url);
    }
  }

  /* ===================================================================
     3d. Testo pulito: copia negli appunti e stampa
     =================================================================== */
  function testoConCrediti(b) {
    return b.titolo + " — Danilo D'Auria\n\n" + (b.testo || "") +
      "\n\nTesti originali di Danilo D'Auria · CC BY-NC-ND 4.0\n" +
      "Musica e arrangiamento: Suno AI (piano gratuito, uso non commerciale)\n" +
      "https://danilodauria.github.io/musica-free/?brano=" + encodeURIComponent(b.id);
  }

  function copiaTesto(btn) {
    var b = branoDa(btn.getAttribute("data-id"));
    if (!b) return;
    var testo = testoConCrediti(b);
    var fatto = function () {
      btn.textContent = "Copiato ✓";
      setTimeout(function () { btn.textContent = "Copia il testo"; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(testo).then(fatto).catch(function () { prompt("Copia il testo:", testo); });
    } else {
      prompt("Copia il testo:", testo);
    }
  }

  function stampaTesto(id) {
    var b = branoDa(id);
    if (!b) return;
    var w = window.open("", "_blank");
    if (!w) { alert("Il browser ha bloccato la finestra di stampa: consentila e riprova."); return; }
    var esc = function (s) {
      return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    };
    w.document.open();
    w.document.write(
      "<!doctype html><html lang=\"it\"><meta charset=\"utf-8\"><title>" + esc(b.titolo) + " · Musica Free</title>" +
      "<style>body{font:16px/1.6 Georgia,serif;color:#111;max-width:70ch;margin:2cm auto;padding:0 1rem}" +
      "h1{font-size:1.6rem;margin:0 0 4px}.crediti{font:14px/1.5 system-ui,sans-serif;color:#444;margin:0 0 22px}" +
      "pre{font:inherit;white-space:pre-wrap;margin:0}" +
      ".licenza{font:12px/1.5 system-ui,sans-serif;color:#555;border-top:1px solid #ccc;margin-top:28px;padding-top:10px}" +
      "@media print{body{margin:0 auto}}</style><body>" +
      "<h1>" + esc(b.titolo) + "</h1>" +
      "<p class=\"crediti\">Testo: Danilo D'Auria · Musica: Suno AI (uso non commerciale) · " + esc(b.anno) + " · " + esc(b.tipologia) + "</p>" +
      "<pre>" + esc(b.testo || "") + "</pre>" +
      "<p class=\"licenza\">Testi originali di Danilo D'Auria, licenza CC BY-NC-ND 4.0: copia e condivisione gratuite citando l'autore; vietato l'uso commerciale e la modifica del testo. https://danilodauria.github.io/musica-free/</p>" +
      "</body></html>"
    );
    w.document.close();
    w.focus();
    setTimeout(function () { try { w.print(); } catch (e) {} }, 350);
  }

  /* ===================================================================
     4. Collegamenti con le schede dei brani
     =================================================================== */
  function collegaSchede() {
    var elenco = document.getElementById("elenco");
    if (!elenco) return;

    elenco.addEventListener("click", function (ev) {
      var like = ev.target.closest('[data-azione="like"]');
      if (like) return; // il like ha il suo gestore
      var k = ev.target.closest('[data-azione="karaoke"]');
      if (k) { apriKaraoke(k.getAttribute("data-id")); return; }
      var c = ev.target.closest('[data-azione="coda"]');
      if (c) {
        var id = c.getAttribute("data-id");
        inCoda(id);
        c.textContent = "In coda ✓";
        setTimeout(function () { c.textContent = "Aggiungi al jukebox"; }, 1600);
        return;
      }
      var seg = ev.target.closest('[data-azione="segui"]');
      if (seg) { apriSegui(seg.getAttribute("data-id")); return; }
      var cond = ev.target.closest('[data-azione="condividi"]');
      if (cond) { condividi(cond.getAttribute("data-id")); return; }
      var copia = ev.target.closest('[data-azione="copia"]');
      if (copia) { copiaTesto(copia); return; }
      var stampa = ev.target.closest('[data-azione="stampa"]');
      if (stampa) { stampaTesto(stampa.getAttribute("data-id")); return; }
      var offline = ev.target.closest('[data-azione="offline"]');
      if (offline) { tieniOffline(offline); return; }
      var dl = ev.target.closest("[data-scarica]");
      if (dl) contaDownload(dl.getAttribute("data-id"));
    });

    // like: collega ogni pulsante che compare (le schede si ridisegnano con i filtri)
    var osserva = new MutationObserver(function () {
      var pulsanti = elenco.querySelectorAll('[data-azione="like"]');
      for (var i = 0; i < pulsanti.length; i++) {
        if (pulsanti[i].getAttribute("data-collegato") === "1") continue;
        pulsanti[i].setAttribute("data-collegato", "1");
        segnaLike(pulsanti[i]);
      }
    });
    osserva.observe(elenco, { childList: true, subtree: true });
  }

  /* ===================================================================
     5. Avvio
     =================================================================== */
  function mostraRiprendi() {
    var barra = document.getElementById("riprendi");
    if (!barra) return;
    var u = ultimoLeggi();
    var b = u ? branoDa(u.id) : null;
    if (!b) { barra.hidden = true; return; }
    var punto = posLeggi(b.id);
    barra.textContent = "";
    var testo = document.createElement("span");
    testo.textContent = "Riprendi «" + b.titolo + "»" + (punto > 5 ? " da " + secondi(punto) : "") + ".";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "bottone minuto";
    btn.textContent = "▶ Riprendi";
    btn.addEventListener("click", function () { apriKaraoke(b.id); });
    var chiudi = document.createElement("button");
    chiudi.type = "button";
    chiudi.className = "chiudi-riprendi";
    chiudi.setAttribute("aria-label", "Nascondi il riprendi");
    chiudi.textContent = "×";
    chiudi.addEventListener("click", function () { barra.hidden = true; });
    barra.appendChild(testo);
    barra.appendChild(btn);
    barra.appendChild(chiudi);
    barra.hidden = false;
  }

  /* usata da chi vuole riprendere l'ultimo brano ascoltato */
  window.MFRiprendi = function () {
    var u = ultimoLeggi();
    if (u && branoDa(u.id)) apriKaraoke(u.id);
  };

  function avvia() {
    collegaKaraoke();
    collegaJukebox();
    collegaSegui();
    collegaSchede();

    var btnCaso = document.getElementById("btn-caso");
    if (btnCaso) btnCaso.addEventListener("click", function () {
      var lista = catalogo();
      if (!lista.length) return;
      var b = lista[Math.floor(Math.random() * lista.length)];
      apriKaraoke(b.id);
    });
    var btnControllo = document.getElementById("btn-controllo");
    if (btnControllo) btnControllo.addEventListener("click", apriControllo);
    var chiudiControllo = document.getElementById("chiudi-controllo");
    if (chiudiControllo) chiudiControllo.addEventListener("click", function () { var f = document.getElementById("controllo"); if (f) f.close(); });

    // scorciatoie da tastiera per il catalogo
    document.addEventListener("keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      var t = ev.target.tagName;
      if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
      if (ev.key === "/") { ev.preventDefault(); var f = document.getElementById("f-testo"); if (f) f.focus(); }
      else if (ev.key === "r" || ev.key === "R") {
        var lista = catalogo();
        if (lista.length) { var b = lista[Math.floor(Math.random() * lista.length)]; apriKaraoke(b.id); }
      }
    });

    ["btn-karaoke", "btn-karaoke-2"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", function () {
        var primo = catalogo()[0];
        if (primo) apriKaraoke(primo.id);
      });
    });
    ["btn-jukebox", "btn-jukebox-2"].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", apriJukebox);
    });

    // aspetta che il catalogo sia pronto, poi carica i numeri
    var tentativi = 0;
    (function attendi() {
      if (catalogo().length) { caricaContatori(); caricaCodaJb(); disegnaGriglia(); mostraRiprendi(); return; }
      if (tentativi++ > 60) return;
      setTimeout(attendi, 250);
    })();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia);
  else avvia();
})();
