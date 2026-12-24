'use server';

import { randomInt } from 'node:crypto';
import { changeEnd } from '@/lib/subscription';
import type { TabKey, VisibleTabs } from '@/lib/types';
import BazaarChecklist from '@/models/BazaarChecklist';
import BazaarSchedule from '@/models/BazaarSchedule';
import ChatMessage from '@/models/ChatMessage';
import Contact from '@/models/Contact';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import Menu from '@/models/Menu';
import Mess from '@/models/Mess';
import Month from '@/models/Month';
import Notice from '@/models/Notice';
import Notification from '@/models/Notification';
import Poll from '@/models/Poll';
import SubscriptionLog from '@/models/SubscriptionLog';
import User from '@/models/User';
import { notify, notifySuperAdmins } from '@/server/notify';
import { getPlatform } from '@/server/platform';
import { id, run, text } from '@/server/run';
import { type Actor, AppError, requireManager } from '@/server/session';

// Letters and digits that are hard to confuse when someone reads the code aloud.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TABS: TabKey[] = ['addMeal', 'addExpense', 'addDeposit', 'history', 'ledger'];

function requireNoMess(actor: Actor) {
  if (actor.isSuperAdmin) throw new AppError('A super admin cannot join a mess.');
  if (actor.mess) throw new AppError('You already belong to a mess.');
}

async function newCode() {
  for (;;) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    if (!(await Mess.exists({ code }))) return code;
  }
}

/** New messes can start with free days, set in the admin panel. */
async function startTrial(messId: unknown) {
  const { trialDays } = await getPlatform();
  const end = trialDays > 0 && changeEnd(null, { type: 'days', days: trialDays });
  if (!end) return;
  await Mess.updateOne({ _id: messId }, { subscriptionStatus: 'Active', subscriptionExpiresAt: end });
  await SubscriptionLog.create({ messId, kind: 'trial', after: end, days: trialDays });
}

export async function createMess(name: string) {
  return run(async (actor) => {
    requireNoMess(actor);
    const mess = await Mess.create({ name: text(name, 'Mess name', 60), code: await newCode(), creatorId: actor.id });
    await startTrial(mess._id);
    await User.updateOne({ _id: actor.id }, { messId: mess._id, role: 'Manager' });
    await notifySuperAdmins('New mess', `${actor.name} opened a mess named "${mess.name}".`);
  });
}

export async function joinMess(code: string) {
  return run(async (actor) => {
    requireNoMess(actor);
    const mess = await Mess.findOne({ code: text(code, 'Mess code', 6).toUpperCase() }).lean();
    if (!mess) throw new AppError('No mess has this code.');
    await User.updateOne({ _id: actor.id }, { messId: mess._id, role: 'Pending' });
    const managers = await User.find({ messId: mess._id, role: 'Manager' }).select('_id').lean();
    await Promise.all(
      managers.map((manager) =>
        notify('Request to join', `${actor.name} wants to join the mess. Approve them from the member list.`, {
          userId: String(manager._id),
          messId: String(mess._id),
        }),
      ),
    );
  });
}

/** Withdraws a join request that has not been approved yet, for example after a wrong code. */
export async function cancelJoin() {
  return run(async (actor) => {
    if (actor.role !== 'Pending' || !actor.mess) throw new AppError('There is no request waiting.');
    await User.updateOne({ _id: actor.id, role: 'Pending' }, { $unset: { messId: '' } });
  });
}

export async function updateMess(changes: { name?: string; mealCutoff?: string; visibleTabs?: Partial<VisibleTabs> }) {
  return run(async (actor) => {
    requireManager(actor);
    const set: Record<string, unknown> = {};
    if (changes?.name !== undefined) set.name = text(changes.name, 'Mess name', 60);
    if (changes?.mealCutoff !== undefined) {
      if (!/^$|^([01]\d|2[0-3]):[0-5]\d$/.test(changes.mealCutoff)) throw new AppError('Choose a valid time.');
      set.mealCutoff = changes.mealCutoff;
    }
    for (const tab of TABS) {
      const value = changes?.visibleTabs?.[tab];
      if (typeof value === 'boolean') set[`visibleTabs.${tab}`] = value;
    }
    if (!Object.keys(set).length) return;
    await Mess.updateOne({ _id: actor.mess.id }, { $set: set });
    await notify('Mess settings changed', 'The manager changed the settings of the mess.', { messId: actor.mess.id });
  });
}

export async function deleteMess(confirmation: string) {
  return run(async (actor) => {
    requireManager(actor);
    if (confirmation !== actor.mess.name) throw new AppError('The mess name does not match.');
    const messId = id(actor.mess.id);
    const monthId = { $in: await Month.find({ messId }).distinct('_id') };
    await Promise.all([
      Meal.deleteMany({ monthId }),
      Expense.deleteMany({ monthId }),
      Deposit.deleteMany({ monthId }),
      MealRequest.deleteMany({ monthId }),
      BazaarSchedule.deleteMany({ monthId }),
      BazaarChecklist.deleteMany({ messId }),
      ChatMessage.deleteMany({ messId }),
      Contact.deleteMany({ messId }),
      Menu.deleteMany({ messId }),
      Notice.deleteMany({ messId }),
      Notification.deleteMany({ messId }),
      Poll.deleteMany({ messId }),
      SubscriptionLog.deleteMany({ messId }),
    ]);
    await Month.deleteMany({ messId });
    const people = await User.find({ messId, _id: { $ne: actor.id } }).select('_id').lean();
    await User.updateMany({ messId, role: { $ne: 'Super Admin' } }, { $unset: { messId: '', permissions: '' }, $set: { role: 'Pending' } });
    await User.updateMany({ messId }, { $unset: { messId: '' } });
    await Mess.deleteOne({ _id: messId });
    await Promise.all(people.map((person) => notify('Mess deleted', `${actor.mess.name} was deleted by the manager.`, { userId: String(person._id) }, '/')));
  });
}
