/* Tasti in grafite - service worker: la pagina si apre anche senza connessione (la taratura via USB
   non usa Internet; il video di prova sì).
   Sullo stesso indirizzo ci sono le altre app della raccolta: le cache hanno il prefisso
   «tasti_grafite_» e all'attivazione si cancellano SOLO le sue versioni vecchie.
   Strategia «prima la rete»: online si usa sempre l'ultima versione. */
const PREFISSO = 'tasti_grafite_';
const CACHE_NAME = `${PREFISSO}v1.0.0`;
const SHELL = ['./', './manifest.json', './js/installa.js?v=2.1', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith(PREFISSO) && n !== CACHE_NAME).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // YouTube & co.: rete diretta
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, {ignoreSearch: e.request.mode === 'navigate'}).then((r) => r || caches.match('./')))
  );
});
