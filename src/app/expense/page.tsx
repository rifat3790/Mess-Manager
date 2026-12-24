'use client';

import { type FormEvent, useState } from 'react';
import { PencilLine, Receipt, Trash2 } from 'lucide-react';
import { addExpense, deleteRecord, updateExpense } from '@/app/actions/recordActions';
import {
  Badge, Button, Card, CardHeader, Chip, Confirm, type Confirmation, Denied, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader,
  PageSkeleton, Segments, Select,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { bn, can, EXPENSE_LABEL, EXPENSE_TONE, money, parseNumber } from '@/lib/format';
import type { Expense, ExpenseType } from '@/lib/types';

const HINTS: Record<ExpenseType, string> = {
  Meal: 'বাজারের খরচ। মিল রেটে ধরা হবে।',
  Joint: 'বাছাই করা সদস্যদের মধ্যে সমান ভাগ হবে।',
  Single: 'শুধু একজনের হিসাবে ধরা হবে।',
};
const IDEAS: Record<ExpenseType, string[]> = {
  Meal: ['চাল, ডাল, তেল', 'মুরগির মাংস', 'সবজি ও মশলা', 'ডিম ও আলু', 'মাছ'],
  Joint: ['গ্যাস সিলিন্ডার', 'খাবার পানি', 'খালার বিল', 'কারেন্ট বিল', 'ওয়াইফাই বিল'],
  Single: ['গেস্ট মিল', 'ব্যক্তিগত বাজার'],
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
    if (await act('save', () => addExpense(input), `${money(value)} খরচ যোগ হয়েছে`)) {
      setAmount('');
      setDescription('');
    }
  };
  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (editing && (await act('edit', () => updateExpense(editing.id, parseNumber(editing.amount), editing.description), 'খরচ বদলানো হয়েছে'))) setEditing(null);
  };
  const askDelete = (expense: Expense) =>
    setConfirm({
      title: 'খরচটি মুছবেন?', message: `${expense.description}, ${money(expense.amount)}। সবার হিসাব নতুন করে বের হবে।`, action: 'মুছে ফেলুন',
      run: () => act('delete', () => deleteRecord('expense', expense._id), 'খরচ মুছে গেছে'),
    });

  return (
    <>
      <PageHeader title="খরচ" hint={home.report ? `${home.report.stats.monthName} মাসের হিসাবে যোগ হবে` : undefined} />
      {!home.report ? (
        <Card><Empty icon={Receipt} title="কোনো চলমান মাস নেই">আগে নতুন মাস শুরু করুন।</Empty></Card>
      ) : (
        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.15fr_1fr]">
          <Card order={0} className="p-4 sm:p-6">
            <form onSubmit={submit} className="grid gap-5">
              <div>
                <Segments label="খরচের ধরন" value={type} onChange={setType} options={(['Meal', 'Joint', 'Single'] as const).map((key) => ({ value: key, label: EXPENSE_LABEL[key] }))} />
                <p className="mt-2 text-[15px] text-muted">{HINTS[type]}</p>
              </div>
              {type === 'Single' && (
                <Field label="কার খরচ">
                  <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                    <option value="" disabled>সদস্য বাছাই করুন</option>
                    {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
                  </Select>
                </Field>
              )}
              {type === 'Joint' && (
                <fieldset className="animate-enter">
                  <legend className="mb-2 flex w-full items-center justify-between text-[15px] font-medium text-ink">
                    কাদের মধ্যে ভাগ হবে
                    <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setChosen(sharers.length === members.length ? [] : null)}>
                      {sharers.length === members.length ? 'সবাইকে বাদ দিন' : 'সবাইকে নিন'}
                    </button>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {members.map(({ _id: id, name }) => (
                      <Chip key={id} selected={sharers.includes(id)} onClick={() => setChosen(sharers.includes(id) ? sharers.filter((item) => item !== id) : [...sharers, id])}>{name}</Chip>
                    ))}
                  </div>
                  {valid && sharers.length > 0 && (
                    <p className="mt-3">জনপ্রতি <b className="text-lg font-semibold text-ink">{money(value / sharers.length, 2)}</b>, {bn(sharers.length)} জন</p>
                  )}
                </fieldset>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="কত টাকা"><Input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="500" className="text-lg font-semibold" /></Field>
                <Field label="তারিখ"><Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></Field>
              </div>
              <div>
                <Field label="কিসের খরচ"><Input required maxLength={200} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {IDEAS[type].map((idea) => <Chip key={idea} selected={description === idea} onClick={() => setDescription(idea)}>{idea}</Chip>)}
                </div>
              </div>
              <Button type="submit" busy={busy === 'save'} disabled={!valid || (type === 'Joint' && !sharers.length)}>{valid ? `${money(value)} খরচ যোগ করুন` : 'খরচ যোগ করুন'}</Button>
            </form>
          </Card>

          <Card order={1}>
            <CardHeader title="এই মাসের খরচ" hint={expenses && `${bn(expenses.length)}টি, মোট ${money(home.report.stats.totalExpense)}`} />
            {expenses?.length === 0 && <Empty icon={Receipt} title="এখনো কোনো খরচ নেই" />}
            <ul className="divide-y divide-line lg:max-h-[36rem] lg:overflow-y-auto">
              {expenses?.map((expense) => (
                <li key={expense._id} className="flex items-center gap-2 py-2.5 pr-2 pl-4 sm:pl-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{expense.description}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
                      <Badge tone={EXPENSE_TONE[expense.type]}>{EXPENSE_LABEL[expense.type]}</Badge>
                      <span className="truncate">{formatDay(expense.date)}{expense.type === 'Single' && `, ${nameOf(expense.userId) ?? 'সাবেক সদস্য'}`}{expense.type === 'Joint' && expense.sharedBetween.length > 0 && `, ${bn(expense.sharedBetween.length)} জন`}</span>
                    </p>
                  </div>
                  <span className="font-semibold text-ink tabular-nums">{money(expense.amount)}</span>
                  <div className="flex">
                    <IconButton icon={PencilLine} label="বদলান" className="size-9" onClick={() => setEditing({ id: expense._id, amount: String(expense.amount), description: expense.description })} />
                    <IconButton icon={Trash2} label="মুছুন" danger className="size-9" onClick={() => askDelete(expense)} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="খরচ বদলান">
        {editing && (
          <form onSubmit={saveEdit} className="grid gap-4">
            <Field label="কত টাকা"><Input required inputMode="decimal" value={editing.amount} onChange={(event) => setEditing({ ...editing, amount: event.target.value })} /></Field>
            <Field label="কিসের খরচ"><Input required maxLength={200} value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'edit'} disabled={!(parseNumber(editing.amount) > 0)}>সেভ করুন</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
