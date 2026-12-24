'use server';

import { PAYMENT_METHODS } from '@/lib/config';
import { formatDate } from '@/lib/dates';
import { num } from '@/lib/format';
import { daysLeft, MAX_MONTHS, type SubscriptionChange } from '@/lib/subscription';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import { notify, notifySuperAdmins } from '@/server/notify';
import { getPlatform, log } from '@/server/platform';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, requireMess, requireSuperAdmin } from '@/server/session';
import { inTransaction, moveEnd } from '@/server/subscription';

export async function requestSubscription(input: { months: number; method: string; phone: string; trxId: string }) {
  return run(async (actor) => {
    requireMess(actor);
    const plan = (await getPlatform()).plans.find((item) => item.months === input?.months);
    if (!plan) throw new AppError('Choose a plan.');
    const method = oneOf(input.method, PAYMENT_METHODS);
    const phone = text(input.phone, 'Phone number', 20).replace(/[\s-]/g, '');
    if (!/^(\+?88)?01\d{9}$/.test(phone)) throw new AppError('Enter a valid 11-digit phone number.');
    const trxId = text(input.trxId, 'Transaction ID', 30).toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(trxId)) throw new AppError('This transaction ID is not valid.');

    if (await SubscriptionRequest.exists({ messId: actor.mess.id, status: 'Pending' })) {
      throw new AppError('A payment is already waiting to be checked.');
    }
    if (await SubscriptionRequest.exists({ trxId, status: { $ne: 'Rejected' } })) {
      throw new AppError('This transaction ID has been used before.');
    }
    try {
      await SubscriptionRequest.create({
        messId: actor.mess.id, userId: actor.id, paymentMethod: method, senderPhone: phone, trxId,
        amount: plan.price, months: plan.months,
      });
    } catch (error) {
      // Two members can send at the same moment. The unique indexes let only one payment wait.
      if ((error as { code?: number }).code === 11000) throw new AppError('A payment is already waiting to be checked.');
      throw error;
    }
    await notifySuperAdmins('New payment', `${actor.mess.name}: ৳${num(plan.price)}, ${num(plan.months)} months, ${method}, TrxID ${trxId}`);
  });
}

export async function approveSubscription(requestId: string, months: number) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const length = Math.round(number(months, 'Months', 1, MAX_MONTHS));
    // Together or not at all: a payment is never approved without its time, and never counted twice.
    const { request, name, end } = await inTransaction(async (session) => {
      const row = await SubscriptionRequest.findOneAndUpdate(
        { _id: id(requestId), status: 'Pending' },
        { status: 'Approved', grantedMonths: length, approvedAt: new Date() },
        { session },
      );
      if (!row) throw new AppError('This payment has already been handled.');
      const moved = await moveEnd(session, actor, row.messId, { type: 'months', months: length }, { kind: 'payment', requestId: row._id, trxId: row.trxId });
      return { request: row, ...moved };
    });
    await notify('Subscription active', `${num(length)} months added. Valid until ${formatDate(end)}.`, { messId: String(request.messId) });
    await log(actor, 'Payment approved', `${name}, ${length} months, TrxID ${request.trxId}`);
  });
}

export async function rejectSubscription(requestId: string, reason: string) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const adminNote = text(reason, 'Reason', 300);
    const request = await SubscriptionRequest.findOneAndUpdate({ _id: id(requestId), status: 'Pending' }, { status: 'Rejected', adminNote });
    if (!request) throw new AppError('This payment has already been handled.');
    await log(actor, 'Payment rejected', `TrxID ${request.trxId}: ${adminNote}`);
    await notify('Payment rejected', `Reason: ${adminNote}`, { userId: String(request.userId), messId: String(request.messId) });
  });
}

/** Lets the super admin add time, take time away, choose the last day, or end a subscription now. */
export async function changeSubscription(messId: string, input: SubscriptionChange, reason = '') {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const target = id(messId);
    const type = oneOf(input?.type, ['months', 'days', 'until', 'end'] as const);
    const note = typeof reason === 'string' ? reason.trim().slice(0, 200) : '';
    // Built again from its parts, because it comes from the network. changeEnd checks the values.
    const from = input as { months?: number; days?: number; day?: string };
    const change = { type, months: from.months, days: from.days, day: from.day } as SubscriptionChange;
    const kind = change.type === 'months' ? 'added' : change.type === 'days' ? (change.days < 0 ? 'reduced' : 'added') : change.type === 'until' ? 'set' : 'ended';
    const { name, before, end } = await inTransaction((session) => moveEnd(session, actor, target, change, { kind, note }));

    const until = formatDate(end);
    if (daysLeft(end) === 0) await notify('Subscription ended', 'Renew it to add or change meals, deposits and expenses.', { messId: target }, '/subscription');
    else if (before && end < before) await notify('Subscription changed', `It is now valid until ${until}.`, { messId: target }, '/subscription');
    else await notify('Subscription active', `Your mess can use everything until ${until}.`, { messId: target });
    await log(actor, 'Subscription changed', `${name}: ${before ? formatDate(before) : '-'} → ${until}${note ? ` (${note})` : ''}`);
  });
}
