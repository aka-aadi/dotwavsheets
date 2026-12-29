const CACHE_NAME = 'dotwav-sheets-v37';
const ASSETS = [
  './',
  './styles.css',
  './theory-instruments.js',
  './importer.js',
  './studio-tools.js',
  './app.js',
  './Metronome.wav',
  './MetronomeUp.wav',
  './LOGO BLACK.png',
  './LOGO WHITE.png',
  './logo.png',
  './logo-icon.png',
  './logo-wordmark.png',
  './dotwavproject-logo.png',
  './jspdf.umd.min.js',
  './manifest.json'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache on localhost dev servers
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
    return;
  }

  // Skip cross-origin APIs (Firestore, Naadan Chords, CDNs) from caching interference
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first for HTML, JS, CSS so updates always land cleanly
  if (
    url.pathname === '/' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css')
  ) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // Cache-first for static images/fonts/binaries
  e.respondWith(
    caches.match(req).then((res) => res || fetch(req).then((net) => {
      if (net && net.ok) {
        const copy = net.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy));
      }
      return net;
    }))
  );
});
