'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Phone, UsersRound } from 'lucide-react';
import useSWR, { useSWRConfig } from 'swr';
import { callText, Conversation, type Line, outgoingLine } from '@/components/Conversation';
import { Avatar, Button, Card, Confirm, type Confirmation, IconButton, LoadError, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { post } from '@/lib/api';
import { answer, placeCall, useCall, useGroupCall } from '@/lib/call';
import { instant, useAct, useData } from '@/lib/data';
import { dayKey, formatAgo, formatDay, formatTime } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import { GROUP, roomOf, useOutbox, useTyping, viewing } from '@/lib/messages';
import type { Chat, ChatMessage } from '@/lib/types';
import { cn } from '@/lib/utils';

const ONLINE_MS = 150_000;
const PRESENCE_MS = 45_000;
/** How many messages the first load holds. More may be waiting on the server when it is full. */
const LOADED = { group: 100, direct: 300 };

/** When each member last had the app open, and who has it open now. */
async function loadPresence() {
  const response = await fetch('/api/chat');
  const seen = (response.ok ? await response.json() : {}) as Record<string, string>;
  return { seen, online: Object.keys(seen).filter((id) => Date.now() - new Date(seen[id]).getTime() < ONLINE_MS) };
}

export default function ChatPage() {
  return <Suspense fallback={<PageSkeleton />}><ChatRooms /></Suspense>;
}

function ChatRooms() {
  const me = useMe();
  const router = useRouter();
  const chosen = useSearchParams().get('with');
  const { data, error, mutate } = useData('chat', 4000);
  const { data: members } = useData('members');
  const { data: presence } = useSWR('presence', loadPresence, { refreshInterval: PRESENCE_MS });

  const rooms = useMemo(() => {
    const byRoom = new Map<string, ChatMessage[]>([[GROUP, data?.group ?? []]]);
    for (const message of data?.direct ?? []) {
      const room = roomOf(message, me._id);
      byRoom.set(room, [...(byRoom.get(room) ?? []), message]);
    }
    const others = (members ?? []).filter((member) => member._id !== me._id && member.role !== 'Pending');
    const at = (id: string) => byRoom.get(id)?.at(-1)?.createdAt ?? '';
    // The newest conversation comes first. People without messages follow by name.
    return [{ _id: GROUP, name: t`Group chat`, photoURL: undefined, hint: t`${num(others.length + 1)} people` }, ...others.map((member) => ({ ...member, hint: ROLE_LABEL[member.role] }))]
      .map((room) => {
        const messages = byRoom.get(room._id) ?? [];
        const unread = messages.filter((item) =>
          item.senderId?._id !== me._id && !item.deletedAt && (room._id === GROUP ? !item.call && item.createdAt > (data?.groupRead ?? '') : !item.isRead)).length;
        return { ...room, messages, unread, at: at(room._id) };
      })
      .sort((a, b) => b.at.localeCompare(a.at) || Number(b._id === GROUP) - Number(a._id === GROUP) || a.name.localeCompare(b.name));
  }, [data, members, me._id]);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  // On a phone the list and the conversation take turns. A wide screen shows both.
  const open = (room: string | null) => (room ? router.push(`/chat?with=${room}`, { scroll: false }) : router.replace('/chat', { scroll: false }));
  const room = rooms.find((item) => item._id === chosen) ?? rooms.find((item) => item._id === GROUP)!;
  const seen = presence?.seen ?? {};
  const isOnline = (id: string) => !!presence?.online.includes(id);

  return (
    <Card className="grid min-h-0 grid-rows-[minmax(0,1fr)] flex-1 overflow-hidden max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 md:grid-cols-[19rem_1fr]">
      <h1 className="sr-only">{t`Chat`}</h1>
      <nav aria-label={t`Conversations`} className={cn('min-h-0 overflow-y-auto border-line p-2 md:block md:border-r', chosen && 'hidden')}>
        {rooms.map((item) => (
          <button
            key={item._id} type="button" aria-current={item === room} onClick={() => open(item._id)}
            className={cn('flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left transition-colors hover:bg-sunken', item === room && 'md:bg-brand-50')}
          >
            <Photo room={item} online={isOnline(item._id)} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{item.name}</span>
                {item.at && <span className={cn('shrink-0 text-[13px]', item.unread ? 'font-medium text-brand-700' : 'text-muted')}>{dayKey(item.at) === dayKey() ? formatTime(item.at) : formatDay(item.at)}</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className={cn('min-w-0 flex-1 truncate text-sm', item.unread ? 'font-medium text-ink' : 'text-muted')}>{preview(item.messages.at(-1), me._id, item._id === GROUP) ?? item.hint}</span>
                {item.unread > 0 && <span className="min-w-5 animate-pop rounded-full bg-brand-600 px-1.5 text-center text-xs leading-5 font-semibold text-white">{num(item.unread)}</span>}
              </span>
            </span>
          </button>
        ))}
      </nav>
      <Room
        key={room._id} room={room} data={data} hidden={!chosen} onBack={() => open(null)}
        status={room._id === GROUP ? room.hint : isOnline(room._id) ? t`Online` : seen[room._id] ? t`Last seen ${formatAgo(seen[room._id])}` : room.hint}
        online={isOnline(room._id)}
      />
    </Card>
  );
}

interface RoomInfo { _id: string; name: string; photoURL?: string; messages: ChatMessage[]; unread: number }

function preview(message: ChatMessage | undefined, meId: string, group: boolean) {
  if (!message) return null;
  if (message.call) return callText(message.call);
  const text = message.deletedAt ? t`This message was deleted` : message.message;
  if (message.senderId?._id === meId) return t`You: ${text}`;
  return group ? `${message.senderId?.name.split(' ')[0] ?? t`Former member`}: ${text}` : text;
}

function Photo({ room, online }: { room: { _id: string; name: string; photoURL?: string }; online: boolean }) {
  return (
    <span className="relative shrink-0">
      {room._id === GROUP ? <span className="flex size-11 items-center justify-center rounded-full bg-brand-600 text-white"><UsersRound className="size-5" aria-hidden /></span> : <Avatar name={room.name} photo={room.photoURL} className="size-11" />}
      {online && <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-surface bg-brand-500"><span className="sr-only">{t`Online`}</span></span>}
    </span>
  );
}

function Room({ room, data, hidden, status, online, onBack }: { room: RoomInfo; data: Chat; hidden: boolean; status: string; online: boolean; onBack: () => void }) {
  const me = useMe();
  const id = room._id;
  const isGroup = id === GROUP;
  const { mutate } = useSWRConfig();
  const { act } = useAct();
  const { waiting, send, retry, discard } = useOutbox(id);
  const typing = useTyping(id);
  const call = useCall();
  const groupCall = useGroupCall();
  const [older, setOlder] = useState<{ messages: ChatMessage[]; more: boolean } | null>(null);
  const [asking, setAsking] = useState<Confirmation | null>(null);
  const section = useRef<HTMLElement>(null);

  const messages = [...(older?.messages.filter((item) => !room.messages.some((row) => row._id === item._id)) ?? []), ...room.messages];
  const sentIds = new Set(messages.map((item) => item.clientId));
  const lines: Line[] = [
    ...messages.map((item) => ({
      key: item.clientId ?? item._id, _id: item._id, text: item.message, mine: item.senderId?._id === me._id,
      name: item.senderId?.name ?? t`Former member`, photo: item.senderId?.photoURL, at: item.createdAt,
      state: item.senderId?._id === me._id ? (!isGroup && item.isRead ? ('read' as const) : ('sent' as const)) : undefined,
      replyTo: item.replyTo, call: item.call, deleted: !!item.deletedAt,
    })),
    ...waiting.filter((item) => !sentIds.has(item.clientId)).map((item) => outgoingLine(item, me.name)),
  ];

  // Mark as read what is really on the screen.
  const { unread } = room;
  useEffect(() => {
    const read = () => {
      const visible = document.visibilityState === 'visible' && !!section.current?.offsetParent;
      viewing.room = visible ? id : '';
      if (!visible || !unread) return;
      void mutate('chat', (chat?: Chat) => chat && (isGroup
        ? { ...chat, groupRead: new Date().toISOString() }
        : { ...chat, direct: chat.direct.map((row) => (row.senderId?._id === id ? { ...row, isRead: true } : row)) }), false);
      post('/api/chat', { type: 'read', room: id }).then(() => mutate('live')).catch(() => {});
    };
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('resize', read);
    return () => {
      viewing.room = '';
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('resize', read);
    };
  }, [id, isGroup, unread, hidden, mutate]);

  const more = older?.more ?? (isGroup ? data.group.length >= LOADED.group : data.direct.length >= LOADED.direct);
  const loadOlder = async () => {
    const response = await fetch(`/api/chat?room=${id}&before=${encodeURIComponent(messages[0]?.createdAt ?? new Date().toISOString())}`).catch(() => null);
    if (!response?.ok) return;
    const page = (await response.json()) as { messages: ChatMessage[]; more: boolean };
    setOlder((current) => ({ messages: [...page.messages, ...(current?.messages ?? [])], more: page.more }));
  };
  const gone = (item: ChatMessage, messageId: string) => (item._id === messageId ? { ...item, deletedAt: new Date().toISOString() } : item);
  const remove = (messageId: string) =>
    setAsking({
      title: t`Delete this message?`, message: t`It is removed for everyone in this chat.`, action: t`Delete`,
      run: () => act('delete', async () => { await post('/api/chat', { type: 'remove', messageId }); return { success: true }; }, undefined,
        instant('chat', (chat) => ({ ...chat, group: chat.group.map((item) => gone(item, messageId)), direct: chat.direct.map((item) => gone(item, messageId)) }))),
    });

  const idle = call.phase === 'idle' || call.phase === 'ended';
  const running = isGroup && groupCall && groupCall.people.length > 0 && idle ? groupCall : null;
  return (
    <section ref={section} className={cn('min-h-0 min-w-0 flex-col md:flex', hidden ? 'hidden' : 'flex')}>
      <header className="flex h-16 shrink-0 items-center gap-2.5 border-b border-line px-2 sm:px-4">
        <IconButton icon={ArrowLeft} label={t`All conversations`} onClick={onBack} className="md:hidden" />
        <Photo room={room} online={online} />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="truncate text-base">{room.name}</h2>
          <p className={cn('truncate text-sm', online ? 'text-brand-700' : 'text-muted')}>{status}</p>
        </div>
        {!running && <IconButton icon={Phone} label={isGroup ? t`Call the whole mess` : t`Call ${room.name}`} disabled={!idle} onClick={() => placeCall(id)} className="size-11 text-brand-700" />}
      </header>
      {running && (
        <div className="flex animate-enter items-center gap-3 bg-brand-50 px-4 py-2.5">
          <Phone className="size-5 shrink-0 text-brand-700" aria-hidden />
          <p className="min-w-0 flex-1 text-[15px] font-medium text-brand-700">{t`Group call, ${num(running.people.length)} people`}</p>
          <Button size="sm" onClick={() => answer(running)}>{t`Join`}</Button>
        </div>
      )}
      <Conversation
        id={id} lines={lines} onSend={send} onRetry={retry} onDiscard={discard} onDelete={remove} canReply showNames={isGroup}
        typing={typing?.name} onTyping={() => void post('/api/chat', { type: 'typing', room: id }).catch(() => {})} loadOlder={more ? loadOlder : undefined}
      />
      <Confirm value={asking} onClose={() => setAsking(null)} />
    </section>
  );
}
