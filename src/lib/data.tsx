'use client';

import { useCallback, useState } from 'react';
import toast from 'react-hot-toast';
import useSWR, { SWRConfig, useSWRConfig, type Cache, type State } from 'swr';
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
}
export type DataKey = keyof DataMap;

const STORE = 'mess_cache_v4';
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

export function useData<K extends DataKey>(key: K | null, refreshInterval = 0) {
  return useSWR<DataMap[K], Error>(key, { refreshInterval });
}

export const useMessDetail = (messId: string | null) => useSWR<T.AdminMessDetail, Error>(messId && `adminMess?id=${messId}`);

/** Loads pages the user is likely to open next into the cache. */
export function usePrefetch() {
  const { mutate } = useSWRConfig();
  return useCallback(
    (keys: DataKey[]) => keys.forEach((key) => fetchData(key).then((data) => mutate(key, data, false)).catch(() => {})),
    [mutate],
  );
}

type Outcome = { success: true } | { success: false; error: string };

/**
 * Runs a server action: refreshes the login, shows the result, and reloads what is on screen.
 * `busy` holds the name of the action in progress, so that only its own button shows a spinner.
 */
export function useAct() {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState<string | null>(null);

  const act = useCallback(
    async (name: string, work: () => Promise<Outcome>, done?: string) => {
      setBusy(name);
      try {
        await ensureSession();
        const result = await work();
        if (!result.success) {
          toast.error(translate(result.error));
          return false;
        }
        if (done) toast.success(done);
        void mutate(() => true);
        return true;
      } catch (error) {
        toast.error(navigator.onLine ? messageOf(error) : t`No internet connection.`);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [mutate],
  );
  return { act, busy };
}

const messageOf = (error: unknown) =>
  error instanceof UserError ? error.message : t`Connection problem. Try again.`;
