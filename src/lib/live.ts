import { useSyncExternalStore } from 'react';
import { ensureSession, syncSession } from './session';
import type { LiveEvent } from './types';

/*
 * One open connection to the server for the whole browser. The first tab holds it and passes the
 * news on to the others, because a browser allows only a few connections to one site.
 */
let connected = false;
const watchers = new Set<() => void>();
function setConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  watchers.forEach((watcher) => watcher());
}
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
/** While connected, news arrives by itself and pages hardly need to ask for it. */
export const useConnected = () => useSyncExternalStore(watch, () => connected, () => false);

const SILENCE_MS = 45_000;
const MAX_WAIT_MS = 30_000;

/*
 * An open connection keeps the server running, and hosting plans count every hour of that. So only a
 * tab that someone is looking at holds one. Push notifications cover the rest, and the first touch
 * after a break connects again and loads what was missed.
 */
const HIDDEN_MS = 60_000;
const IDLE_MS = 5 * 60_000;
const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const;

/** Calls `change` when the person leaves this tab or comes back to it. `busy` keeps it awake, as in a call. */
function watchPresence(busy: () => boolean, change: (awake: boolean) => void) {
  let awake = false;
  let timer: ReturnType<typeof setTimeout>;
  let last = 0;
  const set = (next: boolean) => {
    if (next !== awake) change((awake = next));
  };
  const plan = () => {
    clearTimeout(timer);
    timer = setTimeout(() => (busy() ? plan() : set(false)), document.visibilityState === 'visible' ? IDLE_MS : HIDDEN_MS);
  };
  const active = () => {
    if (document.visibilityState !== 'visible' || (awake && Date.now() - last < 5000)) return;
    last = Date.now();
    set(true);
    plan();
  };
  const seen = () => (document.visibilityState === 'visible' ? active() : plan());
  ACTIVITY.forEach((name) => window.addEventListener(name, active, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', seen);
  if (document.visibilityState === 'visible') active();
  return () => {
    clearTimeout(timer);
    ACTIVITY.forEach((name) => window.removeEventListener(name, active, { capture: true }));
    document.removeEventListener('visibilitychange', seen);
  };
}

export function connectLive(name: string, onNews: (event: LiveEvent) => void, onBack: () => void, busy: () => boolean) {
  let stopping = new AbortController();
  let before = false;
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel(`live-${name}`) : null;
  let leading = false;

  const announce = (online: boolean) => {
    setConnected(online);
    tabs?.postMessage({ online });
  };
  if (tabs) {
    tabs.onmessage = ({ data }) => {
      if (data.ask && leading) tabs.postMessage({ online: connected });
      if (data.event) onNews(data.event);
      if (typeof data.online === 'boolean' && !leading) setConnected(data.online);
    };
    tabs.postMessage({ ask: true });
  }

  const lead = ({ signal }: AbortController) =>
    new Promise<void>((finish) => {
      if (signal.aborted) return finish();
      leading = true;
      let source: EventSource | null = null;
      let silence: ReturnType<typeof setTimeout>;
      let again: ReturnType<typeof setTimeout>;
      let wait = 1000;
      // After a break something may have happened.
      let missed = before;
      before = true;

      const reopen = () => {
        if (signal.aborted) return;
        source?.close();
        clearTimeout(silence);
        clearTimeout(again);
        announce(false);
        missed = true;
        again = setTimeout(open, wait);
        wait = Math.min(MAX_WAIT_MS, wait * 2);
      };
      const listen = () => {
        clearTimeout(silence);
        silence = setTimeout(reopen, SILENCE_MS);
      };
      const tell = (event: LiveEvent) => {
        onNews(event);
        tabs?.postMessage({ event });
      };
      async function open() {
        try {
          await (wait > 2000 ? syncSession({ force: true }) : ensureSession());
        } catch {
          return reopen();
        }
        if (signal.aborted) return;
        source = new EventSource('/api/live');
        source.onmessage = ({ data }) => {
          listen();
          if (!connected) {
            wait = 1000;
            announce(true);
            // Something may have happened while the line was down.
            if (missed) {
              tell({ kind: 'all' });
              onBack();
            }
            missed = false;
          }
          if (data !== 'beat') tell(JSON.parse(data));
        };
        source.onerror = () => {
          if (source?.readyState === EventSource.CLOSED) return reopen();
          // The server ends each connection after a few minutes and the browser opens the next one.
          missed = true;
          announce(false);
          listen();
        };
        listen();
      }
      const wake = () => {
        if (!connected) {
          wait = 1000;
          reopen();
        }
      };
      window.addEventListener('online', wake);
      void open();
      signal.addEventListener('abort', () => {
        window.removeEventListener('online', wake);
        clearTimeout(silence);
        clearTimeout(again);
        source?.close();
        announce(false);
        leading = false;
        finish();
      });
    });

  const unwatch = watchPresence(busy, (awake) => {
    if (!awake) return stopping.abort();
    const turn = (stopping = new AbortController());
    if (tabs && navigator.locks) navigator.locks.request(`live-${name}`, { signal: turn.signal }, () => lead(turn)).catch(() => {});
    else void lead(turn);
  });
  return () => {
    unwatch();
    stopping.abort();
    setConnected(false);
    tabs?.close();
  };
}
