'use client';

import { useEffect } from 'react';

/** Keeps the app shell on the device. Skipped in development, where files change all the time. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch((error) => console.error('Service worker failed', error));
  }, []);
  return null;
}
