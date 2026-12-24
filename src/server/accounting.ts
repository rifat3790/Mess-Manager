import type { MemberStat, MonthReport, Role } from '@/lib/types';

type Id = { toString(): string };
interface UserRow { _id: Id; name: string; role: Role }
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
      _id: key, name: user.name, role: user.role,
      totalMeal, mealCost, singleCost, jointCost, totalCost, deposit, balance: deposit - totalCost,
    };
  });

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
  };
}
