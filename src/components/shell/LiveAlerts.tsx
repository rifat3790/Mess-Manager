'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BellRing, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSWRConfig } from 'swr';
import { Button, IconButton } from '@/components/ui';
import { useAct, useData } from '@/lib/data';
import { t, translate } from '@/lib/i18n';
import { enablePush, pushState, refreshPush } from '@/lib/push';
import { chime, unlockSound } from '@/lib/sound';
import type { Live } from '@/lib/types';

const ASK_KEY = 'push_ask_after';
const ASK_AGAIN_MS = 5 * 86_400_000;

/** Sound and a message on screen when something happens while the app is open. */
export function LiveAlerts() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: live } = useData('live', 15_000);
  const { mutate } = useSWRConfig();
  const seen = useRef<Live | null>(null);

  useEffect(unlockSound, []);
  useEffect(() => void refreshPush().catch(() => {}), []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const receive = ({ data }: MessageEvent) => {
      if (data?.type === 'push') void mutate(() => true);
      if (data?.type === 'open') router.push(new URL(data.url).pathname);
    };
    navigator.serviceWorker.addEventListener('message', receive);
    return () => navigator.serviceWorker.removeEventListener('message', receive);
  }, [mutate, router]);

  useEffect(() => {
    if (!live) return;
    const before = seen.current;
    seen.current = live;
    if (!before) return;
    const known = new Set(before.notifications.map((item) => item._id));
    const fresh = live.notifications.filter((item) => !item.read && !known.has(item._id));
    const newChat = live.unreadChat > before.unreadChat;
    if (fresh.length || newChat) chime();
    if (fresh.length) {
      const [first] = fresh;
      toast(
        (box) => (
          <button type="button" className="text-left" onClick={() => { toast.dismiss(box.id); router.push(first.url); }}>
            <span className="block font-semibold">{translate(first.title)}</span>
            <span className="line-clamp-2 block text-sm opacity-80">{translate(first.message)}</span>
          </button>
        ),
        { id: 'live', icon: <BellRing className="ring-bell size-5 shrink-0 text-gold-400" aria-hidden />, duration: 5000 },
      );
    } else if (newChat && pathname !== '/chat') {
      toast(
        (box) => <button type="button" onClick={() => { toast.dismiss(box.id); router.push('/chat'); }}>{t`You have a new message`}</button>,
        { id: 'live', icon: <BellRing className="ring-bell size-5 text-gold-400" aria-hidden /> },
      );
    }
  }, [live, pathname, router]);

  // Opening the app clears the number on its icon.
  useEffect(() => {
    const clear = () => document.visibilityState === 'visible' && (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {});
    clear();
    document.addEventListener('visibilitychange', clear);
    return () => document.removeEventListener('visibilitychange', clear);
  }, []);

  return null;
}

/** Offers notifications once, and again after a few days if the person said no. */
export function PushPrompt() {
  const [show, setShow] = useState(false);
  const { act, busy } = useAct();
  useEffect(() => {
    if (Date.now() < Number(localStorage.getItem(ASK_KEY) ?? 0)) return;
    const timer = setTimeout(() => pushState().then((state) => setShow(state === 'off')).catch(() => {}), 1500);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  const later = () => {
    localStorage.setItem(ASK_KEY, String(Date.now() + ASK_AGAIN_MS));
    setShow(false);
  };
  return (
    <aside className="mb-4 flex animate-enter flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-line bg-surface p-4 shadow-card print:hidden">
      <BellRing className="ring-bell size-6 shrink-0 text-gold-700" aria-hidden />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold text-ink">{t`Know the moment something changes`}</p>
        <p className="text-[15px]">{t`Get a notification for meals, deposits, expenses and messages, even when the app is closed.`}</p>
      </div>
      <Button size="sm" busy={busy === 'push'} onClick={async () => { await act('push', enablePush, t`Notifications are on`); later(); }}>{t`Turn on`}</Button>
      <IconButton icon={X} label={t`Not now`} onClick={later} className="-ml-2" />
    </aside>
  );
}
