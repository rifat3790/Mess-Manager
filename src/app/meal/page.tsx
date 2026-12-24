'use client';

import { useState } from 'react';
import { RotateCcw, Save, UtensilsCrossed } from 'lucide-react';
import { addMeals } from '@/app/actions/recordActions';
import { Avatar, Button, Card, CardHeader, Chip, Denied, Empty, Field, Input, LoadError, PageHeader, PageSkeleton, Stepper } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, dayStart, formatLongDay } from '@/lib/dates';
import { bn, can, SLOTS } from '@/lib/format';
import type { SlotCounts } from '@/lib/types';

const NONE: SlotCounts = { breakfast: 0, lunch: 0, dinner: 0 };
const PRESETS: { label: string; counts: SlotCounts }[] = [
  { label: 'তিন বেলা (২.৫)', counts: { breakfast: 0.5, lunch: 1, dinner: 1 } },
  { label: 'দুপুর ও রাত (২)', counts: { breakfast: 0, lunch: 1, dinner: 1 } },
  { label: 'শুধু দুপুর (১)', counts: { breakfast: 0, lunch: 1, dinner: 0 } },
  { label: 'শুধু রাত (১)', counts: { breakfast: 0, lunch: 0, dinner: 1 } },
];
const total = (counts: SlotCounts) => counts.breakfast + counts.lunch + counts.dinner;

export default function MealPage() {
  const me = useMe();
  const { data, error, mutate } = useData('home');
  const { act, busy } = useAct();
  const [date, setDate] = useState(() => dayKey());
  const [counts, setCounts] = useState<Record<string, SlotCounts>>({});

  if (!can(me, 'canManageMeals')) return <Denied />;
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const members = data.report?.members ?? [];
  const of = (id: string) => counts[id] ?? NONE;
  const sum = members.reduce((all, member) => all + total(of(member._id)), 0);
  const people = members.filter((member) => total(of(member._id)) > 0).length;
  const setAll = (value: SlotCounts) => setCounts(Object.fromEntries(members.map((member) => [member._id, value])));

  const save = async () => {
    const entries = members.map((member) => ({ userId: member._id, ...of(member._id) })).filter((entry) => total(entry) > 0);
    if (await act('save', () => addMeals(date, entries), `${bn(entries.length)} জনের মিল সেভ হয়েছে`)) setCounts({});
  };

  return (
    <>
      <PageHeader title="মিল যোগ করুন" hint={data.report ? `${data.report.stats.monthName} মাসের হিসাবে যোগ হবে` : undefined} />
      {!data.report ? (
        <Card><Empty icon={UtensilsCrossed} title="কোনো চলমান মাস নেই">আগে নতুন মাস শুরু করুন।</Empty></Card>
      ) : (
        <div className="space-y-4">
          <Card order={0} className="grid gap-4 p-4 sm:p-5 md:grid-cols-[14rem_1fr] md:gap-8">
            <Field label="তারিখ" hint={date && formatLongDay(dayStart(date))}>
              <Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-[15px] font-medium text-ink">সবার জন্য একসাথে</p>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((preset) => (
                  <Chip key={preset.label} onClick={() => setAll(preset.counts)}>{preset.label}</Chip>
                ))}
                <Button variant="ghost" size="sm" icon={RotateCcw} disabled={sum === 0} onClick={() => setCounts({})}>শূন্য করুন</Button>
              </div>
            </div>
          </Card>

          <Card order={1}>
            <CardHeader title="সদস্য" hint="আগের মিলের সাথে এই সংখ্যাগুলো যোগ হবে।" />
            <ul className="divide-y divide-line">
              {members.map((member) => (
                <li key={member._id} className="grid items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5 lg:grid-cols-[1fr_auto]">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={member.name} />
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{member.name}</span>
                    <span className="font-semibold text-brand-700 lg:hidden">{bn(total(of(member._id)), 1)} মিল</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-5">
                    {SLOTS.map((slot) => (
                      <div key={slot.key} className="min-w-0 text-center sm:flex sm:items-center sm:gap-2">
                        <span className="block text-sm text-muted">{slot.label}</span>
                        <Stepper
                          className="max-sm:flex" label={`${member.name}, ${slot.label}`} value={of(member._id)[slot.key]}
                          onChange={(value) => setCounts((current) => ({ ...current, [member._id]: { ...of(member._id), [slot.key]: value } }))}
                        />
                      </div>
                    ))}
                    <span className="hidden w-20 text-right font-semibold text-brand-700 lg:block">{bn(total(of(member._id)), 1)} মিল</span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-4 rounded-card border border-line bg-surface/95 px-4 py-3 shadow-float backdrop-blur lg:bottom-4">
            <p>{bn(people)} জনের <b className="text-lg font-semibold text-ink">{bn(sum, 1)}</b> মিল</p>
            <Button icon={Save} busy={busy === 'save'} disabled={sum === 0 || !date} onClick={save}>মিল সেভ করুন</Button>
          </div>
        </div>
      )}
    </>
  );
}
