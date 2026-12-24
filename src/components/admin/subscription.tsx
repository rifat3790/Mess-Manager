'use client';

import { type FormEvent, useState } from 'react';
import { ArrowRight, CalendarClock, CalendarPlus, CalendarX2, CircleCheck, CircleSlash } from 'lucide-react';
import { changeSubscription } from '@/app/actions/subscriptionActions';
import { SubscriptionHistory } from '@/components/SubscriptionHistory';
import { Badge, Button, Chip, Field, Input, Modal, Notice, Segments, Select, Skeleton } from '@/components/ui';
import { useAct, useMessDetail } from '@/lib/data';
import { dayKey, formatDate, formatTime } from '@/lib/dates';
import { num, parseNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import { changeEnd, daysLeft, MAX_DAYS, MAX_MONTHS, subscriptionState, type SubscriptionChange, type SubscriptionState } from '@/lib/subscription';
import type { AdminMess } from '@/lib/types';
import { cn } from '@/lib/utils';
import { monthsText } from './shared';

export const daysText = (days: number) => t`${num(days)} days`;

const LOOK = {
  active: { tone: 'brand', icon: CircleCheck },
  ending: { tone: 'gold', icon: CalendarClock },
  ended: { tone: 'danger', icon: CalendarX2 },
  none: { tone: 'neutral', icon: CircleSlash },
} as const satisfies Record<SubscriptionState, object>;

/** Days left in a color that says whether anything has to be done. */
export function DaysBadge({ end, className }: { end: string | null; className?: string }) {
  const state = subscriptionState(end);
  const { tone, icon: Icon } = LOOK[state];
  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3.5" aria-hidden />
      {state === 'none' ? t`No subscription` : state === 'ended' ? t`Ended` : t`${num(daysLeft(end))} days left`}
    </Badge>
  );
}

export type Mode = 'add' | 'reduce' | 'until' | 'end';
type Unit = 'days' | 'months';
const QUICK: Record<'add' | 'reduce', [number, Unit][]> = {
  add: [[7, 'days'], [15, 'days'], [1, 'months'], [3, 'months'], [6, 'months'], [12, 'months']],
  reduce: [[1, 'days'], [3, 'days'], [7, 'days'], [15, 'days'], [30, 'days']],
};

/** Adds or takes away time. Shows the new end date before anything is saved. */
export function SubscriptionEditor({ mess, mode, onClose }: { mess: AdminMess | null; mode: Mode; onClose: () => void }) {
  return (
    <Modal open={!!mess} onClose={onClose} title={mess ? t`Subscription of ${mess.name}` : ''}>
      {mess && <Editor key={mess._id} mess={mess} start={mode} onClose={onClose} />}
    </Modal>
  );
}

function Editor({ mess, start, onClose }: { mess: AdminMess; start: Mode; onClose: () => void }) {
  const { data: detail } = useMessDetail(mess._id);
  const { act, busy } = useAct();
  const [mode, setMode] = useState(start);
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<Unit>(start === 'reduce' ? 'days' : 'months');
  const [day, setDay] = useState('');
  const [reason, setReason] = useState('');

  const end = mess.subscriptionExpiresAt;
  const left = daysLeft(end);
  const count = parseNumber(amount);
  const change: SubscriptionChange =
    mode === 'until' ? { type: 'until', day }
    : mode === 'end' ? { type: 'end' }
    : mode === 'reduce' ? { type: 'days', days: -count }
    : unit === 'months' ? { type: 'months', months: count } : { type: 'days', days: count };
  const next = changeEnd(end, change);
  const nextDays = next ? daysLeft(next) : 0;
  const shorter = !!next && left > 0 && next < new Date(end!);

  const pick = (value: Mode) => {
    setMode(value);
    setAmount('1');
    setUnit(value === 'reduce' ? 'days' : 'months');
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (next && (await act('subscription', () => changeSubscription(mess._id, change, reason), t`Subscription changed`))) onClose();
  };
  const problem =
    mode === 'until' ? (day ? t`Choose a day from today on.` : t`Choose the last day.`)
    : mode === 'reduce' ? t`Enter a whole number of days.`
    : unit === 'months' ? t`Enter 1 to ${num(MAX_MONTHS)} months.` : t`Enter 1 to ${num(MAX_DAYS)} days.`;

  return (
    <form onSubmit={submit} className="grid gap-5">
      <Segments
        label={t`What to change`} value={mode} onChange={pick}
        options={[
          { value: 'add', label: t`Add` },
          ...(left > 0 ? [{ value: 'reduce' as const, label: t`Reduce` }] : []),
          { value: 'until', label: t`Set date` },
          ...(left > 0 ? [{ value: 'end' as const, label: t`End now` }] : []),
        ]}
      />

      {(mode === 'add' || mode === 'reduce') && (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {QUICK[mode].filter(([value]) => mode === 'add' || value < left).map(([value, kind]) => (
              <Chip key={kind + value} selected={unit === kind && count === value} onClick={() => { setUnit(kind); setAmount(String(value)); }}>
                {kind === 'months' ? monthsText(value) : daysText(value)}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <Input aria-label={t`How much`} inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} />
            <Select aria-label={t`Unit`} value={unit} disabled={mode === 'reduce'} onChange={(event) => setUnit(event.target.value as Unit)}>
              <option value="days">{t`Days`}</option>
              <option value="months">{t`Months`}</option>
            </Select>
          </div>
        </div>
      )}
      {mode === 'until' && (
        <Field label={t`Last day`} hint={t`The whole of this day is included.`}><Input type="date" required min={dayKey()} value={day} onChange={(event) => setDay(event.target.value)} /></Field>
      )}

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-card border border-line bg-sunken p-4" aria-live="polite">
        <Side label={t`Now`} days={left} end={end} />
        <ArrowRight className="size-5 text-muted" aria-hidden />
        {next ? <Side label={t`After`} days={nextDays} end={next} tone={nextDays === 0 ? 'text-danger-700' : shorter ? 'text-gold-700' : 'text-brand-700'} /> : <p className="text-sm text-muted">{problem}</p>}
      </div>
      {next && nextDays === 0 && <Notice tone="danger" icon={CalendarX2} title={t`The subscription ends at once`}>{t`${num(mess.memberCount)} people can still see the accounts, but not add or change anything.`}</Notice>}

      <Field label={t`Reason (optional)`} hint={t`Kept in the history. The mess can see it.`}><Input maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
      <Button type="submit" variant={shorter ? 'danger' : 'primary'} icon={shorter ? CalendarX2 : CalendarPlus} disabled={!next} busy={busy === 'subscription'}>
        {nextDays === 0 && next ? t`End subscription` : mode === 'reduce' ? t`Reduce time` : mode === 'until' ? t`Save date` : t`Add time`}
      </Button>

      <section>
        <h3 className="mb-1 font-semibold text-ink">{t`History`}</h3>
        {detail ? <SubscriptionHistory rows={detail.history} /> : <Skeleton className="h-16" />}
      </section>
    </form>
  );
}

const Side = ({ label, days, end, tone = 'text-ink' }: { label: string; days: number; end: string | Date | null; tone?: string }) => (
  <div className="min-w-0">
    <p className="text-sm text-muted">{label}</p>
    <p className={cn('text-xl font-semibold tabular-nums', tone)}>{daysText(days)}</p>
    <p className="text-sm text-muted">{end ? `${formatDate(end)}, ${formatTime(end)}` : t`No subscription`}</p>
  </div>
);
