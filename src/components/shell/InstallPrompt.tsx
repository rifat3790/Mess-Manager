'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EllipsisVertical, Share, SquarePlus, X } from 'lucide-react';
import { Button, IconButton, Modal } from '@/components/ui';
import { Logo } from './Logo';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
declare global {
  interface Window {
    /** Set by a script in the page head, because the event can fire before React starts. */
    installEvent?: InstallEvent;
  }
}

const SNOOZE_KEY = 'install_snoozed_until';
const SNOOZE_MS = 7 * 86_400_000;

const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isPhone = () => matchMedia('(pointer: coarse) and (max-width: 1023px)').matches;
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const InstallContext = createContext<{ available: boolean; install: () => void }>({ available: false, install: () => {} });
export const useInstall = () => useContext(InstallContext);

/** Suggests adding the app to the home screen on phones, once a week at most. */
export function InstallProvider({ children }: { children: React.ReactNode }) {
  const [available, setAvailable] = useState(false);
  const [banner, setBanner] = useState(false);
  const [guide, setGuide] = useState<'apple' | 'other' | null>(null);

  useEffect(() => {
    if (isInstalled()) return;
    const update = () => setAvailable(!!window.installEvent || isPhone());
    const hide = () => {
      window.installEvent = undefined;
      setAvailable(false);
      setBanner(false);
    };
    const ready = setTimeout(update, 0);
    const suggest = setTimeout(() => {
      if (isPhone() && Date.now() > Number(localStorage.getItem(SNOOZE_KEY) ?? 0)) setBanner(true);
    }, 2500);
    window.addEventListener('install-ready', update);
    window.addEventListener('appinstalled', hide);
    return () => {
      clearTimeout(ready);
      clearTimeout(suggest);
      window.removeEventListener('install-ready', update);
      window.removeEventListener('appinstalled', hide);
    };
  }, []);

  const snooze = useCallback(() => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    setBanner(false);
  }, []);

  const install = useCallback(async () => {
    const event = window.installEvent;
    if (!event) {
      setBanner(false);
      setGuide(isApple() ? 'apple' : 'other');
      return;
    }
    await event.prompt();
    const { outcome } = await event.userChoice;
    // The browser lets each event be used only once.
    window.installEvent = undefined;
    if (outcome === 'accepted') {
      setAvailable(false);
      setBanner(false);
    } else {
      snooze();
    }
  }, [snooze]);

  const value = useMemo(() => ({ available, install }), [available, install]);

  return (
    <InstallContext.Provider value={value}>
      {children}
      {banner && (
        <aside
          aria-label={t`Install the app`}
          className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md animate-pop items-center gap-3 rounded-2xl bg-brand-950 p-3 pl-4 text-white shadow-float print:hidden"
        >
          <Logo />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t`Keep the app on your phone`}</p>
            <p className="text-sm text-white/75">{t`Opens from the home screen in one tap`}</p>
          </div>
          <Button size="sm" onClick={install} className="bg-white text-[#0a2c23] hover:bg-white/90">{t`Install`}</Button>
          <IconButton icon={X} label={t`Not now`} onClick={snooze} className="-ml-1 text-white/70 hover:bg-white/10 hover:text-white" />
        </aside>
      )}
      <Modal open={guide !== null} onClose={() => { setGuide(null); snooze(); }} title={t`Add to home screen`}>
        <ol className="space-y-4 py-2">
          {(guide === 'apple'
            ? [
                { icon: Share, text: t`Tap the Share button in Safari's bottom bar.` },
                { icon: SquarePlus, text: t`Choose "Add to Home Screen" from the list.` },
              ]
            : [
                { icon: EllipsisVertical, text: t`Open the browser menu.` },
                { icon: SquarePlus, text: t`Choose "Install app" or "Add to Home screen".` },
              ]
          ).map(({ icon: Icon, text }, index) => (
            <li key={text} className="flex items-center gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-brand-50 text-brand-700">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="text-ink">{num(index + 1)}. {text}</span>
            </li>
          ))}
        </ol>
      </Modal>
    </InstallContext.Provider>
  );
}
