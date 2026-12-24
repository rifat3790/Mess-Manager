'use client';

import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, Check, CheckCheck, Clock3, Copy, CornerUpLeft, MessagesSquare, Phone, PhoneMissed, RotateCw, SendHorizontal, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Avatar, Empty, IconButton } from '@/components/ui';
import { dayKey, formatLongDay, formatTime } from '@/lib/dates';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Outgoing } from '@/lib/messages';
import { cn } from '@/lib/utils';

export interface Line {
  /** Stays the same from the moment of sending, so nothing jumps when the server confirms. */
  key: string;
  _id?: string;
  text: string;
  mine: boolean;
  name: string;
  photo?: string;
  at: string;
  state?: 'sending' | 'failed' | 'sent' | 'read';
  replyTo?: Outgoing['replyTo'];
  call?: { answered: boolean; seconds: number };
  deleted?: boolean;
}

interface Props {
  /** Names the conversation. A change starts at the newest message again. */
  id: string;
  lines: Line[];
  onSend: (text: string, replyTo?: Outgoing['replyTo']) => void;
  onRetry: (key: string) => void;
  onDiscard: (key: string) => void;
  onDelete?: (id: string) => void;
  onTyping?: () => void;
  loadOlder?: () => Promise<unknown>;
  canReply?: boolean;
  showNames?: boolean;
  typing?: string;
  empty?: ReactNode;
}

const NEAR_END = 90;
const TYPING_EVERY_MS = 3000;
const GROUP_MS = 300_000;
const MAX_LENGTH = 2000;

export const outgoingLine = (item: Outgoing, name: string): Line => ({
  key: item.clientId, text: item.text, mine: true, name, at: item.createdAt, state: item.failed ? 'failed' : 'sending', replyTo: item.replyTo,
});

export function duration(seconds: number) {
  if (seconds < 60) return t`${num(seconds)} sec`;
  return t`${num(Math.round(seconds / 60))} min`;
}

export function callText(call: NonNullable<Line['call']>) {
  return call.answered ? t`Audio call, ${duration(call.seconds)}` : t`Missed audio call`;
}

export function Conversation({ id, lines, onSend, onRetry, onDiscard, onDelete, onTyping, loadOlder, canReply, showNames, typing, empty }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const loading = useRef(false);
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [replyTo, setReplyTo] = useState<Outgoing['replyTo']>();
  const last = lines.at(-1);
  const lastKey = last?.key;
  const lastMine = last?.mine;
  const [shown, setShown] = useState({ id, lastKey });

  // Count what arrives while the person reads older messages.
  if (shown.id !== id || shown.lastKey !== lastKey) {
    setShown({ id, lastKey });
    if (shown.id !== id) {
      setReplyTo(undefined);
      setUnseen(0);
      setAway(false);
    } else if (away && !lastMine) setUnseen(unseen + 1);
  }

  const toEnd = (smooth = false) => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });

  useLayoutEffect(() => {
    atEnd.current = true;
    toEnd();
  }, [id]);
  useLayoutEffect(() => {
    if (lastMine) atEnd.current = true;
    if (atEnd.current) toEnd();
  }, [lastKey, lastMine, typing]);
  // The newest message stays in view when a line grows, the keyboard opens or the window changes.
  useEffect(() => {
    const observer = new ResizeObserver(() => atEnd.current && toEnd());
    observer.observe(scroller.current!);
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, []);

  const onScroll = async () => {
    const box = scroller.current!;
    atEnd.current = box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END;
    setAway(!atEnd.current);
    if (atEnd.current) setUnseen(0);
    if (box.scrollTop > 120 || !loadOlder || loading.current || atEnd.current) return;
    loading.current = true;
    const { scrollHeight, scrollTop } = box;
    await loadOlder();
    // Stay on the same message after the older ones are put above it.
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight - scrollHeight + scrollTop;
      loading.current = false;
    });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={scroller} onScroll={onScroll} role="log" aria-live="polite" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 [overflow-anchor:none]">
        <div ref={content} className="flex min-h-full flex-col justify-end py-3">
          {lines.length === 0 && <div className="my-auto">{empty ?? <Empty icon={MessagesSquare} title={t`No messages yet`}>{t`Send the first one.`}</Empty>}</div>}
          {lines.map((line, index) => (
            <Row
              key={line.key} line={line} previous={lines[index - 1]} next={lines[index + 1]} showName={showNames}
              onReply={canReply && line._id ? () => setReplyTo({ _id: line._id!, name: line.name, text: line.text }) : undefined}
              onDelete={onDelete && line.mine && line._id ? () => onDelete(line._id!) : undefined}
              onRetry={() => onRetry(line.key)} onDiscard={() => onDiscard(line.key)}
            />
          ))}
          {typing && (
            <p className="mt-2 flex animate-enter items-center gap-2 text-sm text-muted">
              <span className="typing flex gap-1 rounded-full bg-track px-3 py-2.5" aria-hidden><i /><i /><i /></span>{t`${typing} is typing`}
            </p>
          )}
        </div>
      </div>
      {away && (
        <button
          type="button" onClick={() => toEnd(true)} aria-label={t`Go to the newest message`}
          className="absolute right-4 bottom-20 flex h-10 min-w-10 animate-pop items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-sm font-medium text-ink shadow-float transition active:scale-95"
        >
          <ArrowDown className="size-[18px]" aria-hidden />{unseen > 0 && t`${num(unseen)} new`}
        </button>
      )}
      <Composer key={id} replyTo={replyTo} onCancelReply={() => setReplyTo(undefined)} onTyping={onTyping} onSend={(text) => { onSend(text, replyTo); setReplyTo(undefined); }} />
    </div>
  );
}


function Composer({ replyTo, onCancelReply, onSend, onTyping }: { replyTo: Outgoing['replyTo']; onCancelReply: () => void; onSend: (text: string) => void; onTyping?: () => void }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const told = useRef(0);
  const ready = text.trim().length > 0;

  useLayoutEffect(() => {
    const box = field.current!;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight + 2, 140)}px`;
  }, [text]);
  useEffect(() => {
    if (replyTo) field.current?.focus();
  }, [replyTo]);

  const send = () => {
    if (!ready) return;
    onSend(text.trim());
    setText('');
    told.current = 0;
    field.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // While a Bangla keyboard is still putting a letter together, Enter belongs to the keyboard.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
  const type = (value: string) => {
    setText(value);
    if (!onTyping || !value.trim() || Date.now() - told.current < TYPING_EVERY_MS) return;
    told.current = Date.now();
    onTyping();
  };

  return (
    <div className="shrink-0 border-t border-line p-2.5 sm:p-3">
      {replyTo && (
        <div className="mb-2 flex animate-enter items-center gap-2 rounded-control bg-sunken py-1 pr-1 pl-3">
          <CornerUpLeft className="size-4 shrink-0 text-brand-600" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-sm"><b className="font-medium text-ink">{replyTo.name}</b> {replyTo.text}</p>
          <IconButton icon={X} label={t`Cancel reply`} onClick={onCancelReply} className="size-8" />
        </div>
      )}
      <form onSubmit={(event) => { event.preventDefault(); send(); }} className="flex items-end gap-2">
        <textarea
          ref={field} rows={1} value={text} maxLength={MAX_LENGTH} onChange={(event) => type(event.target.value)} onKeyDown={onKeyDown}
          placeholder={t`Write a message`} aria-label={t`Write a message`} autoComplete="off" enterKeyHint="send"
          className="min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] border border-line bg-sunken px-4 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:bg-surface"
        />
        <button
          type="submit" aria-label={t`Send`} title={t`Send`} disabled={!ready}
          // The keyboard on a phone stays open.
          onPointerDown={(event) => event.preventDefault()}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition duration-150 hover:bg-brand-hover active:scale-90 disabled:bg-track disabled:text-muted"
        >
          <SendHorizontal className="size-5" aria-hidden />
        </button>
      </form>
    </div>
  );
}

const together = (one: Line | undefined, two: Line | undefined) =>
  !!one && !!two && !one.call && !two.call && one.mine === two.mine && one.name === two.name && dayKey(one.at) === dayKey(two.at) &&
  Math.abs(new Date(two.at).getTime() - new Date(one.at).getTime()) < GROUP_MS;

const LINK = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]}'"])/g;
const withLinks = (text: string) =>
  text.split(LINK).map((part, index) =>
    index % 2 ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{part}</a> : part,
  );

const STATE_ICON = { sending: Clock3, sent: Check, read: CheckCheck };
const stateLabel = { sending: () => t`Sending`, sent: () => t`Sent`, read: () => t`Read` };

interface RowProps { line: Line; previous?: Line; next?: Line; showName?: boolean; onReply?: () => void; onDelete?: () => void; onRetry: () => void; onDiscard: () => void }

function Row({ line, previous, next, showName, onReply, onDelete, onRetry, onDiscard }: RowProps) {
  const { mine, state } = line;
  const newDay = !previous || dayKey(previous.at) !== dayKey(line.at);
  const first = !together(previous, line);
  const final = !together(line, next);
  const day = newDay && (
    <p className="py-3 text-center"><span className="rounded-full bg-sunken px-3 py-1 text-sm text-muted">{dayKey(line.at) === dayKey() ? t`Today` : formatLongDay(line.at)}</span></p>
  );
  if (line.call) {
    const Icon = line.call.answered ? Phone : PhoneMissed;
    return (
      <>
        {day}
        <p className="my-2 flex items-center justify-center gap-2 text-sm text-muted">
          <Icon className={cn('size-4', line.call.answered ? 'text-brand-600' : 'text-danger-500')} aria-hidden />
          {showName && `${line.name}: `}{callText(line.call)}, {formatTime(line.at)}
        </p>
      </>
    );
  }
  const Mark = state && state !== 'failed' ? STATE_ICON[state] : null;
  const copy = () => navigator.clipboard.writeText(line.text).then(() => toast.success(t`Copied`), () => toast.error(t`Could not copy`));
  return (
    <>
      {day}
      <div className={cn('group/line flex items-end gap-2', first ? 'mt-3' : 'mt-0.5', mine && 'flex-row-reverse', state === 'sending' && 'animate-enter')}>
        {!mine && (final ? <Avatar name={line.name} photo={line.photo} className="size-8 text-sm" /> : <span className="w-8 shrink-0" />)}
        <div className={cn('flex max-w-[78%] min-w-0 flex-col sm:max-w-[68%]', mine ? 'items-end' : 'items-start')}>
          {showName && first && !mine && <p className="mb-0.5 px-1 text-sm font-medium text-muted">{line.name}</p>}
          <div
            // Touching a message on a phone shows its buttons.
            tabIndex={line.deleted ? undefined : 0}
            className={cn(
              'max-w-full rounded-2xl px-3.5 py-2 outline-none', mine ? 'bg-brand-600 text-white' : 'bg-track text-ink',
              mine ? (final ? 'rounded-br-md' : 'rounded-r-md') : final ? 'rounded-bl-md' : 'rounded-l-md',
              line.deleted && 'border border-line bg-transparent text-muted italic', state === 'failed' && 'bg-danger-500',
            )}
          >
            {line.replyTo && !line.deleted && (
              <p className={cn('mb-1.5 border-l-2 py-0.5 pl-2.5 text-sm', mine ? 'border-white/60 text-white/85' : 'border-brand-500 text-muted')}>
                <b className="block font-medium">{line.replyTo.name}</b>
                <span className="line-clamp-2 break-words">{line.replyTo.text || t`This message was deleted`}</span>
              </p>
            )}
            <p className="break-words whitespace-pre-line">{line.deleted ? t`This message was deleted` : withLinks(line.text)}</p>
          </div>
          {state === 'failed' ? (
            <p className="mt-0.5 flex items-center gap-3 px-1 text-sm text-danger-700">
              {t`Not sent`}
              <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 py-1 font-medium underline"><RotateCw className="size-3.5" aria-hidden />{t`Try again`}</button>
              <button type="button" onClick={onDiscard} className="py-1 underline">{t`Remove`}</button>
            </p>
          ) : (
            (final || state === 'sending') && (
              <p className="mt-0.5 flex items-center gap-1 px-1 text-[13px] text-muted">
                {formatTime(line.at)}
                {Mark && !line.deleted && <Mark role="img" aria-label={stateLabel[state as 'sent']()} className={cn('size-3.5', state === 'read' && 'text-info-500')} />}
              </p>
            )
          )}
        </div>
        {!line.deleted && state !== 'failed' && state !== 'sending' && (
          <div className="mb-1 flex self-center opacity-0 transition-opacity group-focus-within/line:opacity-100 group-hover/line:opacity-100 pointer-coarse:hidden pointer-coarse:group-focus-within/line:flex">
            {onReply && <IconButton icon={CornerUpLeft} label={t`Reply`} onClick={onReply} className="size-8" />}
            <IconButton icon={Copy} label={t`Copy`} onClick={copy} className="size-8" />
            {onDelete && <IconButton icon={Trash2} label={t`Delete for everyone`} danger onClick={onDelete} className="size-8" />}
          </div>
        )}
      </div>
    </>
  );
}
