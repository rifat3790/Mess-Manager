'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { BellRing, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useSWRConfig } from 'swr';
import { Button, IconButton, Modal } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { checkCalls } from '@/lib/call';
import { useAct, useData } from '@/lib/data';
import { useInstall } from './InstallPrompt';
import { GROUP, isViewing, roomOf } from '@/lib/messages';
import { t, translate } from '@/lib/i18n';
import { enablePush, keepPush, pushState, type PushState } from '@/lib/push';
import { alertsHere, chime, unlockSound } from '@/lib/sound';
import { useLive } from '@/lib/use-live';
import type { ChatMessage, Live } from '@/lib/types';

const ASK_KEY = 'push_ask_after';
const ASK_AGAIN_MS = 86_400_000;
const ANNOUNCED_MS = 8000;
const isSupport = (url: string) => /^\/(admin\/)?support/.test(url);

/** Sound and a message on screen when something happens while the app is open. */
export function LiveAlerts() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: live } = useData('live', 10_000);
  const { mutate } = useSWRConfig();
  const seen = useRef<Live | null>(null);

  const me = useMe();

  const say = useCallback(
    (title: string, body: string, url: string) => {
      chime();
      toast(
        (box) => (
          <button type="button" className="text-left" onClick={() => { toast.dismiss(box.id); router.push(url); }}>
            <span className="block font-semibold">{title}</span>
            <span className="line-clamp-2 block text-sm opacity-80">{body}</span>
          </button>
        ),
        { id: 'live', icon: <BellRing className="ring-bell size-5 shrink-0 text-gold-400" aria-hidden />, duration: 5000 },
      );
    },
    [router],
  );
  /** When a message last made its own alert, so that the raised count does not make a second one. */
  const announced = useRef(0);
  useLive(me, useCallback((message: ChatMessage) => {
    const room = roomOf(message, me._id);
    announced.current = Date.now();
    if (isViewing(room)) return;
    say(room === GROUP ? `${message.senderId?.name ?? ''} (${t`Group chat`})` : (message.senderId?.name ?? ''), message.message, room === GROUP ? '/chat' : `/chat?with=${room}`);
  }, [me._id, say]));

  useEffect(() => void checkCalls(), []);
  useEffect(unlockSound, []);
  useEffect(() => void keepPush(), []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const receive = ({ data, ports }: MessageEvent) => {
      if (data?.type === 'push') {
        ports[0]?.postMessage(alertsHere());
        void mutate('live');
        void checkCalls();
      }
      if (data?.type === 'open') router.push(data.url.replace(location.origin, ''));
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
    const [first] = fresh;
    // Someone who is reading the conversation with support sees the message itself.
    if (first && !(isSupport(first.url) && isSupport(pathname))) say(translate(first.title), translate(first.message), first.url);
    else if (first) chime();
    else if (newChat && pathname !== '/chat' && Date.now() - announced.current > ANNOUNCED_MS) say(t`Chat`, t`You have a new message`, '/chat');
  }, [live, pathname, say]);

  // Opening the app clears the number on its icon.
  useEffect(() => {
    const clear = () => document.visibilityState === 'visible' && (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {});
    clear();
    document.addEventListener('visibilitychange', clear);
    return () => document.removeEventListener('visibilitychange', clear);
  }, []);

  return null;
}

/** Without this nothing can reach a closed app, so it is asked for at the first start and offered again every day. */
export function PushPrompt() {
  const [state, setState] = useState<PushState | null>(null);
  const [first, setFirst] = useState(false);
  const { act, busy } = useAct();
  const { install } = useInstall();
  useEffect(() => {
    const asked = localStorage.getItem(ASK_KEY);
    if (Date.now() < Number(asked ?? 0)) return;
    const check = () => pushState().then((now) => { setState(now); setFirst(now === 'off' && !asked); }).catch(() => {});
    // keepPush() may turn it on again by itself in the meantime.
    const timer = setTimeout(check, 2500);
    return () => clearTimeout(timer);
  }, []);
  if (state !== 'off' && state !== 'blocked' && state !== 'install-first') return null;

  const later = () => {
    localStorage.setItem(ASK_KEY, String(Date.now() + ASK_AGAIN_MS));
    setFirst(false);
    setState(null);
  };
  const turnOn = async () => {
    if (await act('push', enablePush, t`Notifications are on`)) return setState('on');
    setFirst(false);
    setState(await pushState());
  };
  const text = {
    off: t`Calls, messages and every change in the mess reach you, even when the app is closed. Press the button, then Allow.`,
    blocked: t`Notifications are blocked for this website, so calls and news cannot reach you. Touch the icon beside the address, open Permissions and allow Notifications.`,
    'install-first': t`On an iPhone, calls and news reach only the installed app. Add it to the home screen, open it there and turn notifications on.`,
  }[state];
  if (first) {
    return (
      <Modal open onClose={later} title={t`Turn on calls and notifications`} footer={<Button icon={BellRing} busy={busy === 'push'} onClick={turnOn} className="w-full">{t`Turn on`}</Button>}>
        <p>{text}</p>
      </Modal>
    );
  }
  return (
    <aside className="relative mb-4 flex animate-enter flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-gold-400/60 bg-gold-50 p-4 pr-12 print:hidden">
      <BellRing className="ring-bell size-6 shrink-0 self-start text-gold-700" aria-hidden />
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-semibold text-ink">{t`Calls and notifications are off`}</p>
        <p className="text-[15px]">{text}</p>
      </div>
      {state === 'off' && <Button size="sm" busy={busy === 'push'} onClick={turnOn}>{t`Turn on`}</Button>}
      {state === 'install-first' && <Button size="sm" onClick={install}>{t`Install app`}</Button>}
      <IconButton icon={X} label={t`Not now`} onClick={later} className="absolute top-1.5 right-1.5" />
    </aside>
  );
}
