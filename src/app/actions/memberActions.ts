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
    if (!user) throw new AppError('This request no longer exists.');
    await notify('Welcome to the mess', `Your request to join ${actor.mess.name} was approved.`, { userId, messId: actor.mess.id });
  });
}

export async function rejectMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Pending'), LEAVE);
    if (!user) throw new AppError('This request no longer exists.');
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
          stat.totalMeal !== 0 && 'Meals',
          stat.deposit !== 0 && 'Deposits',
          stat.singleCost !== 0 && 'Personal expenses',
          stat.jointCost !== 0 && 'Shared expenses',
        ].filter(Boolean)
      : [];
    if (reasons.length) {
      throw new AppError(`This member still has entries this month (${reasons.join(', ')}). Clear them first.`);
    }
    const user = await User.findOneAndUpdate(filter, LEAVE);
    if (!user) throw new AppError('This member could not be found.');
    await notify('Member removed', `${user.name} is no longer in this mess.`, { messId: actor.mess.id });
  });
}

export async function setPermissions(userId: string, permissions: Permissions) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Member'), { permissions: toPermissions(permissions) });
    if (!user) throw new AppError('This member could not be found.');
    await notify('Permissions changed', 'The manager changed what you can manage.', { userId, messId: actor.mess.id });
  });
}

export async function changeManager(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Member'), { role: 'Manager' });
    if (!user) throw new AppError('This member could not be found.');
    await User.updateMany({ messId: actor.mess.id, role: 'Manager', _id: { $ne: user._id } }, { role: 'Member' });
    await notify('New manager', `${user.name} is now the manager of the mess.`, { messId: actor.mess.id });
  });
}
