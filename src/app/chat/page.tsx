'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessagesSquare, SendHorizontal, UsersRound } from 'lucide-react';
import { markChatRead, sendMessage } from '@/app/actions/chatActions';
import { Avatar, Card, Empty, IconButton, Input, LoadError, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatLongDay, formatTime } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import type { ChatMessage } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

type Room = 'group' | (string & {});

export default function ChatPage() {
  const me = useMe();
  const { data, error, mutate } = useData('chat', 4000);
  const { data: members } = useData('members');
  const { mutate: refreshLive } = useData('live');
  const { act } = useAct();
  const [room, setRoom] = useState<Room>('group');
  // On phones the list and the conversation take turns on the screen.
  const [listOpen, setListOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState<{ id: string; room: Room; message: string }[]>([]);
  const scroller = useRef<HTMLDivElement>(null);

  const others = (members ?? []).filter((member) => member._id !== me._id && member.role !== 'Pending');
  const partner = others.find((member) => member._id === room);
  const messages = !data ? [] : room === 'group' ? data.group : data.direct.filter((item) => item.senderId?._id === room || item.receiverId?._id === room);
  const unreadFrom = (id: string) => data?.direct.filter((item) => item.senderId?._id === id && !item.isRead).length ?? 0;
  const waiting = sending.filter((item) => item.room === room);
  const lastId = messages.at(-1)?._id;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lastId, waiting.length, room, listOpen]);

  useEffect(() => {
    if (!lastId) return;
    const read = () => {
      if (document.visibilityState !== 'visible') return;
      markChatRead(room === 'group' ? undefined : room).then(() => refreshLive()).catch(() => {});
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [lastId, room, refreshLive]);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    const item = { id: crypto.randomUUID(), room, message };
    setText('');
    setSending((current) => [...current, item]);
    const sent = await act('send', () => sendMessage(message, room === 'group' ? undefined : room));
    if (sent) await mutate();
    else setText((current) => current || message);
    setSending((current) => current.filter((row) => row.id !== item.id));
  };
  const open = (next: Room) => {
    setRoom(next);
    setListOpen(false);
  };

  return (
    <Card className="grid h-[calc(100dvh-10.75rem-env(safe-area-inset-bottom)-env(safe-area-inset-top))] min-h-80 overflow-hidden md:grid-cols-[17rem_1fr] lg:h-[calc(100dvh-8.5rem)]">
      <h1 className="sr-only">{t`Chat`}</h1>
      <nav aria-label={t`Conversations`} className={cn('min-h-0 overflow-y-auto border-line p-2 md:block md:border-r', !listOpen && 'hidden')}>
        <RoomButton active={room === 'group'} onClick={() => open('group')} name={t`Group chat`} hint={t`${num(others.length + 1)} people`} icon />
        <p className="px-3 pt-3 pb-1 text-sm text-muted">{t`Direct messages`}</p>
        {others.map((member) => (
          <RoomButton key={member._id} active={room === member._id} onClick={() => open(member._id)} name={member.name} photo={member.photoURL} hint={ROLE_LABEL[member.role]} unread={unreadFrom(member._id)} />
        ))}
      </nav>

      <section className={cn('min-h-0 min-w-0 flex-col md:flex', listOpen ? 'hidden' : 'flex')}>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 sm:px-4">
          <IconButton icon={ArrowLeft} label={t`All conversations`} onClick={() => setListOpen(true)} className="-ml-1 md:hidden" />
          <h2 className="truncate text-base">{partner?.name ?? t`Group chat`}</h2>
        </header>
        <div ref={scroller} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-4">
          {messages.length + waiting.length === 0 && <Empty icon={MessagesSquare} title={t`No messages yet`}>{t`Send the first one.`}</Empty>}
          {messages.map((item, index) => <Bubble key={item._id} item={item} previous={messages[index - 1]} meId={me._id} />)}
          {waiting.map((item) => (
            <div key={item.id} className="mt-1 flex animate-enter justify-end"><p className="max-w-[80%] rounded-2xl rounded-br-md bg-brand-600/70 px-3.5 py-2 break-words whitespace-pre-line text-white">{item.message}</p></div>
          ))}
        </div>
        <form onSubmit={send} className="flex shrink-0 gap-2 border-t border-line p-2.5 sm:p-3">
          <Input value={text} maxLength={1000} onChange={(event) => setText(event.target.value)} placeholder={t`Write a message`} aria-label={t`Write a message`} autoComplete="off" enterKeyHint="send" />
          <IconButton type="submit" icon={SendHorizontal} label={t`Send`} disabled={!text.trim()} className="size-11 bg-brand-600 text-white hover:bg-brand-hover hover:text-white" />
        </form>
      </section>
    </Card>
  );
}

function RoomButton({ active, onClick, name, hint, photo, icon, unread = 0 }: { active: boolean; onClick: () => void; name: string; hint: string; photo?: string; icon?: boolean; unread?: number }) {
  return (
    <button type="button" aria-current={active} onClick={onClick} className={cn('flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors', active ? 'bg-brand-50' : 'hover:bg-sunken')}>
      {icon ? <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white"><UsersRound className="size-5" aria-hidden /></span> : <Avatar name={name} photo={photo} />}
      <span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-medium text-ink">{name}</span><span className="text-sm text-muted">{hint}</span></span>
      {unread > 0 && <span className="min-w-5 rounded-full bg-danger-500 px-1.5 text-center text-xs leading-5 font-semibold text-white">{num(unread)}</span>}
    </button>
  );
}

function Bubble({ item, previous, meId }: { item: ChatMessage; previous?: ChatMessage; meId: string }) {
  const mine = item.senderId?._id === meId;
  const newDay = !previous || dayKey(previous.createdAt) !== dayKey(item.createdAt);
  const grouped = !newDay && previous?.senderId?._id === item.senderId?._id && new Date(item.createdAt).getTime() - new Date(previous!.createdAt).getTime() < 300_000;
  return (
    <>
      {newDay && <p className="py-3 text-center text-sm text-muted">{formatLongDay(item.createdAt)}</p>}
      <div className={cn('flex gap-2', grouped ? 'mt-1' : 'mt-3', mine && 'justify-end')}>
        {!mine && (grouped ? <span className="w-8 shrink-0" /> : <Avatar name={item.senderId?.name} photo={item.senderId?.photoURL} className="size-8 text-sm" />)}
        <div className={cn('flex max-w-[80%] flex-col sm:max-w-[70%]', mine ? 'items-end' : 'items-start')}>
          {!grouped && <p className="mb-0.5 px-1 text-sm text-muted">{mine ? '' : `${item.senderId?.name ?? t`Former member`}, `}{formatTime(item.createdAt)}</p>}
          <p className={cn('max-w-full rounded-2xl px-3.5 py-2 break-words whitespace-pre-line', mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-track text-ink')}>{item.message}</p>
        </div>
      </div>
    </>
  );
}
