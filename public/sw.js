const version = '__VERSION__';
const files = __FILES__;
const prefix = 'deductive-crimes:' + self.registration.scope + ':';
const cacheName = prefix + version;
const urls = files.map((file) => new URL(file, self.registration.scope).href);
const listed = new Set(urls);
const index = new URL('./index.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        await cache.addAll(
          urls.map((url) => new Request(url, { cache: 'reload' })),
        );
      } catch (error) {
        await caches.delete(cacheName);
        throw error;
      }
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const own = (await caches.keys()).filter(
        (name) => name.startsWith(prefix) && name !== cacheName,
      );
      await Promise.all(own.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('message', (event) => {
  if (event.data !== 'verify' || !event.ports[0]) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const ready = (
        await Promise.all(urls.map((url) => cache.match(url)))
      ).every(Boolean);
      event.ports[0].postMessage({ ready, version });
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (
    request.method !== 'GET' ||
    !request.url.startsWith(self.registration.scope)
  )
    return;
  if (request.mode === 'navigate' || listed.has(request.url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName);
        const key = request.mode === 'navigate' ? index : request.url;
        return (await cache.match(key)) ?? fetch(request);
      })(),
    );
    return;
  }
  if (request.url.startsWith(self.registration.scope + 'assets/')) {
    event.respondWith(
      (async () => {
        const keys = (await caches.keys()).filter((key) =>
          key.startsWith(prefix),
        );
        for (const key of keys) {
          const matched = await (await caches.open(key)).match(request);
          if (matched) return matched;
        }
        return fetch(request);
      })(),
    );
  }
});
