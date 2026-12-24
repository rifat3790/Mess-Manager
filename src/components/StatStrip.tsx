'use client';

import { Count } from '@/components/ui';
import { num, money } from '@/lib/format';
import type { MonthStats } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** The month at a glance, as one ruled strip. */
export function StatStrip({ stats }: { stats: MonthStats }) {
  const items = [
    { label: t`Meal rate`, value: stats.mealRate, format: (v: number) => money(v, 2) },
    { label: t`Total meals`, value: stats.totalMeals, format: (v: number) => num(v, 1) },
    { label: t`Total deposit`, value: stats.totalDeposit, format: (v: number) => money(v) },
    { label: t`Total cost`, value: stats.totalExpense, format: (v: number) => money(v) },
    { label: t`In hand`, value: stats.balance, format: (v: number) => money(v), danger: stats.balance < 0 },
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
