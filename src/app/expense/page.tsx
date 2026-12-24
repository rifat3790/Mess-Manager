'use client';

import { type FormEvent, useState } from 'react';
import { PencilLine, Receipt, Trash2 } from 'lucide-react';
import { addExpense, deleteRecord, updateExpense } from '@/app/actions/recordActions';
import {
  Badge, Button, Card, CardHeader, Chip, Confirm, type Confirmation, Denied, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader,
  PageSkeleton, Segments, Select,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { instant, useAct, useData } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { num, can, EXPENSE_LABEL, EXPENSE_TONE, money, parseNumber } from '@/lib/format';
import type { Expense, ExpenseType } from '@/lib/types';
import { t } from '@/lib/i18n';

const HINTS: Record<ExpenseType, string> = {
  get Meal() { return t`Shopping for food. It counts towards the meal rate.`; },
  get Joint() { return t`Split equally between the members you choose.`; },
  get Single() { return t`Charged to one person only.`; },
};
const IDEAS: Record<ExpenseType, string[]> = {
  Meal: ['Rice, lentils, oil', 'Chicken', 'Vegetables and spices', 'Eggs and potatoes', 'Fish'],
  Joint: ['Gas cylinder', 'Drinking water', "Cook's pay", 'Electricity bill', 'Wi-Fi bill'],
  Single: ['Guest meal', 'Personal shopping'],
};

export default function ExpensePage() {
  const me = useMe();
  const allowed = can(me, 'canManageExpenses');
  const { data: home, error, mutate } = useData('home');
  const { data: expenses } = useData(allowed ? 'expenses' : null);
  const { act, busy } = useAct();

  const [type, setType] = useState<ExpenseType>('Meal');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => dayKey());
  const [userId, setUserId] = useState('');
  // Null means everyone, including members who join while the form is open.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<{ id: string; amount: string; description: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!allowed) return <Denied />;
  if (!home) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const members = home.report?.members ?? [];
  const nameOf = (id?: string | null) => members.find((member) => member._id === id)?.name;
  const sharers = chosen ?? members.map((member) => member._id);
  const value = parseNumber(amount);
  const valid = value > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = { type, amount: value, description, date, userId: type === 'Single' ? userId : undefined, sharedBetween: type === 'Joint' ? sharers : undefined };
    if (await act('save', () => addExpense(input), t`${money(value)} expense added`)) {
      setAmount('');
      setDescription('');
    }
  };
  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (editing && (await act('edit', () => updateExpense(editing.id, parseNumber(editing.amount), editing.description), t`Expense changed`))) setEditing(null);
  };
  const askDelete = (expense: Expense) =>
    setConfirm({
      title: t`Delete this expense?`, message: t`${expense.description}, ${money(expense.amount)}. Everyone's account will be worked out again.`, action: t`Delete it`,
      run: () => act('delete', () => deleteRecord('expense', expense._id), t`Expense deleted`, instant('expenses', (list) => list.filter((item) => item._id !== expense._id))),
    });

  return (
    <>
      <PageHeader title={t`Expenses`} hint={home.report ? t`Added to ${home.report.stats.monthName}` : undefined} />
      {!home.report ? (
        <Card><Empty icon={Receipt} title={t`There is no active month`}>{t`Start a new month first.`}</Empty></Card>
      ) : (
        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.15fr_1fr]">
          <Card order={0} className="p-4 sm:p-6">
            <form onSubmit={submit} className="grid gap-5">
              <div>
                <Segments label={t`Type of expense`} value={type} onChange={setType} options={(['Meal', 'Joint', 'Single'] as const).map((key) => ({ value: key, label: EXPENSE_LABEL[key] }))} />
                <p className="mt-2 text-[15px] text-muted">{HINTS[type]}</p>
              </div>
              {type === 'Single' && (
                <Field label={t`Whose expense`}>
                  <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                    <option value="" disabled>{t`Choose a member`}</option>
                    {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
                  </Select>
                </Field>
              )}
              {type === 'Joint' && (
                <fieldset className="animate-enter">
                  <legend className="mb-2 flex w-full items-center justify-between text-[15px] font-medium text-ink">
                    {t`Who shares it`}
                    <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setChosen(sharers.length === members.length ? [] : null)}>
                      {sharers.length === members.length ? t`Remove everyone` : t`Select everyone`}
                    </button>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {members.map(({ _id: id, name }) => (
                      <Chip key={id} selected={sharers.includes(id)} onClick={() => setChosen(sharers.includes(id) ? sharers.filter((item) => item !== id) : [...sharers, id])}>{name}</Chip>
                    ))}
                  </div>
                  {valid && sharers.length > 0 && (
                    <p className="mt-3">{t`${num(sharers.length)} people, each pays`}{' '}<b className="text-lg font-semibold text-ink">{money(value / sharers.length, 2)}</b></p>
                  )}
                </fieldset>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t`Amount in taka`}><Input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="500" className="text-lg font-semibold" /></Field>
                <Field label={t`Date`}><Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></Field>
              </div>
              <div>
                <Field label={t`What was it for`}><Input required maxLength={200} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {IDEAS[type].map((idea) => <Chip key={idea} selected={description === t(idea)} onClick={() => setDescription(t(idea))}>{t(idea)}</Chip>)}
                </div>
              </div>
              <Button type="submit" busy={busy === 'save'} disabled={!valid || (type === 'Joint' && !sharers.length)}>{valid ? t`Add ${money(value)} expense` : t`Add expense`}</Button>
            </form>
          </Card>

          <Card order={1}>
            <CardHeader title={t`This month's expenses`} hint={expenses && t`${num(expenses.length)} entries, ${money(home.report.stats.totalExpense)} in total`} />
            {expenses?.length === 0 && <Empty icon={Receipt} title={t`No expenses yet`} />}
            <ul className="divide-y divide-line lg:max-h-[36rem] lg:overflow-y-auto">
              {expenses?.map((expense) => (
                <li key={expense._id} className="flex items-center gap-2 py-2.5 pr-2 pl-4 sm:pl-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{expense.description}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
                      <Badge tone={EXPENSE_TONE[expense.type]}>{EXPENSE_LABEL[expense.type]}</Badge>
                      <span className="truncate">{formatDay(expense.date)}{expense.type === 'Single' && `, ${nameOf(expense.userId) ?? t`Former member`}`}{expense.type === 'Joint' && expense.sharedBetween.length > 0 && `, ${t`${num(expense.sharedBetween.length)} people`}`}</span>
                    </p>
                  </div>
                  <span className="font-semibold text-ink tabular-nums">{money(expense.amount)}</span>
                  <div className="flex">
                    <IconButton icon={PencilLine} label={t`Edit`} className="size-9" onClick={() => setEditing({ id: expense._id, amount: String(expense.amount), description: expense.description })} />
                    <IconButton icon={Trash2} label={t`Delete`} danger className="size-9" onClick={() => askDelete(expense)} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title={t`Edit expense`}>
        {editing && (
          <form onSubmit={saveEdit} className="grid gap-4">
            <Field label={t`Amount in taka`}><Input required inputMode="decimal" value={editing.amount} onChange={(event) => setEditing({ ...editing, amount: event.target.value })} /></Field>
            <Field label={t`What was it for`}><Input required maxLength={200} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'edit'} disabled={!(parseNumber(editing.amount) > 0)}>{t`Save`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
