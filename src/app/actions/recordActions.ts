'use server';

import type { ExpenseType, SlotCounts } from '@/lib/types';
import { dayKey, dayRange, dayStart, formatDate, isDayKey } from '@/lib/dates';
import { num as formatNumber } from '@/lib/format';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import Month from '@/models/Month';
import User from '@/models/User';
import { notify } from '@/server/notify';
import { activeMonth } from '@/server/queries';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, type MessActor, requirePermission, requireSubscription } from '@/server/session';

const MAX_AMOUNT = 1_000_000;
const MAX_MEALS = 10;
const num = (value: number) => formatNumber(value, 2);

async function currentMonth(actor: MessActor) {
  const month = await activeMonth(actor.mess.id);
  if (!month) throw new AppError('There is no active month. Start a new month first.');
  return month;
}

function day(value: unknown) {
  if (!isDayKey(value)) throw new AppError('Choose a valid date.');
  return value;
}

/** Makes sure every id belongs to an approved member of this mess. */
async function requireMembers(actor: MessActor, ids: string[]) {
  const unique = [...new Set(ids)];
  const members = await User.find({ _id: { $in: unique }, messId: actor.mess.id, role: { $ne: 'Pending' } })
    .select('name')
    .lean();
  if (members.length !== unique.length) throw new AppError('This person is not in the mess.');
  return new Map(members.map((member) => [String(member._id), member.name as string]));
}

/** Loads a record only if its month belongs to the user's own mess. */
async function ownRecord(model: typeof Meal, actor: MessActor, recordId: unknown) {
  const record = await model.findById(id(recordId));
  const owned = record && (await Month.exists({ _id: record.monthId, messId: actor.mess.id }));
  if (!owned) throw new AppError('This entry could not be found.');
  return record;
}

const slot = (value: unknown) => number(value ?? 0, 'Number of meals', 0, MAX_MEALS);
const totalOf = (counts: SlotCounts) => counts.breakfast + counts.lunch + counts.dinner;

export async function addMeals(date: string, entries: ({ userId: string } & SlotCounts)[]) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    requireSubscription(actor);
    const range = dayRange(day(date));
    if (!Array.isArray(entries) || entries.length > 500) throw new AppError('Invalid request.');

    const rows = entries
      .map((entry) => ({
        userId: id(entry?.userId),
        breakfast: slot(entry?.breakfast),
        lunch: slot(entry?.lunch),
        dinner: slot(entry?.dinner),
      }))
      .filter((row) => totalOf(row) > 0);
    if (!rows.length) throw new AppError('Enter meals for at least one person.');

    const [month] = await Promise.all([currentMonth(actor), requireMembers(actor, rows.map((row) => row.userId))]);
    await Meal.bulkWrite(
      rows.map(({ userId, ...counts }) => ({
        updateOne: {
          filter: { monthId: month._id, userId, date: range },
          update: {
            $inc: { ...counts, mealCount: totalOf(counts) },
            $setOnInsert: { monthId: month._id, userId, date: dayStart(date), createdAt: new Date() },
          },
          upsert: true,
        },
      })) as never,
    );
    await Promise.all(
      rows.map((row) =>
        notify('Meals added', `${num(totalOf(row))} meals were added for you on ${formatDate(dayStart(date))}.`, {
          userId: row.userId,
          messId: actor.mess.id,
        }),
      ),
    );
  });
}

export async function updateMeal(recordId: string, counts: SlotCounts) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    requireSubscription(actor);
    const next = { breakfast: slot(counts?.breakfast), lunch: slot(counts?.lunch), dinner: slot(counts?.dinner) };
    const meal = await ownRecord(Meal, actor, recordId);
    if (totalOf(next) === 0) throw new AppError('To set meals to zero, delete the entry.');
    Object.assign(meal, next, { mealCount: totalOf(next) });
    await meal.save();
    await notify('Meals changed', `You now have ${num(meal.mealCount)} meals on ${formatDate(meal.date)}.`, {
      userId: String(meal.userId),
      messId: actor.mess.id,
    });
  });
}

export async function addExpense(input: {
  type: ExpenseType;
  amount: number;
  description: string;
  date: string;
  userId?: string;
  sharedBetween?: string[];
}) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageExpenses');
    requireSubscription(actor);
    const type = oneOf(input?.type, ['Meal', 'Joint', 'Single'] as const);
    const amount = number(input.amount, 'Amount', 1, MAX_AMOUNT);
    const description = text(input.description, 'Description', 200);
    const date = dayStart(day(input.date));
    const month = await currentMonth(actor);

    const userId = type === 'Single' ? id(input.userId) : null;
    // Save who shares the cost now, so that a member who joins later is not charged for it.
    const sharedBetween = type === 'Joint' ? [...new Set((input.sharedBetween ?? []).map(id))] : [];
    if (type === 'Joint' && !sharedBetween.length) throw new AppError('Choose at least one member.');
    const names = await requireMembers(actor, userId ? [userId] : sharedBetween);

    await Expense.create({ monthId: month._id, type, amount, description, date, userId, sharedBetween });
    const owner = userId ? ` (${names.get(userId)})` : '';
    await notify('New expense', `${description}: ৳${num(amount)}${owner}`, { messId: actor.mess.id });
  });
}

export async function updateExpense(recordId: string, amount: number, description: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageExpenses');
    requireSubscription(actor);
    const next = { amount: number(amount, 'Amount', 1, MAX_AMOUNT), description: text(description, 'Description', 200) };
    const expense = await ownRecord(Expense, actor, recordId);
    Object.assign(expense, next);
    await expense.save();
    await notify('Expense changed', `${next.description}: now ৳${num(next.amount)}`, { messId: actor.mess.id });
  });
}

/** A negative amount is allowed, to correct an account. */
export async function addDeposit(userId: string, amount: number, date: string) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageDeposits');
    requireSubscription(actor);
    const member = id(userId);
    const value = number(amount, 'Amount', -MAX_AMOUNT, MAX_AMOUNT);
    if (value === 0) throw new AppError('The amount cannot be zero.');
    const [month, names] = await Promise.all([currentMonth(actor), requireMembers(actor, [member])]);
    await Deposit.create({ monthId: month._id, userId: member, amount: value, date: dayStart(day(date)) });
    await notify('Money deposited', `${names.get(member)}: ৳${num(value)} added to the account.`, { messId: actor.mess.id });
  });
}

export async function updateDeposit(recordId: string, amount: number) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageDeposits');
    requireSubscription(actor);
    const value = number(amount, 'Amount', -MAX_AMOUNT, MAX_AMOUNT);
    const deposit = await ownRecord(Deposit, actor, recordId);
    deposit.amount = value;
    await deposit.save();
    const member = await User.findById(deposit.userId).select('name').lean();
    await notify('Deposit changed', `${member?.name ?? 'Former member'}: a deposit is now ৳${num(value)}.`, { messId: actor.mess.id });
  });
}

const RECORDS = {
  meal: { model: Meal, permission: 'canManageMeals', label: 'Meals' },
  expense: { model: Expense, permission: 'canManageExpenses', label: 'Expenses' },
  deposit: { model: Deposit, permission: 'canManageDeposits', label: 'Deposits' },
} as const;

export async function deleteRecord(kind: keyof typeof RECORDS, recordId: string) {
  return run(async (actor) => {
    const { model, permission, label } = RECORDS[oneOf(kind, ['meal', 'expense', 'deposit'] as const)];
    requirePermission(actor, permission);
    requireSubscription(actor);
    const record = await ownRecord(model, actor, recordId);
    await record.deleteOne();
    const what = kind === 'meal' ? `${num(record.mealCount)} meals` : `৳${num(record.amount)}`;
    await notify(`${label} deleted`, `An entry from ${formatDate(record.date)} (${what}) was deleted.`, {
      messId: actor.mess.id,
      ...(record.userId ? { userId: String(record.userId) } : {}),
    });
  });
}

/** Lets a meal manager set their own meals for today or tomorrow without a request. */
export async function setMyMeals(when: 'today' | 'tomorrow', counts: SlotCounts) {
  return run(async (actor) => {
    requirePermission(actor, 'canManageMeals');
    requireSubscription(actor);
    const offset = oneOf(when, ['today', 'tomorrow'] as const) === 'tomorrow' ? 86_400_000 : 0;
    const key = dayKey(Date.now() + offset);
    const next = { breakfast: slot(counts?.breakfast), lunch: slot(counts?.lunch), dinner: slot(counts?.dinner) };
    const month = await currentMonth(actor);
    const filter = { monthId: month._id, userId: actor.id, date: dayRange(key) };
    if (totalOf(next) === 0) {
      await Meal.deleteOne(filter);
    } else {
      await Meal.updateOne(
        filter,
        {
          $set: { ...next, mealCount: totalOf(next) },
          $setOnInsert: { monthId: month._id, userId: actor.id, date: dayStart(key), createdAt: new Date() },
        },
        { upsert: true },
      );
    }
    await notify('Meals changed', `${actor.name} now has ${num(totalOf(next))} meals on ${formatDate(dayStart(key))}.`, { messId: actor.mess.id });
  });
}
