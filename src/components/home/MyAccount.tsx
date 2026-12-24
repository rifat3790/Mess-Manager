'use client';

import { useState } from 'react';
import { Donut } from '@/components/Charts';
import { Card, CardHeader, Count, Segments } from '@/components/ui';
import { num, money, signedMoney } from '@/lib/format';
import type { MemberStat, MonthStats } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

export function BalanceCard({ mine, stats, daysIn }: { mine: MemberStat; stats: MonthStats; daysIn: number }) {
  const negative = Math.round(mine.balance) < 0;
  const perDay = mine.totalCost / daysIn;
  const daysLeft = perDay > 0 ? Math.floor(mine.balance / perDay) : null;
  const outlook = negative
    ? t`Deposit ${money(Math.ceil(-mine.balance))} to settle your account.`
    : daysLeft === null
      ? t`Nothing has been spent this month.`
      : daysLeft > 30
        ? t`At this pace your money lasts the whole month.`
        : t`At this pace your money lasts ${num(daysLeft)} more days.`;

  const rows = [
    { label: t`My meals`, value: mine.totalMeal, format: (v: number) => num(v, 1) },
    { label: t`Deposited`, value: mine.deposit, format: (v: number) => money(v) },
    { label: t`My cost`, value: mine.totalCost, format: (v: number) => money(v) },
  ];

  return (
    <Card order={0} className="relative flex flex-col justify-between overflow-hidden border-brand-900 bg-brand-900 text-white">
      <div className="aurora" aria-hidden />
      <div className="relative p-5 sm:p-6">
        <h2 className="flex justify-between text-base font-medium text-white/75">
          {t`My balance`}{' '}<span className="text-white/60">{stats.monthName}</span>
        </h2>
        <p className={cn('mt-1 text-5xl leading-tight font-semibold tracking-tight tabular-nums sm:text-6xl', negative && 'text-[#ffb4a8]')}>
          <Count value={mine.balance} format={signedMoney} />
        </p>
        <p className="mt-2 text-white/80">{outlook}</p>
      </div>
      <dl className="relative grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 bg-black/15">
        {rows.map((row) => (
          <div key={row.label} className="px-4 py-3 sm:px-6">
            <dt className="text-sm text-white/65">{row.label}</dt>
            <dd className="text-lg font-semibold tabular-nums"><Count value={row.value} format={row.format} /></dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function CostBreakdown({ mine, stats }: { mine: MemberStat; stats: MonthStats }) {
  const [scope, setScope] = useState<'mine' | 'mess'>('mine');
  const [meal, joint, single] =
    scope === 'mine' ? [mine.mealCost, mine.jointCost, mine.singleCost] : [stats.mealExpenses, stats.jointExpenses, stats.singleExpenses];
  return (
    <Card order={1} className="flex flex-col">
      <CardHeader title={t`Where the money went`}>
        <Segments label={t`Whose expense`} value={scope} onChange={setScope} options={[{ value: 'mine', label: t`Mine` }, { value: 'mess', label: t`Whole mess` }]} />
      </CardHeader>
      <div className="flex flex-1 px-5 pb-5">
        <Donut
          label={t`Total`} format={money}
          parts={[{ label: t`Bazaar and meals`, value: meal }, { label: t`Shared`, value: joint }, { label: t`Personal`, value: single }]}
        />
      </div>
    </Card>
  );
}
