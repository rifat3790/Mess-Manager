'use client';

import { ArrowRight, Handshake, Share2 } from 'lucide-react';
import { Avatar, Card, CardHeader, Empty, IconButton } from '@/components/ui';
import { money } from '@/lib/format';
import { t } from '@/lib/i18n';
import { settle } from '@/lib/settle';
import { share } from '@/lib/share';
import type { MonthReport } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Who pays whom to close the month, with as few payments as possible. */
export function SettleCard({ report, meId, order }: { report: MonthReport; meId: string; order?: number }) {
  const transfers = settle(report);
  const send = () =>
    share([`${t`Settle up`}: ${report.stats.monthName}`, ...transfers.map((row) => t`${row.from} pays ${row.to} ${money(row.amount)}`)].join('\n'));
  return (
    <Card order={order}>
      <CardHeader title={t`Settle up`} hint={t`If the month closed today. The manager holds the unspent cash.`}>
        {transfers.length > 0 && <IconButton icon={Share2} label={t`Share`} onClick={send} />}
      </CardHeader>
      {transfers.length === 0 && <Empty icon={Handshake} title={t`Everyone is settled`} />}
      <ul className="max-h-80 divide-y divide-line overflow-y-auto">
        {transfers.map((row) => (
          <li key={row.fromId + row.toId} className={cn('flex items-center gap-2 px-4 py-2.5 sm:px-5', (row.fromId === meId || row.toId === meId) && 'bg-brand-50')}>
            <Avatar name={row.from} className="size-8 text-sm" />
            <span className="min-w-0 flex-1 truncate font-medium text-ink">{row.fromId === meId ? t`You` : row.from}</span>
            <ArrowRight className="size-4 shrink-0 text-muted" aria-label={t`pays`} />
            <span className="min-w-0 flex-1 truncate font-medium text-ink">{row.toId === meId ? t`You` : row.to}</span>
            <span className="font-semibold text-ink tabular-nums">{money(row.amount)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
