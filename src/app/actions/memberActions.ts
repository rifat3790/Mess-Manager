'use server';

import type { Permissions } from '@/lib/types';
import User from '@/models/User';
import { notify } from '@/server/notify';
import { monthReport } from '@/server/queries';
import { id, run } from '@/server/run';
import { AppError, type MessActor, requireManager, toPermissions } from '@/server/session';

const LEAVE = { $unset: { messId: '' }, $set: { role: 'Pending', permissions: toPermissions() } };

const inMess = (actor: MessActor, userId: unknown, role: string) => ({ _id: id(userId), messId: actor.mess.id, role });

export async function approveMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Pending'), { role: 'Member' });
    if (!user) throw new AppError('অনুরোধটি আর নেই।');
    await notify('মেসে স্বাগতম', `${actor.mess.name} মেসে আপনার অনুরোধ মঞ্জুর হয়েছে।`, { userId, messId: actor.mess.id });
  });
}

export async function rejectMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Pending'), LEAVE);
    if (!user) throw new AppError('অনুরোধটি আর নেই।');
  });
}

/** Takes a member out of the mess. Their login stays, so that they can join another one. */
export async function removeMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const filter = inMess(actor, userId, 'Member');
    const report = await monthReport(actor.mess.id);
    const stat = report?.members.find((member) => member._id === userId);
    const reasons = stat
      ? [
          stat.totalMeal !== 0 && 'মিল',
          stat.deposit !== 0 && 'জমা',
          stat.singleCost !== 0 && 'ব্যক্তিগত খরচ',
          stat.jointCost !== 0 && 'যৌথ খরচ',
        ].filter(Boolean)
      : [];
    if (reasons.length) {
      throw new AppError(`চলমান মাসে এই সদস্যের হিসাব আছে (${reasons.join(', ')})। আগে সেগুলো শূন্য করুন।`);
    }
    const user = await User.findOneAndUpdate(filter, LEAVE);
    if (!user) throw new AppError('সদস্যটি পাওয়া যায়নি।');
    await notify('সদস্য বাদ দেওয়া হয়েছে', `${user.name} আর এই মেসের সদস্য নন।`, { messId: actor.mess.id });
  });
}

export async function setPermissions(userId: string, permissions: Permissions) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Member'), { permissions: toPermissions(permissions) });
    if (!user) throw new AppError('সদস্যটি পাওয়া যায়নি।');
  });
}

export async function changeManager(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Member'), { role: 'Manager' });
    if (!user) throw new AppError('সদস্যটি পাওয়া যায়নি।');
    await User.updateMany({ messId: actor.mess.id, role: 'Manager', _id: { $ne: user._id } }, { role: 'Member' });
    await notify('নতুন ম্যানেজার', `${user.name} এখন মেসের ম্যানেজার।`, { messId: actor.mess.id });
  });
}
