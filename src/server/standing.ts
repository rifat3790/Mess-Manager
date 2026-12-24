import 'server-only';
import type { ClientSession } from 'mongoose';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import Mess from '@/models/Mess';
import Month from '@/models/Month';

/** Sums of taka and poisha can be off by a tiny fraction. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** Two changes to the accounts of one mess at the same moment run one after the other. */
export const lockMess = (messId: string, session: ClientSession) => Mess.updateOne({ _id: messId }, { $inc: { rev: 1 } }, { session });

/** What one person has in the active month. Someone can leave only when all of it is zero. */
export async function standing(messId: string, userId: string, session: ClientSession) {
  const month = await Month.findOne({ messId, isActive: true }).sort({ createdAt: -1 }).session(session).lean<{ _id: unknown }>();
  if (!month) return { monthId: null, meals: 0, personal: 0, shared: 0, deposit: 0 };
  const monthId = month._id;
  const mine = { monthId, userId };
  const meals = await Meal.find(mine).select('mealCount').session(session).lean<{ mealCount: number }[]>();
  const deposits = await Deposit.find(mine).select('amount').session(session).lean<{ amount: number }[]>();
  const personal = await Expense.find({ ...mine, type: 'Single' }).select('amount').session(session).lean<{ amount: number }[]>();
  // An old shared cost without a list of people is for everyone.
  const shared = await Expense.find({ monthId, type: 'Joint', $or: [{ sharedBetween: userId }, { sharedBetween: { $size: 0 } }] })
    .select('amount').session(session).lean<{ amount: number }[]>();
  const sum = (rows: { amount: number }[]) => round(rows.reduce((total, row) => total + row.amount, 0));
  return { monthId, meals: round(meals.reduce((total, row) => total + row.mealCount, 0)), personal: sum(personal), shared: sum(shared), deposit: sum(deposits) };
}
