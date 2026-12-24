import 'server-only';
import { type ClientSession, Types } from 'mongoose';
import type * as T from '@/lib/types';
import { addDays, dayKey, dayRange } from '@/lib/dates';
import BazaarChecklist from '@/models/BazaarChecklist';
import BazaarSchedule from '@/models/BazaarSchedule';
import ChatMessage from '@/models/ChatMessage';
import Contact from '@/models/Contact';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import Menu from '@/models/Menu';
import MenuRating from '@/models/MenuRating';
import Mess from '@/models/Mess';
import Month from '@/models/Month';
import Notice from '@/models/Notice';
import Notification from '@/models/Notification';
import Poll from '@/models/Poll';
import PushDevice from '@/models/PushDevice';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import User from '@/models/User';
import { adminQueries } from './admin-queries';
import { buildDays, buildReport } from './accounting';
import { getPlatform } from './platform';
import { remindAboutEnd, subscriptionHistory } from './subscription';
import { supportQueries, unreadSupport } from './support';
import { PERSON } from './chat';
import {
  type Actor, AppError, type MessActor, isSubscribed, requireManager, requireMess, requirePermission, toPermissions,
} from './session';

/* Queries return Mongo documents. NextResponse.json turns ids and dates into the strings lib/types describes. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const SLOTS = ['breakfast', 'lunch', 'dinner'] as const;
const oid = (value: string) => new Types.ObjectId(value);
const slotCounts = (row?: any): T.SlotCounts => ({
  breakfast: row?.breakfast ?? 0,
  lunch: row?.lunch ?? 0,
  dinner: row?.dinner ?? 0,
});

/** Older notifications were saved with emoji. The interface uses its own icons. */
const withoutEmoji = (value: string) =>
  value.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s{2,}/g, ' ').trim();

export const activeMonth = (messId: string) =>
  Month.findOne({ messId, isActive: true }).sort({ createdAt: -1 }).lean<any>();

const activeUsers = (messId: string) =>
  User.find({ messId, role: { $ne: 'Pending' } }).select('name role photoURL').sort({ name: 1 }).lean<any[]>();

async function monthRows(messId: string, month: any, session: ClientSession | null = null) {
  const where = { monthId: month._id };
  const load = [
    () => activeUsers(messId).session(session),
    () => Meal.find(where).select('userId mealCount date breakfast lunch dinner').session(session).lean<any[]>(),
    () => Expense.find(where).select('type amount userId sharedBetween date description').session(session).lean<any[]>(),
    () => Deposit.find(where).select('userId amount date').session(session).lean<any[]>(),
  ];
  const rows: any[][] = [];
  // A transaction takes one command at a time.
  if (session) for (const next of load) rows.push(await next());
  else rows.push(...(await Promise.all(load.map((next) => next()))));
  const [users, meals, expenses, deposits] = rows;
  return { month, users, meals, expenses, deposits };
}
type MonthRows = Awaited<ReturnType<typeof monthRows>>;

/* Members of one mess often load the same month at the same moment, for example after a
   notification. The rows are read once per change and shared. */
const shared = new Map<string, Promise<MonthRows>>();
const MAX_SHARED = 100;

function sharedRows(actor: MessActor, month: any) {
  const key = `${month._id}:${actor.mess.rev}`;
  let rows = shared.get(key);
  if (!rows) {
    rows = monthRows(actor.mess.id, month);
    shared.set(key, rows);
    rows.catch(() => shared.delete(key));
    setTimeout(() => shared.delete(key), 30_000).unref?.();
    if (shared.size > MAX_SHARED) shared.delete(shared.keys().next().value!);
  }
  return rows;
}

const reportOf = (rows: MonthRows) => buildReport(rows.month, rows.users, rows.meals, rows.expenses, rows.deposits);
const daysOf = (rows: MonthRows, userId: string) => buildDays(rows.month, rows.meals, rows.expenses, rows.deposits, userId);

/** Always read fresh, because changes to the accounts depend on it. */
export async function monthReport(messId: string, session: ClientSession): Promise<T.MonthReport | null> {
  const month = await activeMonth(messId).session(session);
  return month ? reportOf(await monthRows(messId, month, session)) : null;
}

async function me(actor: Actor) {
  const { announcement } = await getPlatform();
  if (actor.mess && actor.role !== 'Pending') remindAboutEnd(actor.mess);
  return {
    language: actor.language,
    theme: actor.theme,
    announcement,
    _id: actor.id,
    name: actor.name,
    email: actor.email,
    role: actor.role,
    photoURL: actor.photoURL,
    permissions: actor.permissions,
    mess: actor.mess && {
      _id: actor.mess.id,
      name: actor.mess.name,
      // Someone still waiting for approval must not be able to pass the join code on.
      code: actor.role === 'Pending' ? '' : actor.mess.code,
      suspended: actor.mess.suspended,
      subscribed: actor.mess.subscribed,
      subscriptionExpiresAt: actor.mess.subscriptionExpiresAt,
      visibleTabs: actor.mess.visibleTabs,
      mealCutoff: actor.mess.mealCutoff,
    },
  };
}

async function dayMeals(monthId: unknown, userId: string, day: string) {
  const where = { monthId, userId, date: dayRange(day) };
  const [meal, request] = await Promise.all([
    Meal.findOne(where).lean<any>(),
    MealRequest.findOne({ ...where, status: 'Pending' }).lean<any>(),
  ]);
  return { day, meals: slotCounts(meal), pending: request ? slotCounts(request) : null };
}

async function menuToday(actor: MessActor): Promise<T.MenuInfo> {
  const today = dayRange(dayKey());
  const memberIds = await User.find({ messId: actor.mess.id }).distinct('_id');
  const [menu, ratings] = await Promise.all([
    Menu.findOne({ messId: actor.mess.id, date: today }).lean<any>(),
    MenuRating.find({ userId: { $in: memberIds }, date: today }).populate('userId', 'name').lean<any[]>(),
  ]);
  const average = (slot: T.Slot) => {
    const given = ratings.map((rating) => rating[slot] ?? 0).filter((value) => value > 0);
    return given.length ? given.reduce((sum, value) => sum + value, 0) / given.length : 0;
  };
  return {
    menu: { breakfast: menu?.breakfast ?? '', lunch: menu?.lunch ?? '', dinner: menu?.dinner ?? '' },
    averages: Object.fromEntries(SLOTS.map((slot) => [slot, average(slot)])) as T.SlotCounts,
    mine: slotCounts(ratings.find((rating) => String(rating.userId?._id) === actor.id)),
    raters: ratings.map((rating) => ({ name: rating.userId?.name ?? 'Member', ...slotCounts(rating) })),
  };
}

const noticesFor = (messId: string, limit: number) =>
  Notice.find({ messId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('createdBy', PERSON)
    .populate('acknowledgedBy', 'name')
    .lean();

const schedulesFor = (monthId: unknown) =>
  BazaarSchedule.find({ monthId }).populate('userId', PERSON).sort({ fromDate: 1 }).lean();

async function home(actor: Actor) {
  requireMess(actor);
  const messId = actor.mess.id;
  const month = await activeMonth(messId);
  const today = dayKey();
  const tomorrow = addDays(today, 1);
  const none = (day: string) => ({ day, meals: slotCounts(), pending: null });
  const canApprove = actor.isManager || actor.isSuperAdmin || actor.permissions.canManageMeals;

  const [rows, schedules, checklist, contacts, notices, menu, mealsToday, mealsTomorrow, mealRequests, openPolls] =
    await Promise.all([
      month ? sharedRows(actor, month) : null,
      month ? schedulesFor(month._id) : [],
      BazaarChecklist.find({ messId }).sort({ createdAt: 1 }).lean(),
      Contact.find({ messId }).sort({ createdAt: 1 }).lean(),
      noticesFor(messId, 5),
      menuToday(actor),
      month ? dayMeals(month._id, actor.id, today) : none(today),
      month ? dayMeals(month._id, actor.id, tomorrow) : none(tomorrow),
      month && canApprove
        ? MealRequest.find({ monthId: month._id, status: 'Pending' }).populate('userId', PERSON).sort({ date: 1 }).lean()
        : [],
      Poll.countDocuments({ messId, closed: false }),
    ]);

  const names = new Map(rows?.users.map((user) => [String(user._id), user.name as string]));
  return {
    report: rows && reportOf(rows),
    days: rows ? daysOf(rows, actor.id) : [],
    activity: rows ? recent(rows, names) : [],
    openPolls,
    schedules, checklist, contacts, notices, menu, mealRequests,
    myMeals: { today: mealsToday, tomorrow: mealsTomorrow },
  };
}

/** The newest deposits and expenses. */
function recent(rows: MonthRows, names: Map<string, string>) {
  const nameOf = (row: any) => names.get(String(row.userId)) ?? 'Former member';
  return [
    ...rows.expenses.map((row) => ({
      _id: row._id, kind: 'expense', expenseType: row.type, date: row.date, amount: row.amount,
      memberName: row.type === 'Single' ? nameOf(row) : 'Mess', description: row.description,
    })),
    ...rows.deposits.map((row) => ({
      _id: row._id, kind: 'deposit', date: row.date, amount: row.amount, memberName: nameOf(row), description: 'Deposit',
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 7);
}

async function insights(actor: Actor): Promise<T.Insights> {
  requireMess(actor);
  requireTab(actor, 'history');
  const list = await Month.find({ messId: actor.mess.id }).sort({ createdAt: -1 }).lean<any[]>();
  const all = await Promise.all(list.map((month) => sharedRows(actor, month)));
  const current = all.find((rows) => rows.month.isActive);
  const totals = new Map<string, { label: string; total: number; count: number }>();
  for (const { description, amount } of current?.expenses ?? []) {
    const key = description.trim().toLowerCase();
    const row = totals.get(key) ?? { label: description.trim(), total: 0, count: 0 };
    totals.set(key, { ...row, total: row.total + amount, count: row.count + 1 });
  }
  return {
    report: current ? reportOf(current) : null,
    days: current ? daysOf(current, actor.id) : [],
    topExpenses: [...totals.values()].sort((a, b) => b.total - a.total).slice(0, 8),
    months: all.map((rows) => reportOf(rows).stats).reverse(),
  };
}

async function polls(actor: Actor) {
  requireMess(actor);
  return Poll.find({ messId: actor.mess.id })
    .sort({ closed: 1, createdAt: -1 }).limit(30)
    .populate('createdBy', 'name').populate('options.votes', 'name').lean();
}

async function live(actor: Actor) {
  const mine: any = { userId: oid(actor.id) };
  const messWide = actor.mess && actor.role !== 'Pending' && !actor.isSuperAdmin;
  const filter = messWide ? { $or: [mine, { messId: actor.mess!.id, userId: null }] } : mine;

  const [notifications, direct, group, support] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(30).lean<any[]>(),
    actor.mess
      ? ChatMessage.countDocuments({ messId: actor.mess.id, isGroup: false, receiverId: actor.id, isRead: { $ne: true } })
      : 0,
    messWide
      ? ChatMessage.countDocuments({
          messId: actor.mess!.id, isGroup: true, deletedAt: null, senderId: { $ne: actor.id }, createdAt: { $gt: actor.lastGroupChatRead },
        })
      : 0,
    unreadSupport(actor),
  ]);

  return {
    unreadSupport: support,
    unreadChat: direct + group,
    notifications: notifications.map((row) => ({
      _id: row._id,
      title: withoutEmoji(row.title),
      message: withoutEmoji(row.message),
      url: row.url ?? '/',
      createdAt: row.createdAt,
      read: row.userId ? row.isRead === true : (row.readBy ?? []).some((reader: unknown) => String(reader) === actor.id),
    })),
  };
}

async function members(actor: Actor) {
  requireMess(actor);
  const canSeePending = actor.isManager || actor.isSuperAdmin;
  const rows = await User.find({ messId: actor.mess.id, ...(canSeePending ? {} : { role: { $ne: 'Pending' } }) })
    .select('name email role photoURL permissions')
    .sort({ name: 1 })
    .lean<any[]>();
  const reached = canSeePending ? new Set((await PushDevice.find({ userId: { $in: rows.map((row) => row._id) } }).distinct('userId')).map(String)) : null;
  return rows.map((row) => ({ ...row, permissions: toPermissions(row.permissions), ...(reached ? { reachable: reached.has(String(row._id)) } : {}) }));
}

async function months(actor: Actor) {
  requireMess(actor);
  return Month.find({ messId: actor.mess.id }).select('name startDate createdAt isActive').sort({ createdAt: -1 }).lean();
}

async function expenses(actor: Actor) {
  requirePermission(actor, 'canManageExpenses');
  const month = await activeMonth(actor.mess.id);
  return month ? Expense.find({ monthId: month._id }).sort({ date: -1, createdAt: -1 }).lean() : [];
}

async function notices(actor: Actor) {
  requireMess(actor);
  return noticesFor(actor.mess.id, 100);
}

/** Managers can hide these pages from ordinary members in the settings. */
function requireTab(actor: MessActor, tab: T.TabKey) {
  if (actor.role === 'Member' && actor.mess.visibleTabs[tab] === false) throw new AppError('The manager has turned this page off.', 403);
}

async function ledger(actor: Actor) {
  requireMess(actor);
  requireTab(actor, 'ledger');
  const month = await activeMonth(actor.mess.id);
  if (!month) return [];
  const where = { monthId: month._id };
  const [meals, expenseRows, deposits] = await Promise.all([
    Meal.find(where).populate('userId', 'name').lean<any[]>(),
    Expense.find(where).populate('userId', 'name').lean<any[]>(),
    Deposit.find(where).populate('userId', 'name').lean<any[]>(),
  ]);
  const nameOf = (row: any) => row.userId?.name ?? 'Former member';
  return [
    ...meals.map((row) => ({
      _id: row._id, kind: 'meal', date: row.date, memberName: nameOf(row),
      description: 'Daily meals', amount: row.mealCount, slots: slotCounts(row), userId: row.userId?._id ?? null,
    })),
    ...expenseRows.map((row) => ({
      _id: row._id, kind: 'expense', expenseType: row.type, date: row.date,
      memberName: row.type === 'Single' ? nameOf(row) : 'Mess', description: row.description, amount: row.amount,
    })),
    ...deposits.map((row) => ({
      _id: row._id, kind: 'deposit', date: row.date, memberName: nameOf(row), description: 'Deposit', amount: row.amount,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

async function daybook(actor: Actor): Promise<T.Daybook | null> {
  requireMess(actor);
  requireTab(actor, 'history');
  const month = await activeMonth(actor.mess.id);
  if (!month) return null;
  const { users, meals, expenses: spent, deposits } = await sharedRows(actor, month);
  const names = new Map(users.map((user) => [String(user._id), user.name as string]));
  // Someone who left the mess keeps their name in the entries of this month.
  const owners = [...spent.flatMap((row) => [row.userId, ...(row.sharedBetween ?? [])]), ...deposits.map((row) => row.userId), ...meals.map((row) => row.userId)];
  const left = [...new Set(owners.filter(Boolean).map(String))].filter((userId) => !names.has(userId));
  if (left.length) for (const user of await User.find({ _id: { $in: left } }).select('name').lean<any[]>()) names.set(String(user._id), user.name);
  const nameOf = (userId: unknown) => names.get(String(userId)) ?? 'Former member';
  const line = (row: any, kind: T.DaybookKind, amount: number, people: unknown[], text = ''): T.DaybookLine =>
    ({ day: dayKey(row.date), kind, text, people: people.map(nameOf), amount });
  /** Names are of use only when not everyone shares the cost. */
  const sharers = (row: any): unknown[] => {
    if (row.type === 'Single') return [row.userId];
    const some = new Set((row.type === 'Joint' ? row.sharedBetween ?? [] : []).map(String));
    return users.every((user) => some.has(String(user._id))) ? [] : [...some];
  };
  const lines = [
    ...spent.map((row) => line(row, row.type, row.amount, sharers(row), row.description)),
    ...deposits.map((row) => line(row, 'Deposit', row.amount, [row.userId])),
    ...meals.filter((row) => row.mealCount > 0).map((row) => line(row, 'Meals', row.mealCount, [row.userId])),
  ];
  return { monthName: month.name, lines: lines.sort((a, b) => a.day.localeCompare(b.day)) };
}

async function reports(actor: Actor) {
  requireMess(actor);
  requireTab(actor, 'history');
  const rows = await Month.find({ messId: actor.mess.id }).sort({ createdAt: -1 }).lean<any[]>();
  return Promise.all(rows.map(async (month) => reportOf(await sharedRows(actor, month))));
}

async function chat(actor: Actor) {
  requireMess(actor);
  const messId = actor.mess.id;
  const latest = (filter: object, limit: number) =>
    ChatMessage.find({ messId, ...filter })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('senderId', PERSON)
      .populate('receiverId', PERSON)
      .lean()
      .then((rows) => rows.reverse());
  const [group, direct] = await Promise.all([
    latest({ isGroup: true }, 100),
    latest({ isGroup: false, $or: [{ senderId: actor.id }, { receiverId: actor.id }] }, 300),
  ]);
  return { group, direct, groupRead: actor.lastGroupChatRead };
}

async function subscription(actor: Actor) {
  requireMess(actor);
  const [mess, history, request, platform] = await Promise.all([
    Mess.findById(actor.mess.id).select('subscriptionExpiresAt').lean<any>(),
    subscriptionHistory(actor.mess.id),
    SubscriptionRequest.findOne({ messId: actor.mess.id }).select('-messages').sort({ createdAt: -1 }).lean(),
    getPlatform(),
  ]);
  const expiresAt: Date | null = mess.subscriptionExpiresAt ?? null;
  const active = isSubscribed(mess);
  return {
    active,
    expired: !active && !!expiresAt,
    expiresAt,
    request,
    // Who at support made a change is not for the mess.
    history: history.map((row) => ({ ...row, by: '' })),
    plans: platform.plans,
    paymentNumber: platform.paymentNumber,
  };
}

async function bazaar(actor: Actor) {
  requireMess(actor);
  const month = await activeMonth(actor.mess.id);
  return month ? schedulesFor(month._id) : [];
}

async function manageMonths(actor: Actor) {
  requireManager(actor);
  return months(actor);
}

export const queries: Record<string, (actor: Actor, params: URLSearchParams) => unknown> = {
  me, home, live, members, months: manageMonths, expenses, notices, ledger, daybook, reports, chat, subscription, bazaar, insights, polls,
  ...adminQueries,
  ...supportQueries,
};

/** Data that changes only with the user, the mess or the day, so the browser's copy can be checked by its tag. */
export const TAGGED = new Set(['me', 'home', 'live', 'members', 'months', 'expenses', 'notices', 'ledger', 'daybook', 'reports', 'chat', 'bazaar', 'insights', 'polls']);
