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
  if (!isDayKey(from) || !isDayKey(to)) throw new AppError('Choose a valid date.');
  if (from > to) throw new AppError('The start date cannot be after the end date.');
  return { fromDate: dayStart(from), toDate: dayStart(to) };
}

async function currentMonth(actor: MessActor) {
  const month = await activeMonth(actor.mess.id);
  if (!month) throw new AppError('There is no active month.');
  return month;
}

const ownMonths = (actor: MessActor) => Month.find({ messId: actor.mess.id }).distinct('_id');

export async function requestBazaar(from: string, to: string) {
  return run(async (actor) => {
    requireMess(actor);
    const range = dates(from, to);
    const month = await currentMonth(actor);
    if (await BazaarSchedule.exists({ monthId: month._id, userId: actor.id, status: 'Pending' })) {
      throw new AppError('You already have a request waiting.');
    }
    await BazaarSchedule.create({ monthId: month._id, userId: actor.id, ...range, status: 'Pending' });
    await notify('Bazaar date request', `${actor.name} asked for a bazaar date.`, { messId: actor.mess.id });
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
    if (!member) throw new AppError('This person is not in the mess.');
    await BazaarSchedule.create({ monthId: month._id, userId, ...range, status: 'Approved' });
    await notify('Bazaar duty', `Your bazaar duty is from ${formatDay(range.fromDate)} to ${formatDay(range.toDate)}.`, {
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
    if (!schedule) throw new AppError('This date could not be found.');
    await notify('Bazaar duty', `Your bazaar date is ${next === 'Approved' ? 'approved' : 'Completed'}.`, {
      userId: String(schedule.userId),
      messId: actor.mess.id,
    });
  });
}

export async function deleteBazaar(scheduleId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const deleted = await BazaarSchedule.findOneAndDelete({ _id: id(scheduleId), monthId: { $in: await ownMonths(actor) } });
    if (!deleted) return;
    await notify('Bazaar date removed', `Your bazaar date from ${formatDay(deleted.fromDate)} to ${formatDay(deleted.toDate)} was removed.`, {
      userId: String(deleted.userId),
      messId: actor.mess.id,
    });
  });
}

/** Shares the rest of the month out in turns. Finished and past turns are kept. */
export async function generateBazaar(turnDays: number) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const length = Math.round(number(turnDays, 'Number of days', 1, 10));
    const [month, members] = await Promise.all([
      currentMonth(actor),
      User.find({ messId: actor.mess.id, role: { $in: ['Member', 'Manager'] } }).select('_id').sort({ name: 1 }).lean(),
    ]);
    if (!members.length) throw new AppError('There are no members.');

    const monthStart = dayKey(month.startDate);
    const monthEnd = addDays(monthStart, 29);
    const today = dayKey();
    const first = today > monthStart ? today : monthStart;
    if (first > monthEnd) throw new AppError('The 30 days of this month are over. Start a new month.');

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
    await notify('Bazaar list ready', 'Bazaar duty for the rest of the month has been shared between everyone.', { messId: actor.mess.id });
  });
}

export async function addChecklistItem(item: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const name = text(item, 'Item name', 80);
    await BazaarChecklist.create({ item: name, messId: actor.mess.id });
    await notify('Shopping list', `${actor.name} added "${name}".`, { messId: actor.mess.id });
  });
}

export async function toggleChecklistItem(itemId: string, isCompleted: boolean) {
  return run(async (actor) => {
    requireMess(actor);
    const done = isCompleted === true;
    const before = await BazaarChecklist.findOneAndUpdate({ _id: id(itemId), messId: actor.mess.id }, { isCompleted: done });
    if (done && before && !before.isCompleted) await notify('Shopping list', `${actor.name} bought "${before.item}".`, { messId: actor.mess.id });
  });
}

export async function deleteChecklistItem(itemId: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageBazaar');
    const deleted = await BazaarChecklist.findOneAndDelete({ _id: id(itemId), messId: actor.mess.id });
    if (deleted) await notify('Shopping list', `${actor.name} removed "${deleted.item}".`, { messId: actor.mess.id });
  });
}
