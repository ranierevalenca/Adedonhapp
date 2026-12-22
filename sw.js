const CACHE = 'adedonha-bribs-20261222rc2';
const PREFIX = 'adedonha-bribs-';
const ASSETS = [
  './', './index.html', './styles.css?v=20261222rc2',
  './game.js?v=20261222rc2', './app.js?v=20261222rc2',
  './favicon.svg', './icon-192.png', './icon-512.png', './og-image.svg', './manifest.webmanifest'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  // Keep each shell and its versioned assets together. New workers wait until old tabs close.
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('./index.html')).then(response => response || fetch(request)));
  } else {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
