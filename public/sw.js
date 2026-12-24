/* Files with a hash in their name never change, so they come from the device.
   Pages come from the network, with the saved copy as a fallback on a slow or missing connection.
   Account data under /api is never stored here. */
const STATIC = 'static-v1';
const PAGES = 'pages-v1';
const MAX_STATIC = 250;
const PAGE_TIMEOUT_MS = 2500;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => ![STATIC, PAGES].includes(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) event.respondWith(fromDevice(request));
  else if (request.mode === 'navigate') event.respondWith(page(event, url));
});

async function fromDevice(request) {
  const cache = await caches.open(STATIC);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    if (keys.length > MAX_STATIC) await Promise.all(keys.slice(0, keys.length - MAX_STATIC).map((key) => cache.delete(key)));
  }
  return response;
}

async function page(event, url) {
  const cache = await caches.open(PAGES);
  const network = fetch(event.request).then(async (response) => {
    if (response.ok && !response.redirected) await cache.put(url.pathname, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  const saved = (await cache.match(url.pathname)) ?? (await cache.match('/'));
  if (!saved) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), PAGE_TIMEOUT_MS));
  return Promise.race([network.catch(() => saved), timeout]);
}
