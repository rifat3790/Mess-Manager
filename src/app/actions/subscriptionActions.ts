'use server';

import { PAYMENT_METHODS, PLANS } from '@/lib/config';
import { formatDate } from '@/lib/dates';
import Mess from '@/models/Mess';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import { notify, notifySuperAdmins } from '@/server/notify';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, requireMess, requireSuperAdmin } from '@/server/session';

const DAYS_PER_MONTH = 31;
const bn = (value: number) => value.toLocaleString('bn-BD');

export async function requestSubscription(input: { months: number; method: string; phone: string; trxId: string }) {
  return run(async (actor) => {
    requireMess(actor);
    const plan = PLANS.find((item) => item.months === input?.months);
    if (!plan) throw new AppError('একটি প্ল্যান বাছাই করুন।');
    const method = oneOf(input.method, PAYMENT_METHODS);
    const phone = text(input.phone, 'ফোন নম্বর', 20).replace(/[\s-]/g, '');
    if (!/^(\+?88)?01\d{9}$/.test(phone)) throw new AppError('সঠিক ১১ সংখ্যার ফোন নম্বর দিন।');
    const trxId = text(input.trxId, 'ট্রানজেকশন আইডি', 30).toUpperCase();
    if (!/^[A-Z0-9]{6,30}$/.test(trxId)) throw new AppError('ট্রানজেকশন আইডি সঠিক নয়।');

    if (await SubscriptionRequest.exists({ messId: actor.mess.id, status: 'Pending' })) {
      throw new AppError('একটি পেমেন্ট আগে থেকেই যাচাইয়ের অপেক্ষায় আছে।');
    }
    if (await SubscriptionRequest.exists({ trxId, status: { $ne: 'Rejected' } })) {
      throw new AppError('এই ট্রানজেকশন আইডি আগে ব্যবহার করা হয়েছে।');
    }
    await SubscriptionRequest.create({
      messId: actor.mess.id, userId: actor.id, paymentMethod: method, senderPhone: phone, trxId,
      amount: plan.price, months: plan.months,
    });
    await notifySuperAdmins('নতুন পেমেন্ট', `${actor.mess.name}: ৳${bn(plan.price)}, ${bn(plan.months)} মাস, ${method}, TrxID ${trxId}`);
  });
}

async function extend(messId: string, months: number, trxId?: string) {
  const mess = await Mess.findById(messId);
  if (!mess) throw new AppError('মেসটি পাওয়া যায়নি।');
  const start = Math.max(Date.now(), mess.subscriptionExpiresAt?.getTime() ?? 0);
  mess.subscriptionStatus = 'Active';
  mess.subscriptionExpiresAt = new Date(start + months * DAYS_PER_MONTH * 86_400_000);
  mess.subscriptionPlanMonths = months;
  if (trxId) mess.lastPaymentTrxId = trxId;
  await mess.save();
  await notify('সাবস্ক্রিপশন সচল', `${bn(months)} মাস যোগ হয়েছে। মেয়াদ ${formatDate(mess.subscriptionExpiresAt)} পর্যন্ত।`, { messId });
}

export async function approveSubscription(requestId: string, months: number) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const length = Math.round(number(months, 'মাস', 1, 24));
    // Only one click can move the request out of Pending, so a payment is never counted twice.
    const request = await SubscriptionRequest.findOneAndUpdate(
      { _id: id(requestId), status: 'Pending' },
      { status: 'Approved', months: length, approvedAt: new Date() },
    );
    if (!request) throw new AppError('পেমেন্টটি আগেই নিষ্পত্তি হয়েছে।');
    await extend(String(request.messId), length, request.trxId);
  });
}

export async function rejectSubscription(requestId: string, reason: string) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const adminNote = text(reason, 'কারণ', 300);
    const request = await SubscriptionRequest.findOneAndUpdate({ _id: id(requestId), status: 'Pending' }, { status: 'Rejected', adminNote });
    if (!request) throw new AppError('পেমেন্টটি আগেই নিষ্পত্তি হয়েছে।');
    await notify('পেমেন্ট বাতিল', `কারণ: ${adminNote}`, { userId: String(request.userId), messId: String(request.messId) });
  });
}

export async function grantSubscription(messId: string, months: number) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    await extend(id(messId), Math.round(number(months, 'মাস', 1, 24)));
  });
}

export async function sendSubscriptionMessage(requestId: string, message: string) {
  return run(async (actor) => {
    if (!actor.isSuperAdmin) requireMess(actor);
    const body = text(message, 'মেসেজ', 1000);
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
    if (!request) throw new AppError('পেমেন্টটি পাওয়া যায়নি।');
    if (actor.isSuperAdmin) {
      await notify('সাপোর্ট থেকে মেসেজ', body, { userId: String(request.userId), messId: String(request.messId) });
    } else {
      await notifySuperAdmins('সাবস্ক্রিপশন মেসেজ', `${actor.name}: ${body}`);
    }
  });
}
