'use client';

import { useEffect, useState } from 'react';
import { type LucideIcon, Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, UsersRound } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { answer, type CallState, decline, hangUp, setSmall, toggleMute, useCall } from '@/lib/call';
import { useData } from '@/lib/data';
import { getLanguage, t } from '@/lib/i18n';
import type { Person } from '@/lib/types';
import { cn } from '@/lib/utils';

const two = (value: number) => value.toLocaleString(getLanguage() === 'bn' ? 'bn-BD' : 'en-GB', { minimumIntegerDigits: 2 });

function Timer({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [since]);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return <span className="tabular-nums">{seconds >= 3600 && `${two(Math.floor(seconds / 3600))}:`}{two(Math.floor((seconds % 3600) / 60))}:{two(seconds % 60)}</span>;
}

function status(state: CallState) {
  const { phase, note, since, linked, people, call } = state;
  if (phase === 'ended') return note;
  if (phase === 'incoming') return call?.isGroup ? t`Incoming group call` : t`Incoming audio call`;
  if (phase === 'outgoing') return t`Ringing`;
  if (phase === 'connecting' || !since) return t`Connecting`;
  if (people.length && !linked.length) return t`Connecting again`;
  return <Timer since={since} />;
}

/** The call on screen. It stays while the person opens other pages. */
export function CallPanel() {
  const me = useMe();
  const state = useCall();
  const { data: members } = useData(state.phase === 'idle' ? null : 'members');
  const { phase, call, people, speaking, linked, muted, small } = state;
  if (phase === 'idle') return null;

  const person = (id: string): Pick<Person, '_id' | 'name' | 'photoURL'> =>
    members?.find((member) => member._id === id) ?? (call?.caller._id === id ? call.caller : { _id: id, name: '' });
  const isGroup = call?.isGroup ?? state.room === 'group';
  const otherId = call ? (call.caller._id === me._id ? call.invited[0] : call.caller._id) : state.room;
  const other = isGroup ? null : person(otherId);
  const title = isGroup ? t`Group call` : (other?.name ?? '');
  const incoming = phase === 'incoming';
  const waiting = incoming || phase === 'outgoing';
  const MicIcon = muted ? MicOff : Mic;

  if (small && !incoming) {
    return (
      <div role="region" aria-label={t`Audio call`} className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-fit max-w-[calc(100vw-2rem)] animate-pop items-center gap-2 rounded-full bg-brand-950 p-1.5 pl-4 text-white shadow-float lg:bottom-6 print:hidden">
        <span className={cn('size-2.5 shrink-0 rounded-full', linked.length ? 'bg-brand-500' : 'animate-shimmer bg-gold-400')} aria-hidden />
        <span className="min-w-0 truncate font-medium">{title}</span><span className="shrink-0 text-white/75">{status(state)}</span>
        <Round icon={MicIcon} label={muted ? t`Turn the microphone on` : t`Mute`} onClick={toggleMute} active={muted} className="size-9" />
        <Round icon={Maximize2} label={t`Show the call`} onClick={() => setSmall(false)} className="size-9" />
        <Round icon={PhoneOff} label={t`End call`} onClick={() => hangUp()} tone="danger" className="size-9" />
      </div>
    );
  }

  return (
    <div
      role="dialog" aria-label={t`Audio call`}
      className="pb-safe pt-safe fixed inset-0 z-50 flex animate-pop flex-col bg-linear-to-b from-brand-900 to-brand-950 text-white sm:inset-auto sm:top-20 sm:right-6 sm:h-[30rem] sm:w-[22rem] sm:overflow-hidden sm:rounded-3xl sm:shadow-float print:hidden"
    >
      <div className="flex h-14 shrink-0 items-center justify-end px-3">
        {!incoming && phase !== 'ended' && <Round icon={Minimize2} label={t`Make smaller`} onClick={() => setSmall(true)} className="size-10 bg-transparent" />}
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        {isGroup && !waiting && people.length > 0 ? (
          <ul className="flex max-h-full flex-wrap content-center justify-center gap-5 overflow-y-auto py-2">
            {[...people, me._id].map((id) => {
              const mine = id === me._id;
              const { name, photoURL } = mine ? me : person(id);
              const off = !mine && !linked.includes(id);
              return (
                <li key={id} className="w-20 animate-pop">
                  <Avatar name={name} photo={photoURL} className={cn('size-16 text-2xl ring-4 ring-transparent transition', speaking.includes(id) && 'ring-brand-500', off && 'opacity-50')} />
                  <p className="mt-1.5 truncate text-sm">{mine ? t`You` : name}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <span className={cn('relative flex rounded-full', waiting && 'call-waves')}>
            {isGroup ? (
              <span className="relative flex size-28 items-center justify-center rounded-full bg-brand-600"><UsersRound className="size-12" aria-hidden /></span>
            ) : (
              <Avatar name={other?.name} photo={other?.photoURL} className={cn('relative size-28 text-4xl ring-4 ring-transparent transition duration-200', speaking.length > 0 && 'ring-brand-500')} />
            )}
          </span>
        )}
        <div className="min-w-0 max-w-full">
          <p className="truncate text-2xl font-semibold">{title}</p>
          <p role="status" className="mt-1 text-white/75">{isGroup && incoming ? t`${call?.caller.name ?? ''} is calling everyone` : status(state)}</p>
        </div>
      </div>
      <div className="flex shrink-0 justify-center gap-6 px-6 pt-4 pb-10 sm:pb-8">
        {incoming ? (
          <>
            <Labeled text={t`Decline`}><Round icon={PhoneOff} label={t`Decline`} onClick={decline} tone="danger" /></Labeled>
            <Labeled text={t`Answer`}><Round icon={Phone} label={t`Answer`} onClick={() => answer()} tone="good" className="ring-bell" /></Labeled>
          </>
        ) : phase === 'ended' ? (
          <div className="h-16" />
        ) : (
          <>
            <Labeled text={muted ? t`Muted` : t`Mute`}><Round icon={MicIcon} label={muted ? t`Turn the microphone on` : t`Mute`} onClick={toggleMute} active={muted} /></Labeled>
            <Labeled text={t`End`}><Round icon={PhoneOff} label={t`End call`} onClick={() => hangUp()} tone="danger" /></Labeled>
          </>
        )}
      </div>
    </div>
  );
}

const Labeled = ({ text, children }: { text: string; children: React.ReactNode }) => (
  <div className="flex w-20 flex-col items-center gap-2 text-sm text-white/80">{children}<span aria-hidden>{text}</span></div>
);

function Round({ icon: Icon, label, onClick, tone, active, className }: { icon: LucideIcon; label: string; onClick: () => void; tone?: 'danger' | 'good'; active?: boolean; className?: string }) {
  return (
    <button
      type="button" aria-label={label} title={label} aria-pressed={active} onClick={onClick}
      className={cn(
        'flex size-16 shrink-0 items-center justify-center rounded-full transition duration-150 active:scale-90',
        tone === 'danger' ? 'bg-danger-500 hover:brightness-110' : tone === 'good' ? 'bg-brand-500 hover:brightness-110' : active ? 'bg-white text-brand-950' : 'bg-white/12 hover:bg-white/20',
        className,
      )}
    >
      <Icon className="size-[38%] min-h-4 min-w-4" aria-hidden />
    </button>
  );
}
