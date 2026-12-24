import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { after } from 'next/server';
import Notification from '@/models/Notification';
import User from '@/models/User';
import { touch } from './platform';
import { push } from './push';

/** Who is making the current change. They do not need a notification about it. */
export const actorStore = new AsyncLocalStorage<string>();

interface Target {
  /** Everyone in this mess, or just the context when userId is set. */
  messId?: string;
  /** One person only. */
  userId?: string;
}

/** The page that shows what a notification is about. */
const PAGES: Record<string, string> = {
  'Bazaar date request': '/bazaar', 'Bazaar duty': '/bazaar', 'Bazaar list ready': '/bazaar', 'Shopping list': '/',
  'New notice': '/notice', "Today's menu": '/', 'New poll': '/polls',
  'Meal request': '/', 'Meal request approved': '/', 'Meal request rejected': '/', 'Meals added': '/', 'Meals changed': '/',
  'New expense': '/ledger', 'Expense changed': '/ledger', 'Money deposited': '/ledger', 'Deposit changed': '/ledger',
  'Meals deleted': '/ledger', 'Expenses deleted': '/ledger', 'Deposits deleted': '/ledger',
  'Request to join': '/members', 'Member removed': '/members', 'New manager': '/members', 'Permissions changed': '/',
  'Subscription active': '/subscription', 'Payment rejected': '/subscription', 'Message from support': '/subscription',
  'New payment': '/admin/payments', 'Subscription message': '/admin/payments', 'New mess': '/admin/messes', 'New sign-up': '/admin/users',
};

/** A failed notification must never undo the work it reports on. */
export async function notify(title: string, message: string, target: Target) {
  try {
    const url = PAGES[title] ?? '/';
    const actorId = actorStore.getStore();
    // The person who did it has it in the list, already read.
    const row = await Notification.create({ title, message, url, ...target, readBy: actorId ? [actorId] : [] });
    if (target.messId) await touch(target.messId);
    // Sent after the reply, so nobody waits for the notification servers.
    after(async () => {
      const people = target.userId
        ? [target.userId]
        : (await User.find({ messId: target.messId, role: { $ne: 'Pending' } }).distinct('_id')).map(String);
      await push(people.filter((person) => person !== actorId), { title, body: message, url, tag: String(row._id) });
    });
  } catch (error) {
    console.error('Notification failed', error);
  }
}

export async function notifySuperAdmins(title: string, message: string) {
  const admins = await User.find({ role: 'Super Admin' }).select('_id').lean();
  await Promise.all(admins.map((admin) => notify(title, message, { userId: String(admin._id) })));
}
