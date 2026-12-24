'use server';

import type { SlotCounts } from '@/lib/types';
import { dayKey, dayRange, dayStart, formatDay } from '@/lib/dates';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import Month from '@/models/Month';
import { notify } from '@/server/notify';
import { activeMonth } from '@/server/queries';
import { id, number, oneOf, run } from '@/server/run';
import { AppError, requireMess, requirePermission, requireSubscription } from '@/server/session';

const slot = (value: unknown) => number(value ?? 0, 'মিলের সংখ্যা', 0, 10);

/** Asks the manager to add meals. Sending again before approval replaces the request. */
export async function requestMeals(when: 'today' | 'tomorrow', counts: SlotCounts) {
  return run(async (actor) => {
    requireMess(actor);
    requireSubscription(actor);
    const offset = oneOf(when, ['today', 'tomorrow'] as const) === 'tomorrow' ? 86_400_000 : 0;
    const key = dayKey(Date.now() + offset);
    const next = { breakfast: slot(counts?.breakfast), lunch: slot(counts?.lunch), dinner: slot(counts?.dinner) };
    const total = next.breakfast + next.lunch + next.dinner;
    if (total === 0) throw new AppError('অন্তত একটি মিল বাছাই করুন।');

    const month = await activeMonth(actor.mess.id);
    if (!month) throw new AppError('কোনো চলমান মাস নেই।');
    await MealRequest.updateOne(
      { monthId: month._id, userId: actor.id, status: 'Pending', date: dayRange(key) },
      {
        $set: next,
        $setOnInsert: { monthId: month._id, userId: actor.id, status: 'Pending', date: dayStart(key), createdAt: new Date() },
      },
      { upsert: true },
    );
    await notify('মিলের অনুরোধ', `${actor.name} ${formatDay(dayStart(key))} তারিখের জন্য ${total.toLocaleString('bn-BD')}টি মিল চেয়েছেন।`, {
      messId: actor.mess.id,
    });
  });
}

export async function answerMealRequest(requestId: string, approve: boolean) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    requireSubscription(actor);
    const monthIds = await Month.find({ messId: actor.mess.id }).distinct('_id');
    // Changing the status first means two managers cannot approve the same request twice.
    const request = await MealRequest.findOneAndUpdate(
      { _id: id(requestId), monthId: { $in: monthIds }, status: 'Pending' },
      { status: approve === true ? 'Approved' : 'Rejected' },
    );
    if (!request) throw new AppError('অনুরোধটি আগেই নিষ্পত্তি হয়েছে।');

    if (approve === true) {
      const { breakfast, lunch, dinner, monthId, userId, date } = request;
      await Meal.updateOne(
        { monthId, userId, date: dayRange(dayKey(date)) },
        {
          $inc: { breakfast, lunch, dinner, mealCount: breakfast + lunch + dinner },
          $setOnInsert: { monthId, userId, date: dayStart(dayKey(date)), createdAt: new Date() },
        },
        { upsert: true },
      );
    }
    await notify(
      approve === true ? 'মিলের অনুরোধ মঞ্জুর' : 'মিলের অনুরোধ বাতিল',
      `${formatDay(request.date)} তারিখের মিলের অনুরোধটি ${approve === true ? 'মঞ্জুর' : 'বাতিল'} করা হয়েছে।`,
      { userId: String(request.userId), messId: actor.mess.id },
    );
  });
}
