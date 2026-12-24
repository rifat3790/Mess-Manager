'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { clearCache, useData } from '@/lib/data';
import { loadAuth } from '@/lib/firebase';
import { disablePush } from '@/lib/push';
import { clearSession, SignedOutError, syncSession } from '@/lib/session';
import type { Me } from '@/lib/types';

interface Auth {
  status: 'loading' | 'guest' | 'ready' | 'error';
  me: Me | null;
  error?: string;
  refresh: () => Promise<unknown>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs AuthProvider');
  return auth;
}

/** The signed-in user. Only for pages inside the app shell, where one always exists. */
export function useMe() {
  const { me } = useAuth();
  if (!me) throw new Error('useMe needs a signed-in user');
  return me;
}

const UID_KEY = 'mess_uid';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const { data: cachedMe, error, mutate } = useData(signedIn === false ? null : 'me');

  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    loadAuth().then(({ auth, sdk }) => {
      if (cancelled) return;
      stop = sdk.onIdTokenChanged(auth, (user) => {
        if (!user) {
          clearCache();
          setSignedIn(false);
          return;
        }
        // Someone else logged in on this device: never show them the previous person's data.
        const previous = localStorage.getItem(UID_KEY);
        // Without a previous person there is nothing to hide. After a very quick login the new data may already be here.
        const changed = previous !== null && previous !== user.uid;
        if (changed) clearCache();
        localStorage.setItem(UID_KEY, user.uid);
        setSignedIn(true);
        if (changed) void mutate().catch(() => {});
      });
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [mutate]);

  const signOut = useCallback(async () => {
    const { auth, sdk } = await loadAuth();
    // The next person on this device must not get these notifications.
    await Promise.race([disablePush().catch(() => {}), new Promise((done) => setTimeout(done, 2000))]);
    await clearSession();
    clearCache();
    await sdk.signOut(auth);
    window.location.replace('/login');
  }, []);

  const refresh = useCallback(async () => {
    await syncSession();
    return mutate();
  }, [mutate]);

  const value = useMemo<Auth>(() => {
    const guest = signedIn === false || error instanceof SignedOutError;
    const me = guest ? null : (cachedMe ?? null);
    const status = guest ? 'guest' : me ? 'ready' : error ? 'error' : 'loading';
    return { status, me, error: error?.message, refresh, signOut };
  }, [signedIn, cachedMe, error, refresh, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
