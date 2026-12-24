import 'server-only';
import mongoose, { type ClientSession } from 'mongoose';
import { after } from 'next/server';
import { formatDate } from '@/lib/dates';
import { num } from '@/lib/format';
import { changeEnd, daysLeft, SOON_DAYS, type SubscriptionChange } from '@/lib/subscription';
import type { SubscriptionEntry } from '@/lib/types';
import Mess from '@/models/Mess';
import SubscriptionLog from '@/models/SubscriptionLog';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import { notify } from './notify';
import { type Actor, AppError } from './session';

const STAGES = [0, 1, 3, SOON_DAYS];
/** Names one reminder of one subscription period, or null when none is due. */
const reminder = (end: Date) => {
  const stage = STAGES.find((days) => daysLeft(end) <= days);
  return stage === undefined ? null : `${end.getTime()}:${stage}`;
};

interface Details {
  kind: 'payment' | 'added' | 'reduced' | 'set' | 'ended';
  requestId?: unknown;
  trxId?: string;
  note?: string;
}

/**
 * Moves the end date and records it, inside a transaction. When two changes to one mess meet, the
 * database runs the second one again with the result of the first, so no time is lost or counted twice.
 */
export async function moveEnd(session: ClientSession, actor: Actor, messId: unknown, change: SubscriptionChange, { kind, requestId, trxId, note }: Details) {
  const mess = await Mess.findById(messId).session(session);
  if (!mess) throw new AppError('This mess could not be found.');
  const before: Date | null = mess.subscriptionExpiresAt ?? null;
  const end = changeEnd(before, change);
  if (!end) throw new AppError('This change is not possible for the current subscription.');
  mess.subscriptionStatus = 'Active';
  mess.subscriptionExpiresAt = end;
  // The change itself is announced, so no reminder is needed right after it.
  mess.subscriptionReminded = reminder(end) ?? '';
  if (change.type === 'months') mess.subscriptionPlanMonths = change.months;
  if (trxId) mess.lastPaymentTrxId = trxId;
  await mess.save({ session });
  await SubscriptionLog.create(
    [{
      messId, kind, before, after: end, requestId, note, actorName: actor.name,
      months: change.type === 'months' ? change.months : undefined,
      days: change.type === 'days' ? change.days : undefined,
    }],
    { session },
  );
  return { name: mess.name as string, before, end };
}

export const inTransaction = <T>(work: (session: ClientSession) => Promise<T>): Promise<T> =>
  mongoose.connection.transaction(work) as Promise<T>;

/** Payments and changes by the admin in one list, newest first. */
export async function subscriptionHistory(messId: unknown, limit = 30): Promise<SubscriptionEntry[]> {
  const [logs, requests] = await Promise.all([
    /* eslint-disable @typescript-eslint/no-explicit-any */
    SubscriptionLog.find({ messId }).sort({ createdAt: -1 }).limit(limit).lean<any[]>(),
    SubscriptionRequest.find({ messId }).select('-messages -senderPhone').sort({ createdAt: -1 }).limit(limit).lean<any[]>(),
  ]);
  const byRequest = new Map(logs.filter((row) => row.requestId).map((row) => [String(row.requestId), row]));
  const rows = [
    ...requests.map((row) => {
      const log = byRequest.get(String(row._id));
      return {
        _id: String(row._id), kind: 'payment', at: row.approvedAt ?? row.createdAt, status: row.status, amount: row.amount, method: row.paymentMethod,
        trxId: row.trxId, months: row.grantedMonths ?? row.months, days: null, before: log?.before ?? null, after: log?.after ?? null,
        note: row.status === 'Rejected' ? (row.adminNote ?? '') : '', by: log?.actorName ?? '',
      };
    }),
    ...logs.filter((row) => !row.requestId).map((row) => ({
      _id: String(row._id), kind: row.kind, at: row.createdAt, status: null, amount: null, method: null, trxId: null,
      months: row.months ?? null, days: row.days ?? null, before: row.before, after: row.after, note: row.note ?? '', by: row.actorName ?? '',
    })),
  ];
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit) as unknown as SubscriptionEntry[];
}

/**
 * Reminds a mess 7, 3 and 1 days before the end and once after it. There is no timer on the
 * server: this runs when a member has the app open, and the mess remembers what it has been told.
 */
export function remindAboutEnd(mess: NonNullable<Actor['mess']>) {
  const end = mess.subscriptionExpiresAt;
  const key = end && reminder(end);
  if (!end || !key || mess.subscriptionReminded === key) return;
  // An old subscription that ended long ago is no news.
  if (Date.now() - end.getTime() > SOON_DAYS * 86_400_000) return;
  after(async () => {
    const first = await Mess.findOneAndUpdate(
      { _id: mess.id, subscriptionExpiresAt: end, subscriptionReminded: { $ne: key } },
      { subscriptionReminded: key },
    );
    if (!first) return;
    const days = daysLeft(end);
    if (days === 0) await notify('Subscription ended', 'Renew it to add or change meals, deposits and expenses.', { messId: mess.id }, '/subscription');
    else await notify('Subscription ends soon', `${num(days)} days left. Valid until ${formatDate(end)}.`, { messId: mess.id }, '/subscription');
  });
}
