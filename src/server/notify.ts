import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { after } from 'next/server';
import Notification from '@/models/Notification';
import User from '@/models/User';
import { publish, userChannel } from './hub';
import { touch } from './platform';
import { push } from './push';

/** Who is making the current change, and the mess that will be marked as changed when it is done. */
export const actorStore = new AsyncLocalStorage<{ id: string; messId?: string }>();

interface Target {
  /** Everyone in this mess, or just the context when userId is set. */
  messId?: string;
  /** One person only. */
  userId?: string;
}

/** The page that shows what a notification is about. */
const PAGES: Record<string, string> = {
  'Bazaar date request': '/bazaar', 'Bazaar duty': '/bazaar', 'Bazaar list ready': '/bazaar', 'Shopping list': '/',
  'Bazaar date removed': '/bazaar', 'New notice': '/notice', 'Notice changed': '/notice', 'Notice deleted': '/notice', 'Poll closed': '/polls', 'Poll deleted': '/polls', "Today's menu": '/', 'New poll': '/polls',
  'Meal request': '/', 'Meal request approved': '/', 'Meal request rejected': '/', 'Meals added': '/', 'Meals changed': '/',
  'New expense': '/ledger', 'Expense changed': '/ledger', 'Money deposited': '/ledger', 'Deposit changed': '/ledger',
  'Meals deleted': '/ledger', 'Expenses deleted': '/ledger', 'Deposits deleted': '/ledger', 'Balance settled': '/ledger',
  'Request to join': '/members', 'New member': '/members', 'Member removed': '/members', 'New manager': '/members', 'Permissions changed': '/',
  'Subscription active': '/subscription', 'Payment rejected': '/subscription', 'Message from support': '/support',
  'New payment': '/admin/payments', 'New mess': '/admin/messes', 'New sign-up': '/admin/users',
};

/**
 * Saved and sent after the reply, so nobody waits for it. A failed notification never undoes the
 * work it reports on.
 */
export async function notify(title: string, message: string, target: Target, page?: string) {
  const actor = actorStore.getStore();
  const url = page ?? PAGES[title] ?? '/';
  after(async () => {
    try {
      // The person who did it needs no alert and has it in the list, already read.
      const row = await Notification.create({ title, message, url, ...target, readBy: actor ? [actor.id] : [] });
      const own = target.messId !== undefined && target.messId === actor?.messId;
      if (target.messId) await touch(target.messId, own ? 'noteRev' : 'rev');
      if (target.userId) await User.updateOne({ _id: target.userId }, { $inc: { readRev: 1 } });
      if (!target.messId) publish([userChannel(target.userId)], { kind: 'note' }, `note:${row._id}`);
      const people = target.userId
        ? [target.userId]
        : (await User.find({ messId: target.messId, role: { $ne: 'Pending' } }).distinct('_id')).map(String);
      await push(people.filter((person) => person !== actor?.id), { title, body: message, url, tag: String(row._id) });
    } catch (error) {
      console.error('Notification failed', error);
    }
  });
}

export async function notifySuperAdmins(title: string, message: string, page?: string) {
  const admins = await User.find({ role: 'Super Admin' }).select('_id').lean();
  await Promise.all(admins.map((admin) => notify(title, message, { userId: String(admin._id) }, page)));
}
