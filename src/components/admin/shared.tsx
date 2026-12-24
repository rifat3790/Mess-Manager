'use client';

import { Card, Count } from '@/components/ui';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';

export const has = (term: string, ...values: (string | null | undefined)[]) => values.join(' ').toLowerCase().includes(term.trim().toLowerCase());
export const monthsText = (count: number) => (count === 1 ? t`1 month` : t`${num(count)} months`);
export const daysSince = (date: string) => Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);
export const count = (value: number) => num(value);

export interface Kpi { label: string; value: number; format: (value: number) => string; note?: string }

export function Kpis({ items, className }: { items: Kpi[]; className: string }) {
  return (
    <div className={`grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 ${className}`}>
      {items.map((item, index) => (
        <Card key={item.label} order={index} className="lift min-w-0 p-4 sm:p-5">
          <p className="truncate text-[15px] text-muted">{item.label}</p>
          <p className="text-xl font-semibold text-ink tabular-nums sm:text-2xl"><Count value={item.value} format={item.format} /></p>
          {item.note && <p className="text-sm text-muted">{item.note}</p>}
        </Card>
      ))}
    </div>
  );
}
