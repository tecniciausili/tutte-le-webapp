// Names of the two caches used in this version of the service worker.
// Change to v2, etc. when you update any of the local resources, which will
// in turn trigger the install event again.
// Prefisso proprio: il sito ospita più app sullo stesso indirizzo e ognuna cancella solo le sue cache.
const PREFISSO = 'playerct-';
const PRECACHE = PREFISSO + 'precache-v42';
const RUNTIME = PREFISSO + 'runtime-v42';

// A list of local resources we always want to be cached.
const PRECACHE_URLS = [
  './',
  'index.html',
  'config.html',
  'giroscopio.html',
  'asset/js/index.js',
  'asset/js/config.js',
  'sensore.html',
  'asset/js/giroscopio-ponte.js',
  'asset/js/wit.js',
  'asset/js/installa.js',
  'asset/js/three.min.js',
  'asset/js/avatar3d.js',
  'asset/js/audio-store.js',
  'asset/js/local-player.js',
  'asset/js/mixed-player.js',
  'asset/js/api-key.js',
  'asset/js/bootstrap.bundle.min.js',
  'asset/css/bootstrap.min.css',
  'asset/css/style.css',
  'asset/css/lfo.css',
  'asset/fonts/bootstrap-icons/bootstrap-icons.css',
  'asset/fonts/bootstrap-icons/bootstrap-icons.woff2',
  'asset/fonts/bootstrap-icons/bootstrap-icons.woff',
  'asset/img/logo-lega-filo-oro.png',
  'asset/img/logo.png',
  'asset/img/logo-655.png',
  'prompt.mp3'
];

// The install handler takes care of precaching the resources we always need.
self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(PRECACHE)
      // cache: 'reload' = scarica sempre dalla rete, mai dalla cache HTTP del browser (evita file vecchi)
      .then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' }))))
          .then(() => self.skipWaiting())
  );
});

// The activate handler takes care of cleaning up old caches.
self.addEventListener('activate', event => {
  const currentCaches = [PRECACHE, RUNTIME];
  event.waitUntil(
    caches
      .keys()
      .then(cacheNames => {
        return cacheNames.filter(
          cacheName => cacheName.startsWith(PREFISSO) && !currentCaches.includes(cacheName)
        );
      })
      .then(cachesToDelete => {
        return Promise.all(
          cachesToDelete.map(cacheToDelete => {
            return caches.delete(cacheToDelete);
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// The fetch handler.
// Pagine, script, stili e JSON (compreso asset/js/api-key.js): PRIMA la rete, così ogni modifica
// pubblicata arriva subito su tutti i PC; la copia in cache serve solo se si è offline.
// Immagini, audio e altro: prima la cache (più veloce).
function isCodeRequest(request) {
  if (request.mode === 'navigate') return true;
  return /\.(html|js|css|json)$/i.test(new URL(request.url).pathname);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  // Skip cross-origin requests and non-GET requests.
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  if (isCodeRequest(request)) {
    event.respondWith(
      (request.mode === 'navigate' ? fetch(request) : fetch(request.url, { cache: 'no-cache' }))
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(RUNTIME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.open(RUNTIME)
            .then(cache => cache.match(request))
            .then(runtimeHit => runtimeHit || caches.match(request, { ignoreSearch: true }))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cachedResponse => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return caches.open(RUNTIME).then(cache => {
        return fetch(request).then(response => {
          // Put a copy of the response in the runtime cache.
          return cache.put(request, response.clone()).then(() => {
            return response;
          });
        });
      });
    })
  );
});
