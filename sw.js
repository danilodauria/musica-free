/* Musica Free — modalità offline semplice.
   Mette in cache la pagina, il catalogo, i font e i file già scaricati.
   Pagina e catalogo usano prima la rete; i file già visti restano in cache. */
var CACHE = "musica-free-v4";
var BASE = self.registration.scope;
var SHELL = [
  "./", "index.html", "app.js", "stile-extra.css", "catalogo.json", "fenice.svg",
  "manifest.webmanifest", "icona-192.png", "icona-512.png",
  "fonti/fonti.css", "fonti/youngserif-400.woff2", "fonti/atkinson-400.woff2",
  "fonti/atkinson-700.woff2", "fonti/atkinson-400i.woff2", "fonti/jetbrains-400.woff2"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(SHELL.map(function (u) { return new URL(u, BASE).toString(); }));
    }).then(function () { return self.skipWaiting(); }).catch(function () {})
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      // pulisco solo le vecchie cache della versione; "musica-free-offline" resta (brani tenuti offline)
      return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== "musica-free-offline" && /^musica-free-v/.test(k); }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  function ePagina() {
    return req.mode === "navigate" || /\/$/.test(url.pathname) || /index\.html$/.test(url.pathname) || /catalogo\.json$/.test(url.pathname);
  }

  if (ePagina()) {
    // prima la rete, così gli aggiornamenti si vedono subito; se manca la rete, la cache
    event.respondWith(
      fetch(req).then(function (resp) {
        if (resp && resp.ok) {
          var copia = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copia); });
        }
        return resp;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match(new URL("index.html", BASE).toString());
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (resp) {
        if (resp && resp.ok) {
          var copia = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copia); });
        }
        return resp;
      });
    })
  );
});
