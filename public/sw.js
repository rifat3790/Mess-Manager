/* Files with a hash in their name never change, so they come from the device.
   Pages come from the network, with the saved copy as a fallback on a slow or missing connection.
   Account data under /api is never stored here. */
const STATIC = 'static-v1';
const PAGES = 'pages-v2';
const MAX_STATIC = 250;
const PAGE_TIMEOUT_MS = 600;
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

const RING_EVERY_MS = 4500;
const RING_MS = 36_000;
const ANSWER_MS = 400;
/* Calls whose notification was touched or swiped away. */
const silenced = new Set();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Asks an open page whether it makes the sound itself. It cannot before the person has touched it. */
function alertsItself(client) {
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise((resolve) => (port1.onmessage = ({ data }) => resolve(data === true)));
  client.postMessage({ type: 'push' }, [port2]);
  return Promise.race([answer, pause(ANSWER_MS).then(() => false)]);
}

function show(message, quiet) {
  return self.registration.showNotification(message.title || 'Mess Manager', {
    body: message.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: message.tag,
    renotify: Boolean(message.tag),
    data: { url: message.url || '/', call: Boolean(message.call) },
    timestamp: Date.now(),
    ...(quiet ? { silent: true } : { silent: false, vibrate: message.call ? [500, 250, 500, 250, 500, 250, 500] : [200, 100, 200] }),
    requireInteraction: Boolean(message.call),
  });
}

/** One notification sounds once. A call shows it again and again, so that the phone keeps ringing. */
async function keepRinging(message) {
  if (!('renotify' in Notification.prototype)) return;
  const until = Date.now() + RING_MS;
  while (Date.now() + RING_EVERY_MS < until) {
    await pause(RING_EVERY_MS);
    // null: the server cannot tell, for example because the session has ended.
    const ringing = await fetch('/api/call', { cache: 'no-store' })
      .then(async (response) => (response.ok ? (await response.json()).ringing?._id ?? '' : null))
      .catch(() => null);
    const [current] = await self.registration.getNotifications({ tag: message.tag });
    // Answered, swiped away, or already replaced by "Missed audio call".
    if (silenced.has(message.tag) || !current?.data?.call) return;
    if (ringing !== null && `call-${ringing}` !== message.tag) return current.close();
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // An open page rings by itself.
    if (windows.some((client) => client.visibilityState === 'visible')) return;
    await show(message, false);
  }
}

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
      const handled = (await Promise.all(windows.map(alertsItself))).includes(true);
      // The test must always be heard.
      await show(message, handled && !message.tag?.startsWith('test'));
      if (self.navigator.setAppBadge && !open) await self.navigator.setAppBadge().catch(() => {});
      if (message.call && !open) await keepRinging(message);
    })(),
  );
});

const silence = ({ notification }) => notification.data?.call && silenced.add(notification.tag);
self.addEventListener('notificationclose', silence);

self.addEventListener('notificationclick', (event) => {
  silence(event);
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
