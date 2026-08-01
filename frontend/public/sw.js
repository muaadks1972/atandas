/* Service worker for GCAAN Leave Management System */
const CACHE_NAME = 'gcaan-v3';
const CORE_ASSETS = [
  '/manifest.json',
  '/logo.jpg',
  '/logo192.png',
  '/logo512.png',
  '/favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(
      names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
    )).then(() => self.clients.claim())
  );
});

// Network-first for HTML / JS / CSS (so users always get latest code).
// Cache-first only for images / static assets that rarely change.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // API traffic: always network, no cache.
  if (url.pathname.startsWith('/api/')) return;

  // HTML navigation + JS/CSS bundles: network-first, no fallback to stale index.html
  const dest = req.destination;
  if (req.mode === 'navigate' || dest === 'document' || dest === 'script' || dest === 'style') {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }

  // Everything else (images/fonts): cache-first.
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, clone));
      }
      return res;
    }).catch(() => cached))
  );
});
