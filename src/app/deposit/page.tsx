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
import { t } from '@/lib/i18n';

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
    if (await act('save', () => addDeposit(userId, value, date), t`${member?.name ?? ''}: ${money(value)} deposited`)) setAmount('');
  };

  return (
    <>
      <PageHeader title={t`Deposit`} hint={data.report ? t`Added to ${data.report.stats.monthName}` : undefined} />
      {!data.report ? (
        <Card><Empty icon={Wallet} title={t`There is no active month`}>{t`Start a new month first.`}</Empty></Card>
      ) : (
        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.3fr_1fr]">
          <Card order={0} className="p-4 sm:p-6">
            <form onSubmit={submit} className="grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t`Who is paying`}>
                  <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                    <option value="" disabled>{t`Choose a member`}</option>
                    {members.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
                  </Select>
                </Field>
                <Field label={t`Date`}><Input type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></Field>
              </div>
              <Field label={t`Amount in taka`} hint={t`To reduce a balance, put a minus sign (-) first.`}>
                <Input required inputMode="text" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="2000" className="h-14 text-2xl font-semibold" />
              </Field>
              <div className="flex flex-wrap gap-2">
                {QUICK.map((quick) => <Chip key={quick} selected={value === quick} onClick={() => setAmount(String(quick))}>{money(quick)}</Chip>)}
              </div>
              <Button type="submit" busy={busy === 'save'} disabled={!userId || !valid}>{valid ? t`Deposit ${money(value)}` : t`Add deposit`}</Button>
            </form>
          </Card>

          <Card order={1}>
            <CardHeader title={t`Member's account`} />
            {!member ? (
              <Empty icon={Wallet} title={t`Choose a member to see their account`} />
            ) : (
              <div className="px-4 pb-4 sm:px-5">
                <div className="flex items-center gap-3 pb-3">
                  <Avatar name={member.name} /><p className="min-w-0 truncate font-medium text-ink">{member.name}</p>
                </div>
                <dl className="divide-y divide-line border-t border-line">
                  <Row label={t`Total deposit`}>{money(member.deposit)}</Row>
                  <Row label={t`Total cost`}>{money(member.totalCost)}</Row>
                  <Row label={t`Balance now`}><Balance value={member.balance} /></Row>
                  {valid && <Row label={t`After this deposit`}><Balance value={member.balance + value} className="text-lg" /></Row>}
                </dl>
              </div>
            )}
            <p className="border-t border-line px-4 py-3 text-[15px] text-muted sm:px-5">
              {t`To fix a mistake, edit or delete the entry here:`}{' '}<Link href="/ledger" className="font-medium text-brand-700 hover:underline">{t`Ledger`}</Link>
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
