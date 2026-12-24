'use client';

import { useCallback, useState } from 'react';
import { unstable_isUnrecognizedActionError as isOldVersion } from 'next/navigation';
import toast from 'react-hot-toast';
import useSWR, { SWRConfig, useSWRConfig, type Cache, type State } from 'swr';
import { useConnected } from './live';
import { ensureSession, fetchData, UserError } from './session';
import type * as T from './types';
import { t, translate } from './i18n';

export interface DataMap {
  me: T.Me;
  home: T.Home;
  live: T.Live;
  members: T.Member[];
  months: T.Month[];
  expenses: T.Expense[];
  notices: T.Notice[];
  ledger: T.LedgerEntry[];
  daybook: T.Daybook | null;
  reports: T.MonthReport[];
  chat: T.Chat;
  subscription: T.Subscription;
  insights: T.Insights;
  polls: T.Poll[];
  admin: T.AdminData;
  adminInsights: T.AdminInsights;
  adminLogs: T.AdminLogRow[];
  adminSettings: T.PlatformSettings;
  adminSystem: T.AdminSystem;
  bazaar: T.Schedule[];
  support: T.SupportMessage[];
  adminSupport: T.SupportThread[];
}
export type DataKey = keyof DataMap;

const STORE = 'mess_cache_v6';
let cache: Map<string, State> | undefined;

/** Keeps the last data on the device, so every page opens with content and then refreshes. */
function provider(): Cache {
  if (cache) return cache as Cache;
  const saved = new Map<string, State>();
  cache = saved;
  if (typeof window === 'undefined') return saved as Cache;
  try {
    for (const [key, data] of JSON.parse(localStorage.getItem(STORE) ?? '[]')) saved.set(key, { data });
  } catch {
    localStorage.removeItem(STORE);
  }
  const save = () => {
    const rows = [...saved].filter(([, state]) => state?.data !== undefined).map(([key, state]) => [key, state.data]);
    try {
      localStorage.setItem(STORE, JSON.stringify(rows));
    } catch {
      localStorage.removeItem(STORE);
    }
  };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && save());
  return saved as Cache;
}

export function clearCache() {
  cache?.clear();
  // Includes the keys that earlier versions of the app left behind.
  for (const key of Object.keys(localStorage)) if (key.startsWith('mess_')) localStorage.removeItem(key);
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ provider, fetcher: fetchData, keepPreviousData: true, errorRetryCount: 3, focusThrottleInterval: 10_000 }}>{children}</SWRConfig>
  );
}

const CONNECTED_MS = 90_000;

export function useData<K extends DataKey>(key: K | null, refreshInterval = 0) {
  const connected = useConnected();
  // The live connection reports changes in the mess. The admin pages cover every mess, so they keep asking.
  const interval = connected && refreshInterval && !key?.startsWith('admin') ? Math.max(refreshInterval, CONNECTED_MS) : refreshInterval;
  return useSWR<DataMap[K], Error>(key, { refreshInterval: interval });
}

/** One person's conversation with support, for support. */
export const useSupportChat = (userId: string | null) => useSWR<T.SupportMessage[], Error>(userId && `adminSupportChat?id=${userId}`);
export const useMessDetail = (messId: string | null) => useSWR<T.AdminMessDetail, Error>(messId && `adminMess?id=${messId}`);
export const useUserDetail = (userId: string | null) => useSWR<T.AdminUserDetail, Error>(userId && `adminUser?id=${userId}`);

/** Loads pages the user is likely to open next into the cache. */
export function usePrefetch() {
  const { mutate } = useSWRConfig();
  return useCallback(
    (keys: DataKey[]) => keys.forEach((key) => fetchData(key).then((data) => mutate(key, data, false)).catch(() => {})),
    [mutate],
  );
}

type Outcome = { success: true } | { success: false; error: string };

interface Instant { key: DataKey; update: (data: never) => unknown }
/**
 * Shows the result of an action before the server has answered. Only for actions that can safely
 * run twice, because they are sent again when the connection fails.
 */
export const instant = <K extends DataKey>(key: K, update: (data: DataMap[K]) => DataMap[K]): Instant => ({ key, update });

let running = 0;
/** An action reloads the page's data when it is done, so news about the same change can be skipped. */
export const isActing = () => running > 0;

const RETRY_MS = [600, 1500, 3000];
const isLost = (error: unknown) => !(error instanceof UserError) && !isOldVersion(error);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function send(work: () => Promise<Outcome>, retries: number[]): Promise<Outcome> {
  try {
    return await work();
  } catch (error) {
    if (!retries.length || !isLost(error)) throw error;
    await pause(retries[0]);
    return send(work, retries.slice(1));
  }
}

/**
 * Runs a server action: refreshes the login, shows the result, and reloads what is on screen.
 * `busy` holds the name of the action in progress, so that only its own button shows a spinner.
 */
export function useAct() {
  const { mutate, cache } = useSWRConfig();
  const [busy, setBusy] = useState<string | null>(null);

  const act = useCallback(
    async (name: string, work: () => Promise<Outcome>, done?: string, ...changes: Instant[]) => {
      const before = changes.map(({ key }) => [key, cache.get(key)?.data] as const);
      const undo = () => before.forEach(([key, data]) => void mutate(key, data, false));
      const fail = (message: string) => {
        undo();
        toast.error(message, { id: 'action-failed' });
        return false;
      };
      if (!changes.length) setBusy(name);
      for (const { key, update } of changes) {
        void mutate(key, (data: unknown) => (data === undefined ? data : update(data as never)), false);
      }
      running += 1;
      try {
        await ensureSession();
        const result = await send(work, changes.length ? RETRY_MS : []);
        if (!result.success) return fail(translate(result.error));
        if (done) toast.success(done);
        return true;
      } catch (error) {
        if (isOldVersion(error)) {
          // The website was updated while this page was open.
          fail(t`The app was updated. Loading the new version.`);
          setTimeout(() => location.reload(), 1200);
          return false;
        }
        return fail(navigator.onLine ? messageOf(error) : t`No internet connection.`);
      } finally {
        running -= 1;
        setBusy(null);
        if (running === 0) void mutate(() => true);
      }
    },
    [mutate, cache],
  );
  return { act, busy };
}

const messageOf = (error: unknown) => (error instanceof UserError ? error.message : t`Could not reach the server. Check whether it was saved, then try again.`);
