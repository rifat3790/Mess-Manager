'use client';

import { useEffect } from 'react';

/** Keeps the app shell on the device and receives notifications. In development it only does the second. */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register(process.env.NODE_ENV === 'production' ? '/sw.js' : '/sw.js?dev').catch((error) => console.error('Service worker failed', error));
  }, []);
  return null;
}
