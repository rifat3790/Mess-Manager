'use server';

import type { Slot } from '@/lib/types';
import { dayKey, dayRange, dayStart } from '@/lib/dates';
import Contact from '@/models/Contact';
import Menu from '@/models/Menu';
import MenuRating from '@/models/MenuRating';
import Notice from '@/models/Notice';
import Notification from '@/models/Notification';
import { notify } from '@/server/notify';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, requireMess, requirePermission, requireSubscription } from '@/server/session';

export async function saveNotice(title: string, content: string, noticeId?: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageNotices');
    requireSubscription(actor);
    const values = { title: text(title, 'শিরোনাম', 120), content: text(content, 'বিবরণ', 3000) };
    if (noticeId) {
      const updated = await Notice.findOneAndUpdate({ _id: id(noticeId), messId: actor.mess.id }, values);
      if (!updated) throw new AppError('নোটিশটি পাওয়া যায়নি।');
      return;
    }
    await Notice.create({ ...values, createdBy: actor.id, messId: actor.mess.id });
    await notify('নতুন নোটিশ', values.title, { messId: actor.mess.id });
  });
}

export async function deleteNotice(noticeId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageNotices');
    await Notice.deleteOne({ _id: id(noticeId), messId: actor.mess.id });
  });
}

export async function acknowledgeNotice(noticeId: string) {
  return run(async (actor) => {
    requireMess(actor);
    await Notice.updateOne({ _id: id(noticeId), messId: actor.mess.id }, { $addToSet: { acknowledgedBy: actor.id } });
  });
}

export async function saveMenu(menu: Record<Slot, string>) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    const clean = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 120) : '');
    const values = { breakfast: clean(menu?.breakfast), lunch: clean(menu?.lunch), dinner: clean(menu?.dinner) };
    const today = dayKey();
    await Menu.updateOne(
      { messId: actor.mess.id, date: dayRange(today) },
      { $set: values, $setOnInsert: { messId: actor.mess.id, date: dayStart(today), createdAt: new Date() } },
      { upsert: true },
    );
    await notify(
      'আজকের মেনু',
      `সকাল: ${values.breakfast || '—'}, দুপুর: ${values.lunch || '—'}, রাত: ${values.dinner || '—'}`,
      { messId: actor.mess.id },
    );
  });
}

export async function rateMenu(slot: Slot, rating: number) {
  return run(async (actor) => {
    requireMess(actor);
    const field = oneOf(slot, ['breakfast', 'lunch', 'dinner'] as const);
    const value = Math.round(number(rating, 'রেটিং', 1, 5));
    const today = dayKey();
    await MenuRating.updateOne(
      { userId: actor.id, date: dayRange(today) },
      { $set: { [field]: value }, $setOnInsert: { userId: actor.id, date: dayStart(today), createdAt: new Date() } },
      { upsert: true },
    );
  });
}

export async function saveContact(input: { _id?: string; designation: string; name: string; phone: string }) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageDeposits');
    const values = {
      designation: text(input?.designation, 'পদবি', 60),
      name: text(input?.name, 'নাম', 60),
      phone: text(input?.phone, 'ফোন নম্বর', 20),
    };
    if (!/^\+?[\d\s-]{6,20}$/.test(values.phone)) throw new AppError('সঠিক ফোন নম্বর দিন।');
    if (input._id) await Contact.updateOne({ _id: id(input._id), messId: actor.mess.id }, values);
    else await Contact.create({ ...values, messId: actor.mess.id });
  });
}

export async function deleteContact(contactId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageDeposits');
    await Contact.deleteOne({ _id: id(contactId), messId: actor.mess.id });
  });
}

export async function markNotificationsRead() {
  return run(async (actor) => {
    await Promise.all([
      Notification.updateMany({ userId: actor.id, isRead: { $ne: true } }, { isRead: true }),
      actor.mess && actor.role !== 'Pending'
        ? Notification.updateMany({ messId: actor.mess.id, userId: null }, { $addToSet: { readBy: actor.id } })
        : null,
    ]);
  });
}
