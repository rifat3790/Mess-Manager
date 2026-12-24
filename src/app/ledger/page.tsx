'use client';

import { type FormEvent, useMemo, useState } from 'react';
import { BookOpenText, Download, PencilLine, Receipt, Trash2, UtensilsCrossed, Wallet } from 'lucide-react';
import { deleteRecord, updateDeposit, updateExpense, updateMeal } from '@/app/actions/recordActions';
import {
  Badge, Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader, PageSkeleton, SearchInput,
  Segments, Stepper,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { downloadCsv } from '@/lib/csv';
import { instant, useAct, useData } from '@/lib/data';
import { dayKey, formatDate, formatLongDay } from '@/lib/dates';
import { num, can, EXPENSE_LABEL, EXPENSE_TONE, money, parseNumber, SLOTS } from '@/lib/format';
import type { LedgerEntry, SlotCounts } from '@/lib/types';
import { t } from '@/lib/i18n';

const PAGE = 60;
const KINDS = {
  meal: { icon: UtensilsCrossed, permission: 'canManageMeals', get label() { return t`Meals`; } },
  deposit: { icon: Wallet, permission: 'canManageDeposits', get label() { return t`Deposits`; } },
  expense: { icon: Receipt, permission: 'canManageExpenses', get label() { return t`Expenses`; } },
} as const;
type Filter = 'all' | LedgerEntry['kind'];
interface Draft {
  entry: LedgerEntry;
  amount: string;
  description: string;
  slots: SlotCounts;
}

/** Words from the server, such as 'Daily meals', in the user's language. */
const nameOf = (entry: LedgerEntry) => t(entry.memberName);
const noteOf = (entry: LedgerEntry) => (entry.kind === 'expense' ? entry.description : t(entry.description));
const amountOf = (entry: LedgerEntry) => (entry.kind === 'meal' ? t`${num(entry.amount, 1)} meals` : money(entry.amount));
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
    if (await act('save', work, t`Entry changed`)) setDraft(null);
  };
  const exportRows = () =>
    downloadCsv(`ledger-${dayKey()}`, [
      [t`Date`, t`Type`, t`Name`, t`Description`, t`Meals`, t`Taka`],
      ...matches.map((entry) => [dayKey(entry.date), KINDS[entry.kind].label, nameOf(entry), noteOf(entry), entry.kind === 'meal' ? entry.amount : '', entry.kind === 'meal' ? '' : entry.amount]),
    ]);
  const askDelete = (entry: LedgerEntry) =>
    setConfirm({
      title: t`Delete from ${KINDS[entry.kind].label}?`, message: t`${nameOf(entry)}, ${formatDate(entry.date)}, ${amountOf(entry)}. Everyone's account will be worked out again.`,
      action: t`Delete it`, run: () => act('delete', () => deleteRecord(entry.kind, entry._id), t`Entry deleted`, instant('ledger', (list) => list.filter((item) => item._id !== entry._id))),
    });

  return (
    <>
      <PageHeader title={t`Ledger`} hint={t`Every meal, deposit and expense of the active month`}>
        <Button variant="secondary" icon={Download} disabled={!matches.length} onClick={exportRows}>{t`Excel file`}</Button>
      </PageHeader>
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Segments
          label={t`What to show`} value={filter} onChange={(value) => { setFilter(value); setLimit(PAGE); }}
          options={[
            { value: 'all', label: t`All ${num(data.length)}` }, { value: 'meal', label: t`Meals ${num(count('meal'))}` },
            { value: 'deposit', label: t`Deposits ${num(count('deposit'))}` }, { value: 'expense', label: t`Expenses ${num(count('expense'))}` },
          ]}
        />
        <SearchInput placeholder={t`Search by name or description`} value={search} onChange={(event) => setSearch(event.target.value)} className="md:w-72" />
      </div>

      {days.length === 0 && (
        <Card><Empty icon={BookOpenText} title={data.length ? t`Nothing matches` : t`No entries yet`}>{data.length ? t`Try another name or type.` : undefined}</Empty></Card>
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
                        <p className="truncate font-medium text-ink">{entry.kind === 'expense' ? entry.description : nameOf(entry)}</p>
                        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                          {entry.expenseType && <Badge tone={EXPENSE_TONE[entry.expenseType]}>{EXPENSE_LABEL[entry.expenseType]}</Badge>}
                          {entry.kind === 'expense' ? entry.expenseType === 'Single' && nameOf(entry) : entry.kind === 'meal'
                            ? SLOTS.filter((slot) => slotsOf(entry)[slot.key] > 0).map((slot) => `${slot.label} ${num(slotsOf(entry)[slot.key], 1)}`).join(', ')
                            : noteOf(entry)}
                        </p>
                      </div>
                      <span className="mr-2 font-semibold text-ink tabular-nums">{amountOf(entry)}</span>
                      {can(me, permission) && (
                        <div className="-ml-2 flex">
                          <IconButton icon={PencilLine} label={t`Edit`} className="size-9" onClick={() => setDraft({ entry, amount: String(entry.amount), description: entry.description, slots: slotsOf(entry) })} />
                          <IconButton icon={Trash2} label={t`Delete`} danger className="size-9" onClick={() => askDelete(entry)} />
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
      {matches.length > limit && <Button variant="secondary" className="mx-auto mt-5 flex" onClick={() => setLimit(limit + PAGE)}>{t`Show more (${num(matches.length - limit)})`}</Button>}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft ? t`Edit ${KINDS[draft.entry.kind].label}` : ''}>
        {draft && (
          <form onSubmit={save} className="grid gap-4">
            <p>{nameOf(draft.entry)}, {formatDate(draft.entry.date)}</p>
            {draft.entry.kind === 'meal' ? (
              SLOTS.map((slot) => (
                <div key={slot.key} className="flex items-center justify-between">
                  <span className="font-medium text-ink">{slot.label}</span>
                  <Stepper label={slot.label} value={draft.slots[slot.key]} onChange={(value) => setDraft({ ...draft, slots: { ...draft.slots, [slot.key]: value } })} />
                </div>
              ))
            ) : (
              <Field label={t`Amount in taka`}><Input required value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} /></Field>
            )}
            {draft.entry.kind === 'expense' && (
              <Field label={t`What was it for`}><Input required maxLength={200} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></Field>
            )}
            <Button type="submit" busy={busy === 'save'}>{t`Save`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
