'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { Wallet } from 'lucide-react';
import { addDeposit } from '@/app/actions/recordActions';
import { Balance } from '@/components/AccountsTable';
import { Avatar, Button, Card, CardHeader, Chip, Denied, Empty, Field, Input, LoadError, PageHeader, PageSkeleton, Select } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey } from '@/lib/dates';
import { can, money, parseNumber } from '@/lib/format';

const QUICK = [500, 1000, 1500, 2000, 3000];

export default function DepositPage() {
  const me = useMe();
  const { data, error, mutate } = useData('home');
  const { act, busy } = useAct();
  const [userId, setUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => dayKey());

  if (!can(me, 'canManageDeposits')) return <Denied />;
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const members = data.report?.members ?? [];
  const member = members.find((item) => item._id === userId);
  const value = parseNumber(amount);
  const valid = Number.isFinite(value) && value !== 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('save', () => addDeposit(userId, value, date), `${member?.name ?? ''}: ${money(value)} জমা হয়েছে`)) setAmount('');
  };

  return (
    <>
      <PageHeader title="টাকা জমা" hint={data.report ? `${data.report.stats.monthName} মাসের হিসাবে যোগ হবে` : undefined} />
      {!data.report ? (
        <Card><Empty icon={Wallet} title="কোনো চলমান মাস নেই">আগে নতুন মাস শুরু করুন।</Empty></Card>
      ) : (
        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.3fr_1fr]">
          <Card order={0} className="p-4 sm:p-6">
            <form onSubmit={submit} className="grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="কে জমা দিচ্ছেন">
                  <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                    <option value="" disabled>সদস্য বাছাই করুন</option>
                    {members.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                  </Select>
                </Field>
                <Field label="তারিখ"><Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></Field>
              </div>
              <Field label="কত টাকা" hint="হিসাব মেলাতে টাকা কমাতে হলে আগে মাইনাস (-) দিন।">
                <Input required inputMode="text" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="2000" className="h-14 text-2xl font-semibold" />
              </Field>
              <div className="flex flex-wrap gap-2">
                {QUICK.map((quick) => <Chip key={quick} selected={value === quick} onClick={() => setAmount(String(quick))}>{money(quick)}</Chip>)}
              </div>
              <Button type="submit" busy={busy === 'save'} disabled={!userId || !valid}>{valid ? `${money(value)} জমা করুন` : 'জমা করুন'}</Button>
            </form>
          </Card>

          <Card order={1}>
            <CardHeader title="সদস্যের হিসাব" />
            {!member ? (
              <Empty icon={Wallet} title="সদস্য বাছাই করলে হিসাব দেখাবে" />
            ) : (
              <div className="px-4 pb-4 sm:px-5">
                <div className="flex items-center gap-3 pb-3">
                  <Avatar name={member.name} /><p className="min-w-0 truncate font-medium text-ink">{member.name}</p>
                </div>
                <dl className="divide-y divide-line border-t border-line">
                  <Row label="মোট জমা">{money(member.deposit)}</Row>
                  <Row label="মোট খরচ">{money(member.totalCost)}</Row>
                  <Row label="এখন ব্যালেন্স"><Balance value={member.balance} /></Row>
                  {valid && <Row label="জমার পরে"><Balance value={member.balance + value} className="text-lg" /></Row>}
                </dl>
              </div>
            )}
            <p className="border-t border-line px-4 py-3 text-[15px] text-muted sm:px-5">
              ভুল হলে <Link href="/ledger" className="font-medium text-brand-700 hover:underline">খতিয়ান</Link> থেকে বদলান বা মুছুন।
            </p>
          </Card>
        </div>
      )}
    </>
  );
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex animate-fade items-baseline justify-between py-2.5"><dt>{label}</dt><dd className="font-semibold text-ink tabular-nums">{children}</dd></div>
);
