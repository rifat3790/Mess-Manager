'use server';

import { PAYMENT_METHODS } from '@/lib/config';
import { formatDate } from '@/lib/dates';
import { num } from '@/lib/format';
import Mess from '@/models/Mess';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import { notify, notifySuperAdmins } from '@/server/notify';
import { getPlatform, log } from '@/server/platform';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, requireMess, requireSuperAdmin } from '@/server/session';

const DAYS_PER_MONTH = 31;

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
    await SubscriptionRequest.create({
      messId: actor.mess.id, userId: actor.id, paymentMethod: method, senderPhone: phone, trxId,
      amount: plan.price, months: plan.months,
    });
    await notifySuperAdmins('New payment', `${actor.mess.name}: ৳${num(plan.price)}, ${num(plan.months)} months, ${method}, TrxID ${trxId}`);
  });
}

/** Adds time after the current end date and returns the name of the mess. */
async function extend(messId: string, months: number, trxId?: string) {
  const mess = await Mess.findById(messId);
  if (!mess) throw new AppError('This mess could not be found.');
  const start = Math.max(Date.now(), mess.subscriptionExpiresAt?.getTime() ?? 0);
  mess.subscriptionStatus = 'Active';
  mess.subscriptionExpiresAt = new Date(start + months * DAYS_PER_MONTH * 86_400_000);
  mess.subscriptionPlanMonths = months;
  if (trxId) mess.lastPaymentTrxId = trxId;
  await mess.save();
  await notify('Subscription active', `${num(months)} months added. Valid until ${formatDate(mess.subscriptionExpiresAt)}.`, { messId });
  return mess.name as string;
}

export async function approveSubscription(requestId: string, months: number) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const length = Math.round(number(months, 'Months', 1, 24));
    // Only one click can move the request out of Pending, so a payment is never counted twice.
    const request = await SubscriptionRequest.findOneAndUpdate(
      { _id: id(requestId), status: 'Pending' },
      { status: 'Approved', months: length, approvedAt: new Date() },
    );
    if (!request) throw new AppError('This payment has already been handled.');
    const name = await extend(String(request.messId), length, request.trxId);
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

export async function grantSubscription(messId: string, months: number) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const length = Math.round(number(months, 'Months', 1, 24));
    const name = await extend(id(messId), length);
    await log(actor, 'Subscription given', `${name}, ${length} months`);
  });
}

export async function sendSubscriptionMessage(requestId: string, message: string) {
  return run(async (actor) => {
    if (!actor.isSuperAdmin) requireMess(actor);
    const body = text(message, 'Message', 1000);
    const request = await SubscriptionRequest.findOneAndUpdate(
      { _id: id(requestId), ...(actor.isSuperAdmin ? {} : { messId: actor.mess!.id }) },
      {
        $push: {
          messages: {
            senderRole: actor.isSuperAdmin ? 'Super Admin' : 'User', senderName: actor.name, text: body, createdAt: new Date(),
          },
        },
      },
    );
    if (!request) throw new AppError('This payment could not be found.');
    if (actor.isSuperAdmin) {
      await notify('Message from support', body, { userId: String(request.userId), messId: String(request.messId) });
    } else {
      await notifySuperAdmins('Subscription message', `${actor.name}: ${body}`);
    }
  });
}
