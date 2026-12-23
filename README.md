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

## Area Autore

Il pulsante **Area autore · carica un brano** (in alto e nel piede della pagina) apre lo Studio autore. Serve un **GitHub Fine-Grained Personal Access Token** con il solo permesso `Contents: Read and write` sul repository `musica-free`.

Il token si salva solo nel browser (con l'opzione «Ricorda su questo PC»): non passa da nessun server. La maschera carica l'MP3, il PDF del testo e aggiorna `catalogo.json` con le API di GitHub:

- `PUT /repos/danilodauria/musica-free/contents/archivio/{ANNO}/{TIPOLOGIA}/mp3/{NOME}.mp3`
- `PUT /repos/danilodauria/musica-free/contents/archivio/{ANNO}/{TIPOLOGIA}/pdf/{NOME}_Testo_Ufficiale.pdf`
- `PUT /repos/danilodauria/musica-free/contents/catalogo.json`

Dopo 30–60 secondi GitHub Pages pubblica il brano e tutti lo possono ascoltare e scaricare.

## Note tecniche

- Sito statico, senza backend, senza cookie e senza tracciamento.
- Caratteri serviti dal repository: nessuna richiesta a Google.
- Lo ZIP si prepara con JSZip, caricata al bisogno da cdn.jsdelivr.net; se la libreria non è disponibile, i file si scaricano uno alla volta.
- Il progetto è parte di **Tecnologia Gentile**: https://danilodauria.github.io/
