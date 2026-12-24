/* Files with a hash in their name never change, so they come from the device.
   Pages come from the network, with the saved copy as a fallback on a slow or missing connection.
   Account data under /api is never stored here. */
const STATIC = 'static-v1';
const PAGES = 'pages-v2';
const MAX_STATIC = 250;
const PAGE_TIMEOUT_MS = 2500;
/* During development files change all the time, so only notifications are handled. */
const NOTIFICATIONS_ONLY = new URL(self.location).searchParams.has('dev');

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
  if (NOTIFICATIONS_ONLY) return;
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

/* Notifications. These arrive even when the app is closed. */

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    message = { title: 'Mess Manager', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.some((client) => client.visibilityState === 'visible');
      windows.forEach((client) => client.postMessage({ type: 'push' }));
      await self.registration.showNotification(message.title || 'Mess Manager', {
        body: message.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        tag: message.tag,
        renotify: Boolean(message.tag),
        data: { url: message.url || '/' },
        timestamp: Date.now(),
        // An open app plays its own sound.
        ...(open ? { silent: true } : { vibrate: message.call ? [500, 250, 500, 250, 500, 250, 500] : [90, 50, 90] }),
        requireInteraction: Boolean(message.call),
      });
      if (self.navigator.setAppBadge && !open) await self.navigator.setAppBadge().catch(() => {});
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [client] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!client) return self.clients.openWindow(url);
      await client.focus();
      client.postMessage({ type: 'open', url });
    })(),
  );
});
