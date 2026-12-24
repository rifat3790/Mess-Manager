import 'server-only';
import mongoose, { type Model, Types } from 'mongoose';
import { addDays, dayKey, dayStart } from '@/lib/dates';
import type { AdminInsights, AdminSystem } from '@/lib/types';
import AdminLog from '@/models/AdminLog';
import ChatMessage from '@/models/ChatMessage';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import Mess from '@/models/Mess';
import Month from '@/models/Month';
import PushDevice from '@/models/PushDevice';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import User from '@/models/User';
import { buildDays, buildReport } from './accounting';
import { getPlatform } from './platform';
import { type Actor, AppError, requireSuperAdmin } from './session';
import { subscriptionHistory } from './subscription';

/* eslint-disable @typescript-eslint/no-explicit-any */

const TZ = 'Asia/Dhaka';
const MONTHS_SHOWN = 12;
const DAYS_SHOWN = 30;

async function admin(actor: Actor) {
  requireSuperAdmin(actor);
  const [messes, users, requests, lastMeals] = await Promise.all([
    Mess.find().populate('creatorId', 'name email').sort({ createdAt: -1 }).lean<any[]>(),
    User.find().select('name email role photoURL blocked messId createdAt').populate('messId', 'name').sort({ createdAt: -1 }).lean<any[]>(),
    SubscriptionRequest.find().select('-messages').populate('messId', 'name code').populate('userId', 'name email').sort({ createdAt: -1 }).limit(300).lean(),
    Meal.aggregate([
      { $group: { _id: '$monthId', last: { $max: '$date' } } },
      { $lookup: { from: Month.collection.name, localField: '_id', foreignField: '_id', as: 'month' } },
      { $unwind: '$month' },
      { $group: { _id: '$month.messId', last: { $max: '$last' } } },
    ]),
  ]);
  const last = new Map(lastMeals.map((row) => [String(row._id), row.last]));
  const count = new Map<string, number>();
  for (const user of users) {
    const key = user.messId && String(user.messId._id);
    if (key) count.set(key, (count.get(key) ?? 0) + 1);
  }
  return {
    messes: messes.map((mess) => ({
      _id: mess._id, name: mess.name, code: mess.code, status: mess.status ?? 'Active', createdAt: mess.createdAt,
      memberCount: count.get(String(mess._id)) ?? 0,
      creator: mess.creatorId && { name: mess.creatorId.name, email: mess.creatorId.email },
      subscriptionExpiresAt: mess.subscriptionExpiresAt ?? null,
      lastMeal: last.get(String(mess._id)) ?? null,
    })),
    users: users.map((user) => ({
      _id: user._id, name: user.name, email: user.email, role: user.role, photoURL: user.photoURL,
      blocked: user.blocked === true, createdAt: user.createdAt, messId: user.messId?._id ?? null, messName: user.messId?.name ?? null,
    })),
    requests,
  };
}

const byDate = (format: string, field: string) => ({ $dateToString: { format, date: `$${field}`, timezone: TZ } });

async function adminInsights(actor: Actor): Promise<AdminInsights> {
  requireSuperAdmin(actor);
  const today = dayKey();
  const months = Array.from({ length: MONTHS_SHOWN }, (_, index) => {
    const [year, month] = today.split('-').map(Number);
    return new Date(Date.UTC(year, month - MONTHS_SHOWN + index, 1)).toISOString().slice(0, 7);
  });
  const firstDay = addDays(today, 1 - DAYS_SHOWN);
  const inMonths = { $gte: dayStart(`${months[0]}-01`) };
  const inDays = { $gte: dayStart(firstDay), $lt: dayStart(addDays(today, 1)) };

  const total = (model: Model<any>, field: string) =>
    model.aggregate([{ $group: { _id: null, sum: { $sum: `$${field}` } } }]).then((rows) => rows[0]?.sum ?? 0);
  const perMonth = (model: Model<any>) =>
    model.aggregate([{ $match: { createdAt: inMonths } }, { $group: { _id: byDate('%Y-%m', 'createdAt'), n: { $sum: 1 } } }]);
  const perDay = (model: Model<any>, field: string, sum: unknown) =>
    model.aggregate([{ $match: { [field]: inDays } }, { $group: { _id: byDate('%Y-%m-%d', field), n: { $sum: sum } } }]);
  const paid = (group: unknown) =>
    SubscriptionRequest.aggregate([
      { $match: { status: 'Approved' } },
      { $group: { _id: group, count: { $sum: 1 }, total: { $sum: '$amount' } } },
      { $sort: { total: -1 } },
    ]);

  const [meals, deposits, expenses, messages, devices, users, messes, revenue, methods, plans, mealDays, chatDays, spentDays, top] =
    await Promise.all([
      total(Meal, 'mealCount'), total(Deposit, 'amount'), total(Expense, 'amount'),
      ChatMessage.estimatedDocumentCount(), PushDevice.estimatedDocumentCount(),
      perMonth(User), perMonth(Mess),
      paid({ $dateToString: { format: '%Y-%m', date: { $ifNull: ['$approvedAt', '$createdAt'] }, timezone: TZ } }), paid('$paymentMethod'), paid('$months'),
      perDay(Meal, 'date', '$mealCount'), perDay(ChatMessage, 'createdAt', 1), perDay(Expense, 'date', '$amount'),
      Meal.aggregate([
        { $match: { date: inDays } },
        { $group: { _id: '$monthId', meals: { $sum: '$mealCount' } } },
        { $lookup: { from: Month.collection.name, localField: '_id', foreignField: '_id', as: 'month' } },
        { $unwind: '$month' },
        { $group: { _id: '$month.messId', meals: { $sum: '$meals' } } },
        { $sort: { meals: -1 } },
        { $limit: 6 },
        { $lookup: { from: Mess.collection.name, localField: '_id', foreignField: '_id', as: 'mess' } },
        { $unwind: '$mess' },
        { $project: { meals: 1, name: '$mess.name' } },
      ]),
    ]);

  const pick = (rows: any[], key: string, field = 'n') => rows.find((row) => row._id === key)?.[field] ?? 0;
  return {
    totals: { meals, deposits, expenses, messages, devices, revenue: revenue.reduce((sum, row) => sum + row.total, 0) },
    months: months.map((month) => ({
      month, users: pick(users, month), messes: pick(messes, month),
      revenue: pick(revenue, month, 'total'), payments: pick(revenue, month, 'count'),
    })),
    days: Array.from({ length: DAYS_SHOWN }, (_, index) => {
      const day = addDays(firstDay, index);
      return { day, meals: pick(mealDays, day), messages: pick(chatDays, day), spent: pick(spentDays, day) };
    }),
    methods: methods.map((row) => ({ label: row._id, count: row.count, total: row.total })),
    plans: plans.map((row) => ({ months: row._id, count: row.count, total: row.total })).sort((a, b) => a.months - b.months),
    topMesses: top,
  };
}

async function adminMess(actor: Actor, params: URLSearchParams) {
  requireSuperAdmin(actor);
  const id = params.get('id') ?? '';
  if (!Types.ObjectId.isValid(id)) throw new AppError('Invalid request.');
  const [members, month, history] = await Promise.all([
    User.find({ messId: id }).select('name email role').sort({ name: 1 }).lean<any[]>(),
    Month.findOne({ messId: id, isActive: true }).sort({ createdAt: -1 }).lean<any>(),
    subscriptionHistory(id),
  ]);
  if (!month) return { members, history, report: null, days: [] };
  const where = { monthId: month._id };
  const [meals, expenses, deposits] = await Promise.all([
    Meal.find(where).lean<any[]>(), Expense.find(where).lean<any[]>(), Deposit.find(where).lean<any[]>(),
  ]);
  return {
    members, history,
    report: buildReport(month, members.filter((user) => user.role !== 'Pending'), meals, expenses, deposits),
    days: buildDays(month, meals, expenses, deposits, ''),
  };
}

/** What would go away with this person, for the question before deleting. */
async function adminUser(actor: Actor, params: URLSearchParams) {
  requireSuperAdmin(actor);
  const id = params.get('id') ?? '';
  if (!Types.ObjectId.isValid(id)) throw new AppError('Invalid request.');
  const user = await User.findById(id).select('messId role').lean<any>();
  // Already deleted, for example a moment ago by the open question itself.
  if (!user) return { meals: 0, deposits: 0, expenses: 0, messages: 0, heirs: [] };
  const [meals, deposits, expenses, messages, others] = await Promise.all([
    Meal.countDocuments({ userId: id }), Deposit.countDocuments({ userId: id }), Expense.countDocuments({ type: 'Single', userId: id }),
    ChatMessage.countDocuments({ $or: [{ senderId: id }, { receiverId: id }] }),
    user.messId && user.role === 'Manager'
      ? User.find({ messId: user.messId, _id: { $ne: user._id }, role: { $in: ['Manager', 'Member'] } }).select('name role').sort({ name: 1 }).lean<any[]>()
      : [],
  ]);
  // Without a manager nobody could run the mess, so someone has to take over first.
  const heirs = others.some((other) => other.role === 'Manager') ? [] : others.map(({ _id, name }) => ({ _id, name }));
  return { meals, deposits, expenses, messages, heirs };
}

async function adminLogs(actor: Actor) {
  requireSuperAdmin(actor);
  return AdminLog.find().sort({ createdAt: -1 }).limit(200).lean();
}

async function adminSettings(actor: Actor) {
  requireSuperAdmin(actor);
  return getPlatform();
}

async function adminSystem(actor: Actor): Promise<AdminSystem> {
  requireSuperAdmin(actor);
  const db = mongoose.connection.db!;
  const began = performance.now();
  await db.command({ ping: 1 });
  const latency = performance.now() - began;
  const [stats, names] = await Promise.all([db.stats(), db.listCollections({}, { nameOnly: true }).toArray()]);
  const collections = await Promise.all(
    names.map(async ({ name }) => {
      const [row] = await db.collection(name).aggregate([{ $collStats: { storageStats: {} } }]).toArray().catch(() => []);
      return { name, count: row?.storageStats?.count ?? 0, size: (row?.storageStats?.storageSize ?? 0) + (row?.storageStats?.totalIndexSize ?? 0) };
    }),
  );
  return {
    latency, uptime: process.uptime(),
    dataSize: stats.dataSize, storageSize: stats.storageSize, indexSize: stats.indexSize,
    collections: collections.sort((a, b) => b.size - a.size),
  };
}

export const adminQueries = { admin, adminInsights, adminMess, adminUser, adminLogs, adminSettings, adminSystem };
