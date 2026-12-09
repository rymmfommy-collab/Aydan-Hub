const CACHE_NAME = 'aydan-hub-v4';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.webp',
  '/apple-touch-icon.png',
  '/icon-192.webp',
  '/icon-512.webp',
  '/logo.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('aydan-hub-') && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache admin, APIs, or database-backed item pages. They must stay fresh/private.
  if (url.pathname === '/admin.html' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/app/')) return;
  if (url.pathname === '/sitemap.xml' || url.pathname === '/robots.txt') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok && url.pathname === '/') {
          const cache = await caches.open(CACHE_NAME);
          cache.put('/', fresh.clone());
        }
        return fresh;
      } catch (error) {
        const cached = await caches.match(url.pathname === '/' ? '/' : request);
        if (cached) return cached;
        const home = await caches.match('/');
        return home || new Response('You are offline. Reconnect and try again.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // Cache only same-origin static assets, and refresh them in the background.
  if (/\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request).then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      }).catch(() => cached);
      return cached || network;
    })());
  }
});
