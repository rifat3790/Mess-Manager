'use client';

import { useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { answerMealRequest, requestMeals } from '@/app/actions/mealRequestActions';
import { setMyMeals } from '@/app/actions/recordActions';
import { Avatar, Button, Card, CardHeader, IconButton, Segments, Stepper } from '@/components/ui';
import { useAct } from '@/lib/data';
import { dayStart, formatDay, formatLongDay } from '@/lib/dates';
import { bn, SLOTS } from '@/lib/format';
import type { DayMeals, Home, MealRequest, SlotCounts } from '@/lib/types';

type When = 'today' | 'tomorrow';
const NONE: SlotCounts = { breakfast: 0, lunch: 0, dinner: 0 };
const sum = (counts: SlotCounts) => counts.breakfast + counts.lunch + counts.dinner;
const describe = (counts: SlotCounts) =>
  SLOTS.filter((slot) => counts[slot.key] > 0).map((slot) => `${slot.label} ${bn(counts[slot.key], 1)}`).join(', ') || 'কোনো মিল নেই';

/** Members ask for meals. Someone who manages meals sets their own directly. */
export function MealPlanner({ meals, direct }: { meals: Home['myMeals']; direct: boolean }) {
  const [when, setWhen] = useState<When>('today');
  const [draft, setDraft] = useState<Partial<Record<When, SlotCounts>>>({});
  const { act, busy } = useAct();
  const day: DayMeals = meals[when];
  const start = direct ? day.meals : (day.pending ?? NONE);
  const counts = draft[when] ?? start;
  const changed = SLOTS.some((slot) => counts[slot.key] !== start[slot.key]);

  const save = async () => {
    const done = direct ? 'আপনার মিল সেভ হয়েছে' : 'অনুরোধ পাঠানো হয়েছে';
    const saved = await act('save', () => (direct ? setMyMeals(when, counts) : requestMeals(when, counts)), done);
    if (saved) setDraft((current) => ({ ...current, [when]: undefined }));
  };

  return (
    <Card order={2} className="flex flex-col">
      <CardHeader title="আমার মিল" hint={formatLongDay(dayStart(day.day))}>
        <Segments
          label="দিন" value={when} onChange={setWhen}
          options={[{ value: 'today', label: 'আজ' }, { value: 'tomorrow', label: 'আগামীকাল' }]}
        />
      </CardHeader>
      <div className="flex-1 px-4 sm:px-5">
        {!direct && (
          <p className="pb-1">
            এখন আছে: <span className="font-medium text-ink">{describe(day.meals)}</span>
          </p>
        )}
        <div className="divide-y divide-line">
          {SLOTS.map((slot) => (
            <div key={slot.key} className="flex items-center justify-between py-2.5">
              <span className="font-medium text-ink">{slot.label}</span>
              <Stepper
                label={`${slot.label}ের মিল`} value={counts[slot.key]}
                onChange={(value) => setDraft((current) => ({ ...current, [when]: { ...counts, [slot.key]: value } }))}
              />
            </div>
          ))}
        </div>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
        <p className="flex items-center gap-1.5 text-[15px]">
          {!direct && day.pending && !changed ? (
            <><Clock className="size-4 text-gold-700" aria-hidden /> মঞ্জুরের অপেক্ষায়</>
          ) : (
            <>{direct ? 'মোট' : 'আরও লাগবে'} <b className="font-semibold text-ink">{bn(sum(counts), 1)}</b> মিল</>
          )}
        </p>
        <Button size="sm" busy={busy === 'save'} disabled={!changed || (!direct && sum(counts) === 0)} onClick={save}>
          {direct ? 'সেভ করুন' : day.pending ? 'অনুরোধ বদলান' : 'অনুরোধ পাঠান'}
        </Button>
      </footer>
    </Card>
  );
}

export function MealRequests({ requests }: { requests: MealRequest[] }) {
  const { act, busy } = useAct();
  if (!requests.length) return null;
  return (
    <Card order={1} className="border-gold-400/50">
      <CardHeader title={`মিলের অনুরোধ (${bn(requests.length)})`} hint="মঞ্জুর করলে মিলগুলো হিসাবে যোগ হবে।" />
      <ul className="divide-y divide-line">
        {requests.map((request) => (
          <li key={request._id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <Avatar name={request.userId?.name} photo={request.userId?.photoURL} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{request.userId?.name ?? 'সাবেক সদস্য'}</p>
              <p className="text-sm text-muted">{formatDay(request.date)}: {describe(request)}</p>
            </div>
            <IconButton icon={X} label="বাতিল" danger busy={busy === `no${request._id}`} onClick={() => act(`no${request._id}`, () => answerMealRequest(request._id, false), 'অনুরোধ বাতিল হয়েছে')} />
            <Button size="sm" icon={Check} busy={busy === `yes${request._id}`} onClick={() => act(`yes${request._id}`, () => answerMealRequest(request._id, true), 'মিল যোগ হয়েছে')}>
              মঞ্জুর
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
