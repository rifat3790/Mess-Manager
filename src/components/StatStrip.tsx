'use client';

import { Count } from '@/components/ui';
import { bn, money } from '@/lib/format';
import type { MonthStats } from '@/lib/types';
import { cn } from '@/lib/utils';

/** The month at a glance, as one ruled strip. */
export function StatStrip({ stats }: { stats: MonthStats }) {
  const items = [
    { label: 'মিল রেট', value: stats.mealRate, format: (v: number) => money(v, 2) },
    { label: 'মোট মিল', value: stats.totalMeals, format: (v: number) => bn(v, 1) },
    { label: 'মোট জমা', value: stats.totalDeposit, format: (v: number) => money(v) },
    { label: 'মোট খরচ', value: stats.totalExpense, format: (v: number) => money(v) },
    { label: 'হাতে আছে', value: stats.balance, format: (v: number) => money(v), danger: stats.balance < 0 },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-b-card bg-line sm:grid-cols-5">
      {items.map((item, index) => (
        <div key={item.label} className={cn('bg-surface px-4 py-3 sm:px-5', index === 0 && 'max-sm:col-span-2')}>
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className={cn('text-xl font-semibold tabular-nums', item.danger ? 'text-danger-700' : 'text-ink')}>
            <Count value={item.value} format={item.format} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
