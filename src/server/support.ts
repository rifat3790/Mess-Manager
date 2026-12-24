import 'server-only';
import { Types } from 'mongoose';
import type * as T from '@/lib/types';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import SupportMessage from '@/models/SupportMessage';
import User from '@/models/User';
import { clientId } from './chat';
import { notify, notifySuperAdmins } from './notify';
import { id, text } from './run';
import { type Actor, AppError, requireSuperAdmin } from './session';
import { tell } from './signal';

/* eslint-disable @typescript-eslint/no-explicit-any */

const MAX = 300;

const adminIds = () => User.find({ role: 'Super Admin' }).distinct('_id').then((ids) => ids.map(String));

/**
 * Messages from the time when support was part of a payment. A payment belongs to a whole mess, so
 * others may have written there too. Those lines are shown to support only.
 */
async function fromPayments(userId: string, forSupport: boolean): Promise<T.SupportMessage[]> {
  const rows = await SubscriptionRequest.find({ userId, 'messages.0': { $exists: true } }).select('messages userId').populate('userId', 'name').lean<any[]>();
  return rows.flatMap((row) =>
    row.messages
      .filter((item: any) => forSupport || item.senderRole === 'Super Admin' || item.senderName === row.userId?.name)
      .map((item: any) => ({
        _id: String(item._id), clientId: String(item._id), fromSupport: item.senderRole === 'Super Admin', text: item.text,
        createdAt: item.createdAt, isRead: true, ...(forSupport ? { senderName: item.senderName } : {}),
      })),
  );
}

async function conversation(userId: string, forSupport: boolean) {
  const [older, rows] = await Promise.all([
    fromPayments(userId, forSupport),
    SupportMessage.find({ userId }).sort({ createdAt: -1 }).limit(MAX).lean<any[]>(),
  ]);
  return [...older, ...rows].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** One's own conversation. There is no way to ask for another person's. */
const support = (actor: Actor) => conversation(actor.id, false);

async function adminSupportChat(actor: Actor, params: URLSearchParams) {
  requireSuperAdmin(actor);
  return conversation(id(params.get('id')), true);
}

/** Everyone who has written, the newest message first. */
async function adminSupport(actor: Actor) {
  requireSuperAdmin(actor);
  const [rows, old] = await Promise.all([
    SupportMessage.aggregate([
      { $sort: { userId: 1, createdAt: -1 } },
      {
        $group: {
          _id: '$userId', text: { $first: '$text' }, fromSupport: { $first: '$fromSupport' }, at: { $first: '$createdAt' },
          unread: { $sum: { $cond: [{ $or: ['$fromSupport', '$isRead'] }, 0, 1] } },
        },
      },
    ]),
    SubscriptionRequest.aggregate([
      { $match: { 'messages.0': { $exists: true } } },
      { $project: { userId: 1, last: { $last: '$messages' } } },
      { $sort: { 'last.createdAt': -1 } },
      { $group: { _id: '$userId', text: { $first: '$last.text' }, role: { $first: '$last.senderRole' }, at: { $first: '$last.createdAt' } } },
    ]),
  ]);
  const threads = new Map(old.map((row) => [String(row._id), { text: row.text, fromSupport: row.role === 'Super Admin', at: row.at, unread: 0 }]));
  for (const { _id, ...row } of rows) threads.set(String(_id), row);
  const users = await User.find({ _id: { $in: [...threads.keys()] } }).select('name email photoURL messId').populate('messId', 'name').lean<any[]>();
  return users
    .map((user) => ({ _id: String(user._id), name: user.name, email: user.email, photoURL: user.photoURL, messName: user.messId?.name ?? null, ...threads.get(String(user._id))! }))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export const supportQueries = { support, adminSupport, adminSupportChat };

export const unreadSupport = (actor: Actor) =>
  SupportMessage.countDocuments(actor.isSuperAdmin ? { fromSupport: false, isRead: false } : { userId: actor.id, fromSupport: true, isRead: false });

export async function sendSupport(actor: Actor, body: Record<string, unknown>) {
  const message = text(body.text, 'Message', 2000);
  // Only support can choose whose conversation it writes in.
  const userId = actor.isSuperAdmin ? id(body.userId) : actor.id;
  if (actor.isSuperAdmin && !(await User.exists({ _id: userId }))) throw new AppError('This user could not be found.');
  const row = {
    _id: new Types.ObjectId(), userId, fromSupport: actor.isSuperAdmin, text: message, clientId: clientId(body.clientId), isRead: false, createdAt: new Date(),
  };
  try {
    await SupportMessage.create(row);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return {};
    throw error;
  }
  tell([userId, ...(await adminIds())], { kind: 'support', userId, message: row as never });
  if (actor.isSuperAdmin) await notify('Message from support', message, { userId });
  else await notifySuperAdmins('Support message', `${actor.name}: ${message}`, `/admin/support?user=${userId}`);
  return { message: row };
}

export async function readSupport(actor: Actor, body: Record<string, unknown>) {
  const userId = actor.isSuperAdmin ? id(body.userId) : actor.id;
  const { modifiedCount } = await SupportMessage.updateMany({ userId, fromSupport: !actor.isSuperAdmin, isRead: false }, { isRead: true });
  if (!modifiedCount) return;
  await User.updateOne({ _id: actor.id }, { $inc: { readRev: 1 } });
  tell([userId, ...(await adminIds())], { kind: 'support', userId });
}
