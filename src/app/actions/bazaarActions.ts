'use server';

import { addDays, dayKey, dayStart, formatDay, isDayKey } from '@/lib/dates';
import BazaarChecklist from '@/models/BazaarChecklist';
import BazaarSchedule from '@/models/BazaarSchedule';
import Month from '@/models/Month';
import User from '@/models/User';
import { notify } from '@/server/notify';
import { activeMonth } from '@/server/queries';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, type MessActor, requireMess, requirePermission } from '@/server/session';

function dates(from: unknown, to: unknown) {
  if (!isDayKey(from) || !isDayKey(to)) throw new AppError('সঠিক তারিখ দিন।');
  if (from > to) throw new AppError('শুরুর তারিখ শেষের তারিখের পরে হতে পারে না।');
  return { fromDate: dayStart(from), toDate: dayStart(to) };
}

async function currentMonth(actor: MessActor) {
  const month = await activeMonth(actor.mess.id);
  if (!month) throw new AppError('কোনো চলমান মাস নেই।');
  return month;
}

const ownMonths = (actor: MessActor) => Month.find({ messId: actor.mess.id }).distinct('_id');

export async function requestBazaar(from: string, to: string) {
  return run(async (actor) => {
    requireMess(actor);
    const range = dates(from, to);
    const month = await currentMonth(actor);
    if (await BazaarSchedule.exists({ monthId: month._id, userId: actor.id, status: 'Pending' })) {
      throw new AppError('আপনার একটি অনুরোধ আগে থেকেই অপেক্ষায় আছে।');
    }
    await BazaarSchedule.create({ monthId: month._id, userId: actor.id, ...range, status: 'Pending' });
    await notify('বাজারের তারিখের অনুরোধ', `${actor.name} বাজারের তারিখ চেয়েছেন।`, { messId: actor.mess.id });
  });
}

export async function assignBazaar(userId: string, from: string, to: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const range = dates(from, to);
    const [month, member] = await Promise.all([
      currentMonth(actor),
      User.exists({ _id: id(userId), messId: actor.mess.id, role: { $ne: 'Pending' } }),
    ]);
    if (!member) throw new AppError('সদস্যটি এই মেসে নেই।');
    await BazaarSchedule.create({ monthId: month._id, userId, ...range, status: 'Approved' });
    await notify('বাজারের দায়িত্ব', `${formatDay(range.fromDate)} থেকে ${formatDay(range.toDate)} আপনার বাজারের দায়িত্ব।`, {
      userId,
      messId: actor.mess.id,
    });
  });
}

export async function setBazaarStatus(scheduleId: string, status: 'Approved' | 'Completed') {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const next = oneOf(status, ['Approved', 'Completed'] as const);
    const schedule = await BazaarSchedule.findOneAndUpdate(
      { _id: id(scheduleId), monthId: { $in: await ownMonths(actor) } },
      { status: next },
    );
    if (!schedule) throw new AppError('তারিখটি পাওয়া যায়নি।');
    await notify('বাজারের দায়িত্ব', `আপনার বাজারের তারিখ ${next === 'Approved' ? 'মঞ্জুর' : 'সম্পন্ন'} হয়েছে।`, {
      userId: String(schedule.userId),
      messId: actor.mess.id,
    });
  });
}

export async function deleteBazaar(scheduleId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    await BazaarSchedule.deleteOne({ _id: id(scheduleId), monthId: { $in: await ownMonths(actor) } });
  });
}

/** Shares the rest of the month out in turns. Finished and past turns are kept. */
export async function generateBazaar(turnDays: number) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const length = Math.round(number(turnDays, 'দিনের সংখ্যা', 1, 10));
    const [month, members] = await Promise.all([
      currentMonth(actor),
      User.find({ messId: actor.mess.id, role: { $in: ['Member', 'Manager'] } }).select('_id').sort({ name: 1 }).lean(),
    ]);
    if (!members.length) throw new AppError('কোনো সদস্য নেই।');

    const monthStart = dayKey(month.startDate);
    const monthEnd = addDays(monthStart, 29);
    const today = dayKey();
    const first = today > monthStart ? today : monthStart;
    if (first > monthEnd) throw new AppError('এই মাসের ৩০ দিন শেষ। নতুন মাস শুরু করুন।');

    const turns: object[] = [];
    for (let from = first; from <= monthEnd; from = addDays(from, length)) {
      const end = addDays(from, length - 1);
      const userId: unknown = members[turns.length % members.length]._id;
      turns.push({
        monthId: month._id, userId, fromDate: dayStart(from), toDate: dayStart(end > monthEnd ? monthEnd : end), status: 'Approved',
      });
    }
    await BazaarSchedule.deleteMany({ monthId: month._id, status: { $ne: 'Completed' }, fromDate: { $gte: dayStart(first) } });
    await BazaarSchedule.insertMany(turns);
    await notify('বাজারের তালিকা তৈরি', 'বাকি মাসের বাজারের দায়িত্ব সবার মধ্যে ভাগ করা হয়েছে।', { messId: actor.mess.id });
  });
}

export async function addChecklistItem(item: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    await BazaarChecklist.create({ item: text(item, 'জিনিসের নাম', 80), messId: actor.mess.id });
  });
}

export async function toggleChecklistItem(itemId: string, isCompleted: boolean) {
  return run(async (actor) => {
    requireMess(actor);
    await BazaarChecklist.updateOne({ _id: id(itemId), messId: actor.mess.id }, { isCompleted: isCompleted === true });
  });
}

export async function deleteChecklistItem(itemId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    await BazaarChecklist.deleteOne({ _id: id(itemId), messId: actor.mess.id });
  });
}
