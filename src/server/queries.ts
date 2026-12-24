import 'server-only';
import mongoose, { Types } from 'mongoose';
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
import SubscriptionRequest from '@/models/SubscriptionRequest';
import User from '@/models/User';
import { buildReport } from './accounting';
import {
  type Actor, AppError, type MessActor, isSubscribed, requireManager, requireMess, requirePermission, requireSuperAdmin, toPermissions,
} from './session';

/* Queries return Mongo documents. NextResponse.json turns ids and dates into the strings lib/types describes. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const PERSON = 'name role photoURL';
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
  User.find({ messId, role: { $ne: 'Pending' } }).select('name role').sort({ name: 1 }).lean<any[]>();

export async function monthReport(messId: string, month?: any): Promise<T.MonthReport | null> {
  const target = month ?? (await activeMonth(messId));
  if (!target) return null;
  const monthId = target._id;
  const [users, meals, expenses, deposits] = await Promise.all([
    activeUsers(messId),
    Meal.find({ monthId }).select('userId mealCount').lean<any[]>(),
    Expense.find({ monthId }).select('type amount userId sharedBetween').lean<any[]>(),
    Deposit.find({ monthId }).select('userId amount').lean<any[]>(),
  ]);
  return buildReport(target, users, meals, expenses, deposits);
}

function me(actor: Actor) {
  return {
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
      visibleTabs: actor.mess.visibleTabs,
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
    raters: ratings.map((rating) => ({ name: rating.userId?.name ?? 'সদস্য', ...slotCounts(rating) })),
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

  const [report, schedules, checklist, contacts, notices, menu, mealsToday, mealsTomorrow, mealRequests] =
    await Promise.all([
      month ? monthReport(messId, month) : null,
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
    ]);

  return {
    report, schedules, checklist, contacts, notices, menu, mealRequests,
    myMeals: { today: mealsToday, tomorrow: mealsTomorrow },
  };
}

async function live(actor: Actor) {
  const mine: any = { userId: oid(actor.id) };
  const messWide = actor.mess && actor.role !== 'Pending' && !actor.isSuperAdmin;
  const filter = messWide ? { $or: [mine, { messId: actor.mess!.id, userId: null }] } : mine;

  const [notifications, direct, group] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(30).lean<any[]>(),
    actor.mess
      ? ChatMessage.countDocuments({ messId: actor.mess.id, isGroup: false, receiverId: actor.id, isRead: { $ne: true } })
      : 0,
    messWide
      ? ChatMessage.countDocuments({
          messId: actor.mess!.id, isGroup: true, senderId: { $ne: actor.id }, createdAt: { $gt: actor.lastGroupChatRead },
        })
      : 0,
  ]);

  return {
    unreadChat: direct + group,
    notifications: notifications.map((row) => ({
      _id: row._id,
      title: withoutEmoji(row.title),
      message: withoutEmoji(row.message),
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
  return rows.map((row) => ({ ...row, permissions: toPermissions(row.permissions) }));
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
  if (actor.role === 'Member' && actor.mess.visibleTabs[tab] === false) throw new AppError('ম্যানেজার এই পেজটি বন্ধ রেখেছেন।', 403);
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
  const nameOf = (row: any) => row.userId?.name ?? 'সাবেক সদস্য';
  return [
    ...meals.map((row) => ({
      _id: row._id, kind: 'meal', date: row.date, memberName: nameOf(row),
      description: 'দৈনিক মিল', amount: row.mealCount, slots: slotCounts(row),
    })),
    ...expenseRows.map((row) => ({
      _id: row._id, kind: 'expense', expenseType: row.type, date: row.date,
      memberName: row.type === 'Single' ? nameOf(row) : 'মেস', description: row.description, amount: row.amount,
    })),
    ...deposits.map((row) => ({
      _id: row._id, kind: 'deposit', date: row.date, memberName: nameOf(row), description: 'টাকা জমা', amount: row.amount,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

async function reports(actor: Actor) {
  requireMess(actor);
  requireTab(actor, 'history');
  const rows = await Month.find({ messId: actor.mess.id }).sort({ createdAt: -1 }).lean<any[]>();
  return Promise.all(rows.map((month) => monthReport(actor.mess.id, month)));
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
  return { group, direct };
}

async function subscription(actor: Actor) {
  requireMess(actor);
  const [mess, request] = await Promise.all([
    Mess.findById(actor.mess.id).lean<any>(),
    SubscriptionRequest.findOne({ messId: actor.mess.id }).sort({ createdAt: -1 }).lean(),
  ]);
  const expiresAt = mess.subscriptionExpiresAt ? new Date(mess.subscriptionExpiresAt) : null;
  const active = isSubscribed(mess);
  return {
    active,
    expired: !active && !!expiresAt,
    expiresAt,
    daysLeft: active && expiresAt ? Math.ceil((expiresAt.getTime() - Date.now()) / 86_400_000) : 0,
    request,
  };
}

async function admin(actor: Actor) {
  requireSuperAdmin(actor);
  const sum = (model: mongoose.Model<any>, field: string) =>
    model.aggregate([{ $group: { _id: null, sum: { $sum: `$${field}` } } }]).then((rows) => rows[0]?.sum ?? 0);

  const [messes, users, requests, meals, deposits, spent, stats] = await Promise.all([
    Mess.find().populate('creatorId', 'name email').sort({ createdAt: -1 }).lean<any[]>(),
    User.find().select('name email role messId createdAt').populate('messId', 'name').sort({ createdAt: -1 }).lean<any[]>(),
    SubscriptionRequest.find()
      .populate('messId', 'name code')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    sum(Meal, 'mealCount'),
    sum(Deposit, 'amount'),
    sum(Expense, 'amount'),
    mongoose.connection.db!.stats(),
  ]);

  const memberCount = new Map<string, number>();
  for (const user of users) {
    const key = user.messId && String(user.messId._id);
    if (key) memberCount.set(key, (memberCount.get(key) ?? 0) + 1);
  }

  return {
    totals: { messes: messes.length, users: users.length, meals, deposits, expenses: spent },
    messes: messes.map((mess) => ({
      _id: mess._id,
      name: mess.name,
      code: mess.code,
      status: mess.status ?? 'Active',
      createdAt: mess.createdAt,
      memberCount: memberCount.get(String(mess._id)) ?? 0,
      creator: mess.creatorId && { name: mess.creatorId.name, email: mess.creatorId.email },
      subscriptionExpiresAt: mess.subscriptionExpiresAt ?? null,
      subscribed: isSubscribed(mess),
    })),
    users: users.map((user) => ({
      _id: user._id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt,
      messName: user.messId?.name ?? null,
    })),
    requests,
    db: {
      dataSize: stats.dataSize, storageSize: stats.storageSize, indexSize: stats.indexSize,
      objects: stats.objects, collections: stats.collections,
    },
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

export const queries = {
  me, home, live, members, months: manageMonths, expenses, notices, ledger, reports, chat, subscription, admin, bazaar,
};
