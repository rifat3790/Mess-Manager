import { CalendarClock, CalendarMinus, CalendarPlus, CalendarX2, CircleCheck, CircleDashed, CircleX, Gift, type LucideIcon } from 'lucide-react';
import { formatDate } from '@/lib/dates';
import { money, num } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import type { SubscriptionEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

const monthsText = (count: number) => (count === 1 ? t`1 month` : t`${num(count)} months`);
const amountOf = (row: SubscriptionEntry) => (row.months ? monthsText(row.months) : t`${num(Math.abs(row.days ?? 0))} days`);

function describe(row: SubscriptionEntry): { icon: LucideIcon; color: string; title: string } {
  switch (row.kind) {
    case 'payment': {
      const title = `${money(row.amount ?? 0)}, ${amountOf(row)}, ${row.method}`;
      if (row.status === 'Approved') return { icon: CircleCheck, color: 'text-brand-600', title };
      if (row.status === 'Rejected') return { icon: CircleX, color: 'text-danger-500', title };
      return { icon: CircleDashed, color: 'text-gold-700', title };
    }
    case 'trial': return { icon: Gift, color: 'text-brand-600', title: t`${amountOf(row)} free at the start` };
    case 'added': return { icon: CalendarPlus, color: 'text-brand-600', title: t`${amountOf(row)} added` };
    case 'reduced': return { icon: CalendarMinus, color: 'text-gold-700', title: t`${amountOf(row)} taken away` };
    case 'set': return { icon: CalendarClock, color: 'text-brand-600', title: t`End date set` };
    default: return { icon: CalendarX2, color: 'text-danger-500', title: t`Ended by the admin` };
  }
}

const state = (row: SubscriptionEntry) =>
  row.status === 'Pending' ? t`To check` : row.status === 'Rejected' ? t`Rejected` : row.after ? t`Valid until ${formatDate(row.after)}` : t`Approved`;

/** Payments and changes of the end date, newest first. */
export function SubscriptionHistory({ rows, className }: { rows: SubscriptionEntry[]; className?: string }) {
  if (!rows.length) return <p className={cn('text-[15px] text-muted', className)}>{t`Nothing here yet`}</p>;
  return (
    <ul className={cn('divide-y divide-line', className)}>
      {rows.map((row) => {
        const { icon: Icon, color, title } = describe(row);
        return (
          <li key={row._id} className="flex items-start gap-3 py-3">
            <Icon className={cn('mt-0.5 size-5 shrink-0', color)} strokeWidth={1.75} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{title}</p>
              <p className="text-sm text-muted">{state(row)}{row.trxId && <span className="break-all">, TrxID {row.trxId}</span>}</p>
              {row.note && <p className="text-sm break-words text-body">{translate(row.note)}</p>}
            </div>
            <div className="shrink-0 text-right text-sm text-muted"><p>{formatDate(row.at)}</p>{row.by && <p className="max-w-28 truncate">{row.by}</p>}</div>
          </li>
        );
      })}
    </ul>
  );
}
