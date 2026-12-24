'use client';

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { savePreferences } from '@/app/actions/profileActions';
import { type Language, setLanguage } from '@/lib/i18n';
import { PREFERENCES_STORE as STORE } from '@/lib/head-script';
import { ensureSession } from '@/lib/session';
import type { Me, Theme } from '@/lib/types';

interface Preferences { language: Language; theme: Theme; sound: boolean }
type Key = keyof Preferences;

const DEFAULTS: Preferences = { language: 'en', theme: 'light', sound: true };
const EVENT = 'preferences-change';


let snapshot = DEFAULTS;
let snapshotText = '';

function read(): Preferences {
  const text = localStorage.getItem(STORE) ?? '{}';
  if (text !== snapshotText) {
    snapshotText = text;
    try {
      snapshot = { ...DEFAULTS, ...JSON.parse(text) };
    } catch {
      snapshot = DEFAULTS;
    }
  }
  return snapshot;
}
const chosen = (): Partial<Preferences> => {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}');
  } catch {
    return {};
  }
};
export const soundIsOn = () => read().sound;

function write(change: Partial<Preferences>) {
  localStorage.setItem(STORE, JSON.stringify({ ...chosen(), ...change }));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener('storage', notify);
  };
}

const prefersDark = '(prefers-color-scheme: dark)';
function paint(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia(prefersDark).matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121b18' : '#ffffff');
}

interface Value extends Preferences {
  set: <K extends Key>(key: K, value: Preferences[K], origin?: { clientX: number; clientY: number }) => void;
}
const PreferencesContext = createContext<Value | null>(null);

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences needs PreferencesProvider');
  return value;
}

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const preferences = useSyncExternalStore(subscribe, read, () => DEFAULTS);
  const { language, theme } = preferences;
  // Set before the children draw, because t() reads it.
  setLanguage(language);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    paint(theme);
    if (theme !== 'system') return;
    const media = matchMedia(prefersDark);
    const update = () => paint('system');
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [theme]);

  const set = useCallback<Value['set']>((key, value, origin) => {
    const apply = () => {
      write({ [key]: value });
      if (key === 'theme') paint(value as Theme);
    };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (key === 'theme' && 'startViewTransition' in document && !calm) {
      const root = document.documentElement.style;
      root.setProperty('--x', origin ? `${origin.clientX}px` : '50%');
      root.setProperty('--y', origin ? `${origin.clientY}px` : '0px');
      document.startViewTransition(apply);
    } else {
      apply();
    }
    // Signed-out visitors keep the choice on this device only.
    if (key !== 'sound' && localStorage.getItem('mess_uid')) {
      void ensureSession().then(() => savePreferences({ [key]: value })).catch(() => {});
    }
  }, []);

  const value = useMemo(() => ({ ...preferences, set }), [preferences, set]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

/** Draws everything inside it again when the language changes. The login and the data stay loaded. */
export function LanguageBoundary({ children }: { children: React.ReactNode }) {
  return <Fragment key={usePreferences().language}>{children}</Fragment>;
}

/** A new device starts with the choices saved in the account. */
export function useAccountPreferences(me: Me) {
  useEffect(() => {
    const local = chosen();
    const change: Partial<Preferences> = {};
    if (!local.language && me.language) change.language = me.language;
    if (!local.theme && me.theme) change.theme = me.theme;
    if (Object.keys(change).length) write(change);
  }, [me.language, me.theme]);
}
