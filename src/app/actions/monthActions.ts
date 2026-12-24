'use server';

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

export async function startMonth(name: string, startDate: string, carryBalance: boolean) {
  return run(async (actor) => {
    requireManager(actor);
    const messId = actor.mess.id;
    const title = text(name, 'Month name', 40);
    if (!isDayKey(startDate)) throw new AppError('Choose a valid date.');
    if (await Month.exists({ messId, name: title })) throw new AppError('A month with this name already exists.');

    const date = dayStart(startDate);
    const previous = carryBalance === true ? await monthReport(messId) : null;
    const month = await Month.create({ name: title, startDate: date, sheetTabName: title, isActive: true, messId });

    const balances = (previous?.members ?? [])
      .map((member) => ({ monthId: month._id, userId: member._id, amount: Math.round(member.balance * 100) / 100, date }))
      .filter((deposit) => deposit.amount !== 0);
    if (balances.length) await Deposit.insertMany(balances);
    await Month.updateMany({ messId, _id: { $ne: month._id } }, { isActive: false });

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
  });
}
