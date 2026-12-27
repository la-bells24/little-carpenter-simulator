// GitHub Pages hosts several projects on one origin. Only touch this game's
// own scoped assets and its own caches, including during a version upgrade.
importScripts('./offline-files.js');
const prefix = 'little-carpenter-';
const cacheName = prefix + self.workshopRelease.version;
const scope = self.registration.scope;
const urls = new Set(self.workshopRelease.files.map((name) => new URL(name, scope).href));
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll([...urls].map((url) => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => n.startsWith(prefix) && n !== cacheName).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(scope)) return;
  const url = new URL(event.request.url);
  url.hash = '';
  url.search = '';
  const key = url.href === scope ? scope + 'index.html' : url.href;
  if (!urls.has(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(key)) || fetch(event.request);
    })(),
  );
});
