'use server';

import type { SlotCounts } from '@/lib/types';
import { dayKey, dayRange, dayStart, formatDay, isPast } from '@/lib/dates';
import { num } from '@/lib/format';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import Month from '@/models/Month';
import { notify } from '@/server/notify';
import { activeMonth } from '@/server/queries';
import { id, number, oneOf, run } from '@/server/run';
import { AppError, requireMess, requirePermission, requireSubscription } from '@/server/session';

const slot = (value: unknown) => number(value ?? 0, 'Number of meals', 0, 10);

/** Asks the manager to add meals. Sending again before approval replaces the request. */
export async function requestMeals(when: 'today' | 'tomorrow', counts: SlotCounts) {
  return run(async (actor) => {
    requireMess(actor);
    requireSubscription(actor);
    const offset = oneOf(when, ['today', 'tomorrow'] as const) === 'tomorrow' ? 86_400_000 : 0;
    if (offset === 0 && isPast(actor.mess.mealCutoff)) throw new AppError("The time to ask for today's meals is over.");
    const key = dayKey(Date.now() + offset);
    const next = { breakfast: slot(counts?.breakfast), lunch: slot(counts?.lunch), dinner: slot(counts?.dinner) };
    const total = next.breakfast + next.lunch + next.dinner;
    if (total === 0) throw new AppError('Choose at least one meal.');

    const month = await activeMonth(actor.mess.id);
    if (!month) throw new AppError('There is no active month.');
    await MealRequest.updateOne(
      { monthId: month._id, userId: actor.id, status: 'Pending', date: dayRange(key) },
      {
        $set: next,
        $setOnInsert: { monthId: month._id, userId: actor.id, status: 'Pending', date: dayStart(key), createdAt: new Date() },
      },
      { upsert: true },
    );
    await notify('Meal request', `${actor.name} asked for ${num(total, 1)} meals on ${formatDay(dayStart(key))}.`, {
      messId: actor.mess.id,
    });
  });
}

export async function answerMealRequest(requestId: string, approve: boolean) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    requireSubscription(actor);
    // Only the active month: the balances of an older one may already have been brought forward.
    const monthIds = await Month.find({ messId: actor.mess.id, isActive: true }).distinct('_id');
    // Changing the status first means two managers cannot approve the same request twice.
    const request = await MealRequest.findOneAndUpdate(
      { _id: id(requestId), monthId: { $in: monthIds }, status: 'Pending' },
      { status: approve === true ? 'Approved' : 'Rejected' },
    );
    if (!request) throw new AppError('This request has already been answered.');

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
      approve === true ? 'Meal request approved' : 'Meal request rejected',
      `Your meal request for ${formatDay(request.date)} was ${approve === true ? 'approved' : 'rejected'}.`,
      { userId: String(request.userId), messId: actor.mess.id },
    );
  });
}
