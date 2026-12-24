import { addDays, dayKey } from '@/lib/dates';
import type { DayStat, MemberStat, MonthReport, Role } from '@/lib/types';

type Id = { toString(): string };
interface UserRow { _id: Id; name: string; role: Role; photoURL?: string }
interface MealRow { userId?: Id; mealCount: number }
interface DepositRow { userId?: Id; amount: number }
interface ExpenseRow { type: string; amount: number; userId?: Id | null; sharedBetween?: Id[] }
interface MonthRow { _id: Id; name: string; startDate: Date; isActive: boolean }

/** The single place where a month's costs and balances are worked out. */
export function buildReport(
  month: MonthRow,
  users: UserRow[],
  meals: MealRow[],
  expenses: ExpenseRow[],
  deposits: DepositRow[],
): MonthReport {
  const mealsBy = new Map<string, number>();
  const depositBy = new Map<string, number>();
  const singleBy = new Map<string, number>();
  const jointBy = new Map<string, number>();
  const add = (map: Map<string, number>, key: Id | null | undefined, value: number) => {
    if (key) map.set(key.toString(), (map.get(key.toString()) ?? 0) + value);
  };

  let totalMeals = 0;
  let totalDeposit = 0;
  const spent: Record<string, number> = { Meal: 0, Joint: 0, Single: 0 };

  for (const meal of meals) {
    totalMeals += meal.mealCount;
    add(mealsBy, meal.userId, meal.mealCount);
  }
  for (const deposit of deposits) {
    totalDeposit += deposit.amount;
    add(depositBy, deposit.userId, deposit.amount);
  }
  for (const expense of expenses) {
    spent[expense.type] += expense.amount;
    if (expense.type === 'Single') add(singleBy, expense.userId, expense.amount);
    if (expense.type === 'Joint') {
      const sharers = expense.sharedBetween?.length ? expense.sharedBetween : users.map((user) => user._id);
      for (const sharer of sharers) add(jointBy, sharer, expense.amount / sharers.length);
    }
  }

  const mealRate = totalMeals > 0 ? spent.Meal / totalMeals : 0;
  const totalExpense = spent.Meal + spent.Joint + spent.Single;

  const members = users.map((user): MemberStat => {
    const key = user._id.toString();
    const totalMeal = mealsBy.get(key) ?? 0;
    const mealCost = totalMeal * mealRate;
    const singleCost = singleBy.get(key) ?? 0;
    const jointCost = jointBy.get(key) ?? 0;
    const deposit = depositBy.get(key) ?? 0;
    const totalCost = mealCost + singleCost + jointCost;
    return {
      _id: key, name: user.name, role: user.role, photoURL: user.photoURL,
      totalMeal, mealCost, singleCost, jointCost, totalCost, deposit, balance: deposit - totalCost,
    };
  });

  // People who are no longer in the mess share one row, so that the table always adds up to the totals.
  const present = new Set(members.map((member) => member._id));
  const rest = (map: Map<string, number>) => [...map].reduce((sum, [key, value]) => (present.has(key) ? sum : sum + value), 0);
  const [totalMeal, singleCost, jointCost, deposit] = [mealsBy, singleBy, jointBy, depositBy].map((map) => Math.round(rest(map) * 1e6) / 1e6);
  const totalCost = totalMeal * mealRate + singleCost + jointCost;
  const former = totalMeal || singleCost || jointCost || deposit
    ? { _id: 'former', name: '', role: 'Member' as const, totalMeal, mealCost: totalMeal * mealRate, singleCost, jointCost, totalCost, deposit, balance: deposit - totalCost }
    : null;

  return {
    stats: {
      monthId: month._id.toString(),
      monthName: month.name,
      startDate: new Date(month.startDate).toISOString(),
      isActive: month.isActive,
      totalMeals,
      totalDeposit,
      totalExpense,
      balance: totalDeposit - totalExpense,
      mealExpenses: spent.Meal,
      jointExpenses: spent.Joint,
      singleExpenses: spent.Single,
      mealRate,
    },
    members,
    former,
  };
}

const MAX_DAYS = 31;

interface DayRow { date: Date }

/** Meals, spending and deposits of each day, for the charts. Covers the month so far, at most its last 31 days. */
export function buildDays(
  month: { startDate: Date },
  meals: (DayRow & MealRow & Partial<Record<'breakfast' | 'lunch' | 'dinner', number>>)[],
  expenses: (DayRow & ExpenseRow)[],
  deposits: (DayRow & DepositRow)[],
  userId: string,
): DayStat[] {
  const start = dayKey(month.startDate);
  const today = dayKey();
  const newest = [...meals, ...expenses, ...deposits].reduce((last, row) => (dayKey(row.date) > last ? dayKey(row.date) : last), start);
  // A month that was left open for long ends its chart at the last entry, not today.
  const planned = addDays(start, MAX_DAYS - 1);
  const end = today < planned ? (newest > today ? newest : today < start ? start : today) : newest > planned ? newest : planned;
  const earliest = addDays(end, 1 - MAX_DAYS);
  const days = new Map<string, DayStat>();
  for (let day = earliest > start ? earliest : start; day <= end; day = addDays(day, 1)) {
    days.set(day, { day, meals: 0, breakfast: 0, lunch: 0, dinner: 0, mine: 0, spent: 0, deposited: 0 });
  }
  for (const meal of meals) {
    const row = days.get(dayKey(meal.date));
    if (!row) continue;
    row.meals += meal.mealCount;
    row.breakfast += meal.breakfast ?? 0;
    row.lunch += meal.lunch ?? 0;
    row.dinner += meal.dinner ?? 0;
    if (meal.userId?.toString() === userId) row.mine += meal.mealCount;
  }
  for (const expense of expenses) {
    const row = days.get(dayKey(expense.date));
    if (row) row.spent += expense.amount;
  }
  for (const deposit of deposits) {
    const row = days.get(dayKey(deposit.date));
    if (row) row.deposited += deposit.amount;
  }
  return [...days.values()];
}
