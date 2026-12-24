'use client';

import { useState } from 'react';
import { Card, CardHeader, Count, Segments } from '@/components/ui';
import { bn, money, signedMoney } from '@/lib/format';
import type { MemberStat, MonthStats } from '@/lib/types';
import { cn } from '@/lib/utils';

export function BalanceCard({ mine, stats, daysIn }: { mine: MemberStat; stats: MonthStats; daysIn: number }) {
  const negative = Math.round(mine.balance) < 0;
  const perDay = mine.totalCost / daysIn;
  const daysLeft = perDay > 0 ? Math.floor(mine.balance / perDay) : null;
  const outlook = negative
    ? `হিসাব মেলাতে ${money(Math.ceil(-mine.balance))} জমা দিন।`
    : daysLeft === null
      ? 'এই মাসে এখনো কোনো খরচ হয়নি।'
      : daysLeft > 30
        ? 'এই হারে খরচ চললে পুরো মাস চলবে।'
        : `এই হারে খরচ চললে আর ${bn(daysLeft)} দিন চলবে।`;

  const rows = [
    { label: 'আমার মিল', value: mine.totalMeal, format: (v: number) => bn(v, 1) },
    { label: 'জমা দিয়েছি', value: mine.deposit, format: (v: number) => money(v) },
    { label: 'আমার খরচ', value: mine.totalCost, format: (v: number) => money(v) },
  ];

  return (
    <Card order={0} className="flex flex-col justify-between overflow-hidden border-brand-900 bg-brand-900 text-white">
      <div className="p-5 sm:p-6">
        <h2 className="flex justify-between text-base font-medium text-white/75">
          আমার ব্যালেন্স <span className="text-white/60">{stats.monthName}</span>
        </h2>
        <p className={cn('mt-1 text-5xl leading-tight font-semibold tracking-tight tabular-nums sm:text-6xl', negative && 'text-[#ffb4a8]')}>
          <Count value={mine.balance} format={signedMoney} />
        </p>
        <p className="mt-2 text-white/80">{outlook}</p>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 bg-black/15">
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

const RADIUS = 42;
const LENGTH = 2 * Math.PI * RADIUS;

export function CostBreakdown({ mine, stats }: { mine: MemberStat; stats: MonthStats }) {
  const [scope, setScope] = useState<'mine' | 'mess'>('mine');
  const [meal, joint, single] =
    scope === 'mine'
      ? [mine.mealCost, mine.jointCost, mine.singleCost]
      : [stats.mealExpenses, stats.jointExpenses, stats.singleExpenses];
  const total = meal + joint + single;
  const parts = [
    { label: 'বাজার ও মিল', value: meal, color: 'var(--color-brand-500)' },
    { label: 'যৌথ খরচ', value: joint, color: 'var(--color-gold-400)' },
    { label: 'ব্যক্তিগত খরচ', value: single, color: 'var(--color-info-500)' },
  ].map((part, index, all) => ({
    ...part,
    share: total > 0 ? part.value / total : 0,
    before: total > 0 ? all.slice(0, index).reduce((sum, item) => sum + item.value, 0) / total : 0,
  }));

  return (
    <Card order={1} className="flex flex-col">
      <CardHeader title="খরচ কোথায় গেল">
        <Segments
          label="কার খরচ" value={scope} onChange={setScope}
          options={[{ value: 'mine', label: 'আমার' }, { value: 'mess', label: 'মেসের' }]}
        />
      </CardHeader>
      <div className="flex flex-1 flex-wrap items-center justify-center gap-x-6 gap-y-4 px-5 pb-5">
        <div className="relative size-36 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="#e7edea" strokeWidth="11" />
            {parts.map((part) => (
              <circle
                key={part.label} cx="50" cy="50" r={RADIUS} fill="none" stroke={part.color} strokeWidth="11"
                strokeDasharray={`${Math.max(0, part.share * LENGTH - (part.share < 1 ? 1.5 : 0))} ${LENGTH}`}
                strokeDashoffset={-part.before * LENGTH}
                className="transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-out-soft"
                opacity={part.share > 0 ? 1 : 0}
              />
            ))}
          </svg>
          <p className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm text-muted">মোট</span>
            <span className="text-lg leading-tight font-semibold text-ink"><Count value={total} format={money} /></span>
          </p>
        </div>
        <dl className="min-w-44 flex-1 space-y-2.5">
          {parts.map((part) => (
            <div key={part.label} className="flex items-baseline gap-2.5">
              <span className="size-2.5 shrink-0 translate-y-px rounded-[3px]" style={{ background: part.color }} aria-hidden />
              <dt className="flex-1">{part.label} <span className="text-sm text-muted">{bn(part.share * 100)}%</span></dt>
              <dd className="font-semibold text-ink tabular-nums">{money(part.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
