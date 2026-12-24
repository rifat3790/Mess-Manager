'use client';

import Link from 'next/link';
import { Receipt, Vote, Wallet } from 'lucide-react';
import { Card, CardHeader, Empty } from '@/components/ui';
import { formatDay } from '@/lib/dates';
import { EXPENSE_LABEL, money, num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { LedgerEntry } from '@/lib/types';

export function Activity({ entries, ledger }: { entries: LedgerEntry[]; ledger: boolean }) {
  return (
    <Card order={6}>
      <CardHeader title={t`Latest money in and out`}>
        {ledger && <Link href="/ledger" className="py-2 text-[15px] font-medium text-brand-700 hover:underline">{t`See all`}</Link>}
      </CardHeader>
      {entries.length === 0 && <Empty icon={Receipt} title={t`No entries yet`} />}
      <ul className="divide-y divide-line">
        {entries.map((entry) => {
          const deposit = entry.kind === 'deposit';
          const Icon = deposit ? Wallet : Receipt;
          return (
            <li key={entry._id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
              <Icon className={deposit ? 'size-[18px] shrink-0 text-brand-700' : 'size-[18px] shrink-0 text-gold-700'} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{deposit ? t(entry.memberName) : entry.description}</p>
                <p className="text-sm text-muted">{deposit ? t`Deposit` : EXPENSE_LABEL[entry.expenseType!]}, {formatDay(entry.date)}</p>
              </div>
              <span className="font-semibold text-ink tabular-nums">{deposit ? '+' : '−'}{money(Math.abs(entry.amount))}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function OpenPolls({ count }: { count: number }) {
  if (!count) return null;
  return (
    <Link href="/polls" className="lift flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <Vote className="size-6 text-info-700" aria-hidden />
      <span className="flex-1"><span className="block font-semibold text-ink">{t`${num(count)} open polls`}</span><span className="text-[15px]">{t`Have your say`}</span></span>
      <span className="font-medium text-brand-700">{t`Vote`}</span>
    </Link>
  );
}
