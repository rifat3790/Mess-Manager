'use server';

import { randomInt } from 'node:crypto';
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
import User from '@/models/User';
import { notify, notifySuperAdmins } from '@/server/notify';
import { id, run, text } from '@/server/run';
import { type Actor, AppError, requireManager } from '@/server/session';

// Letters and digits that are hard to confuse when someone reads the code aloud.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TABS: TabKey[] = ['addMeal', 'addExpense', 'addDeposit', 'history', 'ledger'];

function requireNoMess(actor: Actor) {
  if (actor.isSuperAdmin) throw new AppError('সুপার অ্যাডমিন কোনো মেসে যোগ দিতে পারেন না।');
  if (actor.mess) throw new AppError('আপনি আগে থেকেই একটি মেসের সাথে যুক্ত।');
}

async function newCode() {
  for (;;) {
    const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    if (!(await Mess.exists({ code }))) return code;
  }
}

export async function createMess(name: string) {
  return run(async (actor) => {
    requireNoMess(actor);
    const mess = await Mess.create({ name: text(name, 'মেসের নাম', 60), code: await newCode(), creatorId: actor.id });
    await User.updateOne({ _id: actor.id }, { messId: mess._id, role: 'Manager' });
    await notifySuperAdmins('নতুন মেস', `${actor.name} "${mess.name}" নামে একটি মেস খুলেছেন।`);
  });
}

export async function joinMess(code: string) {
  return run(async (actor) => {
    requireNoMess(actor);
    const mess = await Mess.findOne({ code: text(code, 'মেস কোড', 6).toUpperCase() }).lean();
    if (!mess) throw new AppError('এই কোডে কোনো মেস পাওয়া যায়নি।');
    await User.updateOne({ _id: actor.id }, { messId: mess._id, role: 'Pending' });
    const managers = await User.find({ messId: mess._id, role: 'Manager' }).select('_id').lean();
    await Promise.all(
      managers.map((manager) =>
        notify('যোগ দেওয়ার অনুরোধ', `${actor.name} মেসে যোগ দিতে চান। সদস্য তালিকা থেকে মঞ্জুর করুন।`, {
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
    if (actor.role !== 'Pending' || !actor.mess) throw new AppError('কোনো অপেক্ষমাণ অনুরোধ নেই।');
    await User.updateOne({ _id: actor.id, role: 'Pending' }, { $unset: { messId: '' } });
  });
}

export async function updateMess(changes: { name?: string; visibleTabs?: Partial<VisibleTabs> }) {
  return run(async (actor) => {
    requireManager(actor);
    const set: Record<string, unknown> = {};
    if (changes?.name !== undefined) set.name = text(changes.name, 'মেসের নাম', 60);
    for (const tab of TABS) {
      const value = changes?.visibleTabs?.[tab];
      if (typeof value === 'boolean') set[`visibleTabs.${tab}`] = value;
    }
    await Mess.updateOne({ _id: actor.mess.id }, { $set: set });
  });
}

export async function deleteMess(confirmation: string) {
  return run(async (actor) => {
    requireManager(actor);
    if (confirmation !== actor.mess.name) throw new AppError('মেসের নাম মেলেনি।');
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
    ]);
    await Month.deleteMany({ messId });
    await User.updateMany({ messId, role: { $ne: 'Super Admin' } }, { $unset: { messId: '', permissions: '' }, $set: { role: 'Pending' } });
    await User.updateMany({ messId }, { $unset: { messId: '' } });
    await Mess.deleteOne({ _id: messId });
  });
}
