// Service worker : réseau d'abord pour les fichiers de l'appli (mises à jour immédiates),
// cache en secours pour démarrer hors ligne. Les requêtes vers les addons ne passent pas par le cache.
const CACHE = 'moire-shell-v34';
const SHELL = ['./', './index.html', './css/app.css', './js/app.js', './js/store.js', './js/stremio.js', './js/ui.js', './js/trailers.js', './js/server.js', './js/brand.js',
  './js/views/home.js', './js/views/detail.js', './js/views/player.js', './js/views/search.js', './js/views/settings.js', './js/views/person.js',
  './js/views/tv.js',
  './js/souffle.js',
  './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache : revalide toujours auprès du serveur, pour que les mises à jour arrivent tout de suite
  const fresh = e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(
    fresh
      .then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
