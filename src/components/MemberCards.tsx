'use client';

import { Balance } from '@/components/AccountsTable';
import { Avatar } from '@/components/ui';
import { money, num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { MemberStat } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Each member's month: what they paid in, and how much of it is used. */
export function MemberCards({ members, highlight }: { members: MemberStat[]; highlight?: string }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {members.map((member, index) => {
        const owes = Math.round(member.balance) < 0;
        const used = member.deposit > 0 ? Math.min(100, (member.totalCost / member.deposit) * 100) : member.totalCost > 0 ? 100 : 0;
        return (
          <li
            key={member._id} style={{ '--i': Math.min(index, 10) } as React.CSSProperties}
            className={cn('rise lift min-w-0 rounded-card border bg-surface p-4 shadow-card', member._id === highlight ? 'border-brand-500' : 'border-line')}
          >
            <div className="flex items-center gap-3">
              <Avatar name={member.name} photo={member.photoURL} className="size-11" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{member.name}</p>
                <p className="text-sm text-muted">{member._id === highlight ? t`You` : ROLE_LABEL[member.role]}</p>
              </div>
              <p className="text-right leading-tight">
                <Balance value={member.balance} className="block text-xl" />
                <span className="text-sm text-muted">{owes ? t`to pay` : t`to get back`}</span>
              </p>
            </div>
            <div className="mt-4">
              <p className="mb-1 flex justify-between text-sm"><span>{t`Cost ${money(member.totalCost)}`}</span><span>{t`Deposit ${money(member.deposit)}`}</span></p>
              <div className="h-2 overflow-hidden rounded-full bg-track">
                <div className={cn('grow-x h-full rounded-full', owes ? 'bg-danger-500' : 'bg-chart-1')} style={{ width: `${used}%` }} />
              </div>
            </div>
            <dl className="mt-3.5 grid grid-cols-3 gap-2 text-center">
              {[[t`Meals`, num(member.totalMeal, 1)], [t`Shared`, money(member.jointCost)], [t`Personal`, money(member.singleCost)]].map(([label, value]) => (
                <div key={label} className="rounded-control bg-sunken py-1.5"><dt className="text-[13px] text-muted">{label}</dt><dd className="font-semibold text-ink tabular-nums">{value}</dd></div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
