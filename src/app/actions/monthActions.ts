'use server';

import { Types } from 'mongoose';
import { MONTHS_KEPT } from '@/lib/config';
import { dayStart, isDayKey } from '@/lib/dates';
import BazaarSchedule from '@/models/BazaarSchedule';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import Month from '@/models/Month';
import Notification from '@/models/Notification';
import { notify } from '@/server/notify';
import { monthReport } from '@/server/queries';
import { id, run, text } from '@/server/run';
import { AppError, requireManager } from '@/server/session';
import { lockMess, round } from '@/server/standing';
import { inTransaction } from '@/server/subscription';

export async function startMonth(name: string, startDate: string, carryBalance: boolean) {
  return run(async (actor) => {
    requireManager(actor);
    const messId = actor.mess.id;
    const title = text(name, 'Month name', 40);
    if (!isDayKey(startDate)) throw new AppError('Choose a valid date.');

    const date = dayStart(startDate);
    // All or nothing: a month must never start with only some of the balances.
    await inTransaction(async (session) => {
      await lockMess(messId, session);
      if (await Month.exists({ messId, name: title }).session(session)) throw new AppError('A month with this name already exists.');
      const previous = carryBalance === true ? await monthReport(messId, session) : null;
      if (previous && previous.stats.totalMeals === 0 && previous.stats.mealExpenses > 0) {
        // Bazaar costs are shared by meals. Without any, nobody would carry them.
        throw new AppError('This month has bazaar costs but no meals, so the costs cannot be shared. Add the meals first.');
      }
      const [month] = await Month.create([{ name: title, startDate: date, sheetTabName: title, isActive: true, messId }], { session });
      const balances = (previous?.members ?? []).map((member) => ({ monthId: month._id, userId: member._id, amount: round(member.balance), date }));
      // Money of people whose account was deleted is still in the mess. It stays in the row of former members.
      if (previous?.former) balances.push({ monthId: month._id, userId: String(new Types.ObjectId()), amount: round(previous.former.balance), date });
      const kept = balances.filter((deposit) => deposit.amount !== 0);
      if (kept.length) await Deposit.insertMany(kept, { session });
      const older = await Month.find({ messId, _id: { $ne: month._id } }).session(session).distinct('_id');
      await Month.updateMany({ _id: { $in: older } }, { isActive: false }, { session });
      // Meals that were asked for but not answered yet belong to the month they will be eaten in.
      await MealRequest.updateMany({ monthId: { $in: older }, status: 'Pending', date: { $gte: date } }, { monthId: month._id }, { session });
    });

    const months = await Month.find({ messId }).sort({ createdAt: -1 }).select('_id').lean();
    const expired = months.slice(MONTHS_KEPT).map((row) => row._id);
    if (expired.length) {
      const monthId = { $in: expired };
      await Promise.all([
        Meal.deleteMany({ monthId }),
        Expense.deleteMany({ monthId }),
        Deposit.deleteMany({ monthId }),
        MealRequest.deleteMany({ monthId }),
        BazaarSchedule.deleteMany({ monthId }),
      ]);
      await Month.deleteMany({ _id: monthId });
    }
    const cutoff = new Date(Math.min(date.getTime(), Date.now()));
    await Notification.deleteMany({ messId, createdAt: { $lt: cutoff } });
    await notify('New month started', `The accounts for ${title} have started.`, { messId });
  });
}

export async function setActiveMonth(monthId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const messId = actor.mess.id;
    const month = await Month.findOneAndUpdate({ _id: id(monthId), messId }, { isActive: true });
    if (!month) throw new AppError('This month could not be found.');
    await Month.updateMany({ messId, _id: { $ne: month._id } }, { isActive: false });
    await notify('Month changed', `${month.name} is now the active month.`, { messId });
  });
}
