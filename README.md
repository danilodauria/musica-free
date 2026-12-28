# Musica Free · Danilo D'Auria

Brani da ascoltare, scaricare e condividere gratis. Sito: **https://danilodauria.github.io/musica-free/**

## Crediti legali e condizioni di download gratuito

**Testi originali scritti e ideati da Danilo D'Auria.**

Musica e arrangiamento realizzati con il supporto di strumenti di Intelligenza Artificiale (Suno AI — piano gratuito, uso non commerciale).

I testi di quest'opera — in deroga alla licenza generale del sito — sono distribuiti sotto licenza **Creative Commons Attribuzione - Non commerciale - Non opere derivate 4.0 Internazionale (CC BY-NC-ND 4.0)**.

**È consentito il download e la condivisione gratuita citando l'autore. Vietato qualsiasi uso commerciale o modifica del testo senza autorizzazione scritta.**

Licenza: https://creativecommons.org/licenses/by-nc-nd/4.0/deed.it

## Come è fatto il repository

```text
musica-free/
├── index.html                  # pagina unica: player, filtri, download, Area Autore
├── catalogo.json               # elenco dei brani, letto da index.html
├── README.md                   # questo file
├── fonti/                      # caratteri Young Serif, Atkinson Hyperlegible, JetBrains Mono (OFL 1.1)
└── archivio/
    └── 2026/
        └── <tipologia>/
            ├── mp3/            # brani a 320 kbps
            └── pdf/            # schede dei testi ufficiali
```

Ogni nuova annata si aggiunge come `archivio/ANNO/...`. Ogni tipologia ha la sua cartella, con dentro `mp3/` e `pdf/`.

## Cosa può fare chi ascolta

- Filtri per **anno** e **tipologia**, più ricerca per titolo o parola del testo.
- Player integrato: quando parte un brano, gli altri si mettono in pausa.
- Download del singolo MP3, del singolo PDF del testo, dei brani scelti o di tutto il catalogo in un file ZIP (fatto nel browser, senza server).
- Testo integrale di ogni brano, da leggere sul telefono o sul computer.
- Pulsante **A+** per ingrandire il testo.

## Karaoke

Ogni scheda ha il pulsante **Canta con il karaoke**. Il pannello mostra il testo una riga alla volta, come il vecchio vanBasco's Karaoke Player:

- riga corrente grande e centrata, riga prima e riga dopo più piccole;
- nome della sezione in alto (Strofa, Ritornello, Bridge…);
- barra del punto del brano, tempo trascorso e durata;
- pulsanti riga indietro, riga avanti, ricomincia, brano prima e brano dopo;
- velocità dal 70% al 120% (non cambia l'altezza), tono da −6 a +6 semitoni (cambia altezza e velocità, come un nastro), volume;
- scarto dei tempi a passi di 0,2 secondi, se il testo arriva prima o dopo la voce;
- testo più grande o più piccolo e schermo intero;
- tasti rapidi: barra spaziatrice per avviare, frecce per le righe, Esc per chiudere.

### Testo sincronizzato (LRC)

Ogni scheda ha il pulsante **Scarica il testo LRC con i tempi**. Il file `.lrc` ha lo stesso nome del brano e contiene le righe con il tempo di ingresso: `[01:12.35]ecco la riga`. Si apre nei lettori che leggono gli LRC (per esempio foobar2000, AIMP, VLC, i lettori dei telefoni) e mostra il testo sincronizzato con l'MP3. Lo crea la pagina dal campo `tempi` di `catalogo.json`, quindi corrisponde al karaoke del sito.

### Modalità solo testo

Nel karaoke il pulsante **Solo testo** porta il brano a tutto schermo: si vedono solo le righe, che scorrono da sole e si accendono una alla volta. Non ci sono comandi, a parte il pulsante **× Esci** in alto a destra. Serve per proiettare il testo o per leggerlo dal telefono.

Se la musica è in riproduzione il testo segue la voce. Se la musica è ferma il testo scorre lo stesso, allo stesso ritmo: così si può leggere senza audio. Con la barra spaziatrice si mette in pausa e si riprende; con Esc si torna al karaoke.

I tempi delle righe non sono inventati: il sito legge la traccia, trova i pezzi in cui canta la voce (i fraseggi) e distribuisce i versi su quel tempo, così il cronometro parte dopo l'intro e ogni riga entra dentro un pezzo cantato. La misura è semplice di proposito: un aggancio più fine agli attacchi della voce è stato provato e tolto, perché non migliorava l'allineamento.

I tempi misurati stanno nel campo `tempi` di `catalogo.json`, quindi la pagina li usa subito. Anche l'**Area autore** li misura prima di salvare: quando premi «Pubblica», il sito legge l'MP3 che hai scelto, trova la voce e scrive i tempi insieme al brano. Prima di salvare mostra anche un'anteprima: le prime otto righe con il tempo di ingresso e il pulsante **Apri il karaoke di prova**, che fa partire il karaoke sull'MP3 che hai scelto, con i tempi appena misurati e senza pubblicare niente. Così vedi subito se il brano nasce in sincrono. Poi confronta la voce misurata con il testo: se i versi sono troppi o troppo lunghi per il tempo cantato, si ferma e chiede conferma, così un testo abbinato all'MP3 sbagliato non finisce nel catalogo. Il brano nuovo nasce già sincronizzato, per tutti. Il pannello **Regia dei tempi** serve solo per ritocchi: si segna l'inizio di una riga e quel tempo vince su tutto.

## Jukebox

Il pulsante **Jukebox** apre il vecchio jukebox del bar, rifatto per il web: una griglia di tasti da A1 a A8, il disco che gira, il display fosforescente, la coda dei dischi, i gettoni (gratis, offerti dalla casa), il pulsante Sorpresa, il volume e l'elenco dei dischi già suonati. Ogni disco costa un gettone: finiti i gettoni si preme «Inserisci gettone» e si riparte. Dai tasti oppure dai pulsanti **Aggiungi al jukebox** nelle schede.

## Like e download

Ogni brano ha il pulsante **Mi piace** e il numero di **download** fatti. Il like è anonimo: nessun account, nessun cookie, e un like per browser. I due numeri arrivano da [Abacus](https://abacus.jasoncameron.dev/), un contatore pubblico gratuito che non richiede registrazione. Se il servizio non risponde, al posto del numero compare un trattino e il sito funziona lo stesso.

## Area Autore

Il pulsante **Area autore · carica un brano** (in alto e nel piede della pagina) apre lo Studio autore. Serve un **GitHub Fine-Grained Personal Access Token** con il solo permesso `Contents: Read and write` sul repository `musica-free`.

Il token si salva solo nel browser (con l'opzione «Ricorda su questo PC»): non passa da nessun server. La maschera carica l'MP3, il PDF del testo e aggiorna `catalogo.json` con le API di GitHub:

- `PUT /repos/danilodauria/musica-free/contents/archivio/{ANNO}/{TIPOLOGIA}/mp3/{NOME}.mp3`
- `PUT /repos/danilodauria/musica-free/contents/archivio/{ANNO}/{TIPOLOGIA}/pdf/{NOME}_Testo_Ufficiale.pdf`
- `PUT /repos/danilodauria/musica-free/contents/catalogo.json`

Dopo 30–60 secondi GitHub Pages pubblica il brano e tutti lo possono ascoltare e scaricare.

## Funzioni aggiunte

- **Controllo sincrono**: il pulsante mostra, per ogni brano, le righe in ritardo (oltre 6 secondi di pausa dopo la fine stimata della riga cantata prima) e quelle fuori ordine; da li si apre il karaoke.
- **Regia dei tempi**: oltre a «Segna questa riga» e «Ripristina la stima», si possono **esportare** i tempi in un file JSON e **salvarli nel catalogo** su GitHub (serve il token dell'Area autore).
- **Ascolta e segui**: ogni scheda apre il testo intero e accende la riga cantata mentre l'audio va.
- **Condividi**: un pulsante copia il link del brano (`?brano=<id>`), che apre la pagina già sulla scheda giusta.
- **Brano a caso**: sceglie un brano del catalogo e apre il karaoke. Tasto rapido `r`; `/` porta alla ricerca.
- **Riepilogo del catalogo**: brani totali, tipologie e anni in alto, più il totale dei download segnati da quel browser.
- **Nota del brano**: campo facoltativo per una o due righe di presentazione, visibile nella scheda; si compila anche dall'Area autore.
- **Modalità offline**: un service worker (`sw.js`) mette in cache pagina, catalogo, font e file già ascoltati; pagina e catalogo provano prima la rete.
- **Ricordati dove eri**: pagina, karaoke e «Ascolta e segui» ripartono dal punto in cui ci si era fermati; in home compare una barra «Riprendi» con l'ultimo brano ascoltato. Il pulsante «Ricomincia da capo» nel karaoke riporta all'inizio.
- **App installabile**: il manifest (`manifest.webmanifest`) e le icone PNG (`icona-192.png`, `icona-512.png`) permettono di installare il sito sul telefono, con la modalità offline già presente.
- **Controlli sul blocco schermo**: titolo, artista e copertina compaiono sul blocco del telefono, con i tasti per play, pausa, brano prima e brano dopo (Media Session).
- **Testo pulito**: ogni scheda ha «Copia il testo» (negli appunti, con crediti e link) e «Stampa il testo» (foglio pulito, senza banner né pulsanti); anche la stampa della pagina ha uno stile dedicato.
- **Cerca nel karaoke**: un campo di ricerca salta alla riga del testo che contiene la parola e ripete la ricerca alle occorrenze successive; la ricerca del catalogo ora ferma l'evidenziazione appena si cambia filtro.
- **Ascolta tutto di seguito**: il nuovo interruttore fa partire da solo il brano successivo dell'elenco in vista e mostra quale brano sta suonando.
- **La mia scaletta**: il pulsante «☆ Scaletta» nelle schede salva i brani preferiti solo nel browser; dal pulsante in testa si apre la lista, con download ZIP dei soli brani scelti e svuotamento.
- **Backup dei dati locali**: nel piede, «Esporta i miei dati» salva in un file JSON tempi ritoccati, download, posizione d'ascolto, scaletta, preferenze; «Importa i miei dati» li riporta. Il token non viene mai esportato.
- **Ultimi brani aggiunti**: in home una sezione mostra i brani più recenti (elenco `ultimi` di `catalogo.json`, aggiornato anche dall'Area autore) e il pulsante «Vedi i brani nuovi» filtra il catalogo su di essi.
- **Controllo del catalogo**: nell'Area autore, «Controlla il catalogo» verifica file MP3 e PDF mancanti, tempi incoerenti e file troppo pesanti (oltre 12 MB per l'MP3, 5 MB per il PDF).
- **Indice**: il pulsante «Indice» apre l'elenco alfabetico per titolo e per tipologia, con salto diretto alla scheda del brano.
- **Jukebox**: la coda resta anche chiudendo la pagina e si ritrova al riavvio; si può sempre svuotare con «Svuota coda».

- **Anteprima social con immagine**: i link condivisi mostrano un'immagine (`og-immagine.png`, 1200×630) e la scheda grande su X/Twitter.
- **Modifica di un brano già pubblicato**: nell'Area autore si sceglie un brano e si correggono titolo, anno, tipologia, nota e testo; catalogo e feed si aggiornano su GitHub.
- **Import dei tempi nella Regia**: «Importa i tempi (JSON o LRC)» accetta il file esportato dalla Regia o un file LRC con le stesse righe; «▶ Da questa riga» fa ripartire l'audio dal verso in mostra.
- **Tieni offline**: ogni scheda ha «⇩ Tieni offline» per mettere in cache sul telefono l'MP3 leggero e il PDF (cache dedicata `musica-free-offline`, non cancellata dagli aggiornamenti).
- **Controllo automatico del catalogo**: a ogni modifica di `catalogo.json` o di `archivio/`, GitHub Actions esegue `strumenti/controlla-catalogo.mjs` e segnala file mancanti, tempi rotti o pesi fuori misura.
- **MP3 leggeri per l'ascolto**: il sito suona la versione a 128 kbps (`file_mp3_leggero`, cartelle `mp3-leggeri/`), mentre «Scarica MP3» e lo ZIP danno il 320 kbps. Lo script `strumenti/mp3-leggeri.sh` crea le versioni leggere.
- **Sitemap, dati strutturati e feed RSS**: `sitemap.xml`, `robots.txt`, il blocco JSON-LD con i brani e `feed.xml` (aggiornato anche quando si pubblica o si modifica un brano).
- **ZIP su misura**: nello ZIP si sceglie se includere i testi PDF, i file LRC e le note dei brani nel LEGGIMI.
- **Ricerca più tollerante**: ignora accenti e maiuscole, cerca più parole insieme e guarda anche note e tipologia.
- **Scorciatoie dell'app installata**: tenendo premuta l'icona sul telefono compaiono «Karaoke», «Jukebox» e «Brano a caso» (`?azione=...`).
- **Tempi karaoke rimisurati con la voce separata**: i tempi si ricavano dai fraseggi della sola voce (Demucs) con `strumenti/rimisura-tempi.py`. Il Controllo sincrono misura le pause dalla fine stimata della riga cantata prima (circa 0,3 s per sillaba), non più dal suo inizio: le pause musicali vere non vengono più segnalate come ritardi.

## Note tecniche

- Sito statico, senza backend, senza cookie e senza tracciamento.
- Caratteri serviti dal repository: nessuna richiesta a Google.
- Lo ZIP si prepara con JSZip, caricata al bisogno da cdn.jsdelivr.net; se la libreria non è disponibile, i file si scaricano uno alla volta.
- Il progetto è parte di **Tecnologia Gentile**: https://danilodauria.github.io/
