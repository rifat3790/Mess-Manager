'use client';

import type { ReactNode } from 'react';
import { ROLE_LABEL, num, money, signedMoney } from '@/lib/format';
import type { MemberStat } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui';
import { t } from '@/lib/i18n';

const COLUMNS: { label: string; value: (member: MemberStat) => string }[] = [
  { get label() { return t`Meals`; }, value: (m) => num(m.totalMeal, 1) },
  { get label() { return t`Meal cost`; }, value: (m) => money(m.mealCost) },
  { get label() { return t`Shared`; }, value: (m) => money(m.jointCost) },
  { get label() { return t`Personal`; }, value: (m) => money(m.singleCost) },
  { get label() { return t`Total cost`; }, value: (m) => money(m.totalCost) },
  { get label() { return t`Deposits`; }, value: (m) => money(m.deposit) },
];

/** Everyone's month. A table on wide screens and in print, a list on phones. */
export function AccountsTable({ members: present, former, highlight }: { members: MemberStat[]; former?: MemberStat | null; highlight?: string }) {
  const members = former ? [...present, { ...former, name: t`Former members` }] : present;
  return (
    <>
      <ul className="divide-y divide-line sm:hidden print:hidden">
        {members.map((member) => (
          <li key={member._id} className={cn('px-4 py-3', member._id === highlight && 'bg-brand-50/60')}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                <Avatar name={member.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{member.name}</span>
                  <span className="block text-sm text-muted">{t`${num(member.totalMeal, 1)} meals`}, {t`Cost ${money(member.totalCost)}`}</span>
                </span>
                <Balance value={member.balance} className="text-lg" />
              </summary>
              <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-2 rounded-control bg-sunken p-3">
                {COLUMNS.map((column) => (
                  <div key={column.label}>
                    <dt className="text-sm text-muted">{column.label}</dt>
                    <dd className="font-medium text-ink">{column.value(member)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto sm:block print:block">
        <table className="w-full text-right whitespace-nowrap">
          <thead>
            <tr className="border-y border-line bg-sunken text-sm text-muted">
              <Th className="pl-5 text-left">{t`Member`}</Th>
              {COLUMNS.map((column) => <Th key={column.label}>{column.label}</Th>)}
              <Th className="pr-5">{t`Balance`}</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {members.map((member) => (
              <tr key={member._id} className={cn('transition-colors', member._id === highlight ? 'bg-brand-50/60' : 'hover:bg-sunken')}>
                <td className="py-3 pr-3 pl-5 text-left">
                  <span className="block max-w-52 truncate font-medium text-ink">{member.name}</span>
                  <span className="text-sm text-muted">{member._id === 'former' ? t`No longer in the mess` : ROLE_LABEL[member.role]}</span>
                </td>
                {COLUMNS.map((column) => <td key={column.label} className="px-3 py-3 tabular-nums">{column.value(member)}</td>)}
                <td className="py-3 pr-5 pl-3"><Balance value={member.balance} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const Th = ({ className, children }: { className?: string; children: ReactNode }) => (
  <th scope="col" className={cn('px-3 py-2 font-medium', className)}>{children}</th>
);

export const Balance = ({ value, className }: { value: number; className?: string }) => (
  <span className={cn('font-semibold tabular-nums', Math.round(value) < 0 ? 'text-danger-700' : 'text-brand-700', className)}>
    {signedMoney(value)}
  </span>
);
