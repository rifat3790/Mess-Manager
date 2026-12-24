import type { MonthReport } from './types';

export interface Transfer { from: string; to: string; fromId: string; toId: string; amount: number }

/**
 * The fewest simple payments that bring everyone to zero. The manager holds the cash that
 * has not been spent, so their own share is their balance minus that cash.
 */
export function settle({ stats, members }: MonthReport): Transfer[] {
  const holder = members.find((member) => member.role === 'Manager') ?? members[0];
  const open = members
    .map((member) => ({ id: member._id, name: member.name, left: member.balance - (member === holder ? stats.balance : 0) }))
    .sort((a, b) => a.left - b.left);
  const transfers: Transfer[] = [];
  let low = 0;
  let high = open.length - 1;
  while (low < high) {
    const debtor = open[low];
    const creditor = open[high];
    const amount = Math.min(-debtor.left, creditor.left);
    if (amount < 0.5) {
      if (-debtor.left < 0.5) low += 1;
      else high -= 1;
      continue;
    }
    transfers.push({ from: debtor.name, to: creditor.name, fromId: debtor.id, toId: creditor.id, amount });
    debtor.left += amount;
    creditor.left -= amount;
    if (-debtor.left < 0.5) low += 1;
    if (creditor.left < 0.5) high -= 1;
  }
  return transfers;
}
