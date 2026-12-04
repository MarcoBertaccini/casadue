/* CasaDue service worker — network-first, so an online device always loads the
   latest deployed version. The cache is only an offline fallback. Cross-origin
   requests (Supabase, Google Fonts, the Supabase CDN) and non-GET requests are
   never intercepted — they go straight to the network, unchanged. */

const CACHE = 'casadue-shell-v1';

self.addEventListener('install', () => {
  // Activate this worker as soon as it is installed, replacing the old one.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Drop any caches from older worker versions.
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle our own static files. Let Supabase/API/POST/CDN traffic pass through.
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      // `no-store` bypasses the browser's HTTP cache, so we truly hit the network
      // and defeat any CDN/max-age caching of index.html and the assets.
      const fresh = await fetch(req, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone());
      }
      return fresh;
    } catch (err) {
      // Offline: fall back to whatever we cached last time.
      const cached = await caches.match(req);
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const index = await caches.match('./index.html') || await caches.match('./');
        if (index) return index;
      }
      throw err;
    }
  })());
});
