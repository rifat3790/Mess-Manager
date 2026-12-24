'use client';

import { useState } from 'react';
import { AlarmClock, Check, Clock, X } from 'lucide-react';
import { answerMealRequest, requestMeals } from '@/app/actions/mealRequestActions';
import { setMyMeals } from '@/app/actions/recordActions';
import { Avatar, Button, Card, CardHeader, IconButton, Segments, Stepper } from '@/components/ui';
import { instant, useAct } from '@/lib/data';
import { dayStart, formatClock, formatDay, formatLongDay, isPast } from '@/lib/dates';
import { num, SLOTS } from '@/lib/format';
import type { DayMeals, Home, MealRequest, SlotCounts } from '@/lib/types';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type When = 'today' | 'tomorrow';
const NONE: SlotCounts = { breakfast: 0, lunch: 0, dinner: 0 };
const sum = (counts: SlotCounts) => counts.breakfast + counts.lunch + counts.dinner;
const describe = (counts: SlotCounts) =>
  SLOTS.filter((slot) => counts[slot.key] > 0).map((slot) => `${slot.label} ${num(counts[slot.key], 1)}`).join(', ') || t`No meals`;

/** Members ask for meals. Someone who manages meals sets their own directly. */
export function MealPlanner({ meals, direct, cutoff }: { meals: Home['myMeals']; direct: boolean; cutoff: string }) {
  const [when, setWhen] = useState<When>('today');
  const [draft, setDraft] = useState<Partial<Record<When, SlotCounts>>>({});
  const { act, busy } = useAct();
  const day: DayMeals = meals[when];
  const start = direct ? day.meals : (day.pending ?? NONE);
  const counts = draft[when] ?? start;
  const closed = !direct && when === 'today' && isPast(cutoff);
  const changed = SLOTS.some((slot) => counts[slot.key] !== start[slot.key]);

  const save = async () => {
    const done = direct ? t`Your meals are saved` : t`Request sent`;
    const saved = await act('save', () => (direct ? setMyMeals(when, counts) : requestMeals(when, counts)), done);
    if (saved) setDraft((current) => ({ ...current, [when]: undefined }));
  };

  return (
    <Card order={2} className="flex flex-col">
      <CardHeader title={t`My meals`} hint={formatLongDay(dayStart(day.day))}>
        <Segments
          label={t`Day`} value={when} onChange={setWhen}
          options={[{ value: 'today', label: t`Today` }, { value: 'tomorrow', label: t`Tomorrow` }]}
        />
      </CardHeader>
      <div className="flex-1 px-4 sm:px-5">
        {!direct && (
          <p className="pb-1">
            {t`Already booked:`}{' '}<span className="font-medium text-ink">{describe(day.meals)}</span>
          </p>
        )}
        {!direct && cutoff && when === 'today' && (
          <p className={cn('flex items-center gap-1.5 pb-1 text-[15px]', closed ? 'text-danger-700' : 'text-muted')}>
            <AlarmClock className="size-4" aria-hidden />
            {closed ? t`Requests for today closed at ${formatClock(cutoff)}` : t`Requests for today close at ${formatClock(cutoff)}`}
          </p>
        )}
        <div className="divide-y divide-line">
          {SLOTS.map((slot) => (
            <div key={slot.key} className="flex items-center justify-between py-2.5">
              <span className="font-medium text-ink">{slot.label}</span>
              <Stepper
                label={slot.label} value={counts[slot.key]}
                onChange={(value) => setDraft((current) => ({ ...current, [when]: { ...counts, [slot.key]: value } }))}
              />
            </div>
          ))}
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <p className="flex items-center gap-1.5 text-[15px]">
          {!direct && day.pending && !changed ? (
            <><Clock className="size-4 text-gold-700" aria-hidden />{' '}{t`Waiting for approval`}</>
          ) : (
            <>{direct ? t`Total` : t`Extra`} <b className="font-semibold text-ink">{t`${num(sum(counts), 1)} meals`}</b></>
          )}
        </p>
        <Button size="sm" busy={busy === 'save'} disabled={closed || !changed || (!direct && sum(counts) === 0)} onClick={save}>
          {direct ? t`Save` : day.pending ? t`Change request` : t`Send request`}
        </Button>
      </footer>
    </Card>
  );
}

const without = (id: string) => instant('home', (home) => ({ ...home, mealRequests: home.mealRequests.filter((item) => item._id !== id) }));

export function MealRequests({ requests }: { requests: MealRequest[] }) {
  const { act, busy } = useAct();
  if (!requests.length) return null;
  return (
    <Card order={1} className="border-gold-400/50">
      <CardHeader title={t`Meal requests (${num(requests.length)})`} hint={t`Approved meals are added to the accounts.`} />
      <ul className="divide-y divide-line">
        {requests.map((request) => (
          <li key={request._id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <Avatar name={request.userId?.name} photo={request.userId?.photoURL} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{request.userId?.name ?? t`Former member`}</p>
              <p className="text-sm text-muted">{formatDay(request.date)}: {describe(request)}</p>
            </div>
            <IconButton icon={X} label={t`Reject`} danger busy={busy === `no${request._id}`} onClick={() => act(`no${request._id}`, () => answerMealRequest(request._id, false), t`Request rejected`, without(request._id))} />
            <Button size="sm" icon={Check} busy={busy === `yes${request._id}`} onClick={() => act(`yes${request._id}`, () => answerMealRequest(request._id, true), t`Meals added to the account`, without(request._id))}>
              {t`Approve`}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
