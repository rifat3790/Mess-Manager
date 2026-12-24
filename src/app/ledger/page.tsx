'use client';

import { type FormEvent, useMemo, useState } from 'react';
import { BookOpenText, PencilLine, Receipt, Trash2, UtensilsCrossed, Wallet } from 'lucide-react';
import { deleteRecord, updateDeposit, updateExpense, updateMeal } from '@/app/actions/recordActions';
import {
  Badge, Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader, PageSkeleton, SearchInput,
  Segments, Stepper,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatDate, formatLongDay } from '@/lib/dates';
import { bn, can, EXPENSE_LABEL, EXPENSE_TONE, money, parseNumber, SLOTS } from '@/lib/format';
import type { LedgerEntry, SlotCounts } from '@/lib/types';

const PAGE = 60;
const KINDS = {
  meal: { icon: UtensilsCrossed, permission: 'canManageMeals', label: 'মিল' },
  deposit: { icon: Wallet, permission: 'canManageDeposits', label: 'জমা' },
  expense: { icon: Receipt, permission: 'canManageExpenses', label: 'খরচ' },
} as const;
type Filter = 'all' | LedgerEntry['kind'];
interface Draft {
  entry: LedgerEntry;
  amount: string;
  description: string;
  slots: SlotCounts;
}

const amountOf = (entry: LedgerEntry) => (entry.kind === 'meal' ? `${bn(entry.amount, 1)} মিল` : money(entry.amount));
const slotsOf = (entry: LedgerEntry): SlotCounts => {
  const slots = entry.slots ?? { breakfast: 0, lunch: 0, dinner: 0 };
  // Old entries kept only the total.
  return slots.breakfast + slots.lunch + slots.dinner > 0 ? slots : { breakfast: 0, lunch: entry.amount, dinner: 0 };
};

export default function LedgerPage() {
  const me = useMe();
  const { data, error, mutate } = useData('ledger', 30_000);
  const { act, busy } = useAct();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  const matches = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data ?? []).filter(
      (entry) => (filter === 'all' || entry.kind === filter) && (!term || `${entry.memberName} ${entry.description}`.toLowerCase().includes(term)),
    );
  }, [data, filter, search]);

  const days = useMemo(() => {
    const groups = new Map<string, LedgerEntry[]>();
    for (const entry of matches.slice(0, limit)) {
      const key = dayKey(entry.date);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
    return [...groups.values()];
  }, [matches, limit]);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const count = (kind: LedgerEntry['kind']) => data.filter((entry) => entry.kind === kind).length;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const { entry, amount, description, slots } = draft;
    const work = {
      meal: () => updateMeal(entry._id, slots),
      deposit: () => updateDeposit(entry._id, parseNumber(amount)),
      expense: () => updateExpense(entry._id, parseNumber(amount), description),
    }[entry.kind];
    if (await act('save', work, 'এন্ট্রি বদলানো হয়েছে')) setDraft(null);
  };
  const askDelete = (entry: LedgerEntry) =>
    setConfirm({
      title: `${KINDS[entry.kind].label} মুছবেন?`, message: `${entry.memberName}, ${formatDate(entry.date)}, ${amountOf(entry)}। সবার হিসাব নতুন করে বের হবে।`,
      action: 'মুছে ফেলুন', run: () => act('delete', () => deleteRecord(entry.kind, entry._id), 'এন্ট্রি মুছে গেছে'),
    });

  return (
    <>
      <PageHeader title="খতিয়ান" hint="চলমান মাসের প্রতিটি মিল, জমা আর খরচ" />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segments
          label="কী দেখবেন" value={filter} onChange={(value) => { setFilter(value); setLimit(PAGE); }}
          options={[
            { value: 'all', label: `সব ${bn(data.length)}` }, { value: 'meal', label: `মিল ${bn(count('meal'))}` },
            { value: 'deposit', label: `জমা ${bn(count('deposit'))}` }, { value: 'expense', label: `খরচ ${bn(count('expense'))}` },
          ]}
        />
        <SearchInput placeholder="নাম বা বিবরণ খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} className="md:w-72" />
      </div>

      {days.length === 0 && (
        <Card><Empty icon={BookOpenText} title={data.length ? 'কিছু মেলেনি' : 'এখনো কোনো এন্ট্রি নেই'}>{data.length ? 'অন্য নাম বা ধরন দিয়ে দেখুন।' : undefined}</Empty></Card>
      )}
      <div className="space-y-4">
        {days.map((entries, index) => (
          <section key={entries[0].date} style={{ '--i': Math.min(index, 6) } as React.CSSProperties} className="rise">
            <h2 className="mb-1.5 px-1 text-[15px] font-medium text-muted">{formatLongDay(entries[0].date)}</h2>
            <Card>
              <ul className="divide-y divide-line">
                {entries.map((entry) => {
                  const { icon: Icon, permission } = KINDS[entry.kind];
                  return (
                    <li key={entry._id} className="flex items-center gap-3 py-2.5 pr-2 pl-4 sm:pl-5">
                      <Icon className="size-[18px] shrink-0 text-brand-600" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-ink">{entry.kind === 'expense' ? entry.description : entry.memberName}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                          {entry.expenseType && <Badge tone={EXPENSE_TONE[entry.expenseType]}>{EXPENSE_LABEL[entry.expenseType]}</Badge>}
                          {entry.kind === 'expense' ? entry.expenseType === 'Single' && entry.memberName : entry.kind === 'meal'
                            ? SLOTS.filter((slot) => slotsOf(entry)[slot.key] > 0).map((slot) => `${slot.label} ${bn(slotsOf(entry)[slot.key], 1)}`).join(', ')
                            : entry.description}
                        </p>
                      </div>
                      <span className="mr-2 font-semibold text-ink tabular-nums">{amountOf(entry)}</span>
                      {can(me, permission) && (
                        <div className="-ml-2 flex">
                          <IconButton icon={PencilLine} label="বদলান" className="size-9" onClick={() => setDraft({ entry, amount: String(entry.amount), description: entry.description, slots: slotsOf(entry) })} />
                          <IconButton icon={Trash2} label="মুছুন" danger className="size-9" onClick={() => askDelete(entry)} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        ))}
      </div>
      {matches.length > limit && <Button variant="secondary" className="mx-auto mt-5 flex" onClick={() => setLimit(limit + PAGE)}>আরও দেখুন ({bn(matches.length - limit)})</Button>}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft ? `${KINDS[draft.entry.kind].label} বদলান` : ''}>
        {draft && (
          <form onSubmit={save} className="grid gap-4">
            <p>{draft.entry.memberName}, {formatDate(draft.entry.date)}</p>
            {draft.entry.kind === 'meal' ? (
              SLOTS.map((slot) => (
                <div key={slot.key} className="flex items-center justify-between">
                  <span className="font-medium text-ink">{slot.label}</span>
                  <Stepper label={slot.label} value={draft.slots[slot.key]} onChange={(value) => setDraft({ ...draft, slots: { ...draft.slots, [slot.key]: value } })} />
                </div>
              ))
            ) : (
              <Field label="কত টাকা"><Input required value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} /></Field>
            )}
            {draft.entry.kind === 'expense' && (
              <Field label="কিসের খরচ"><Input required maxLength={200} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></Field>
            )}
            <Button type="submit" busy={busy === 'save'}>সেভ করুন</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
