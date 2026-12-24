'use server';

import { dayKey, dayStart } from '@/lib/dates';
import { num } from '@/lib/format';
import type { Permissions } from '@/lib/types';
import BazaarSchedule from '@/models/BazaarSchedule';
import Deposit from '@/models/Deposit';
import MealRequest from '@/models/MealRequest';
import Month from '@/models/Month';
import User from '@/models/User';
import { publish, userChannel } from '@/server/hub';
import { notify } from '@/server/notify';
import { id, run } from '@/server/run';
import { AppError, type MessActor, requireManager, requireSubscription, toPermissions } from '@/server/session';
import { lockMess, standing } from '@/server/standing';
import { inTransaction } from '@/server/subscription';

const LEAVE = { $unset: { messId: '' }, $set: { role: 'Pending', permissions: toPermissions() } };

const inMess = (actor: MessActor, userId: unknown, role: string) => ({ _id: id(userId), messId: actor.mess.id, role });

export async function approveMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Pending'), { role: 'Member' });
    if (!user) throw new AppError('This request no longer exists.');
    await notify('Welcome to the mess', `Your request to join ${actor.mess.name} was approved.`, { userId, messId: actor.mess.id });
    await notify('New member', `${user.name} joined the mess.`, { messId: actor.mess.id });
  });
}

export async function rejectMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const user = await User.findOneAndUpdate(inMess(actor, userId, 'Pending'), LEAVE);
    if (!user) throw new AppError('This request no longer exists.');
    await notify('Request rejected', `${actor.mess.name} did not accept your request to join.`, { userId }, '/');
  });
}

const ENTRIES = 'This member has meals or costs this month. Start a new month with balances brought forward first.';

/**
 * Takes a member out of the mess. Their login stays, so that they can join another one.
 * Everything of theirs in the active month must be zero, or the accounts of the others would change.
 */
export async function removeMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    const filter = inMess(actor, userId, 'Member');
    const messId = actor.mess.id;
    const user = await inTransaction(async (session) => {
      await lockMess(messId, session);
      const { meals, personal, shared, deposit } = await standing(messId, userId, session);
      if (meals || personal || shared) throw new AppError(ENTRIES);
      if (deposit) throw new AppError('This member still has a balance. Settle it first.');
      const found = await User.findOneAndUpdate(filter, LEAVE, { session });
      if (!found) throw new AppError('This member could not be found.');
      // What was still planned for them must not turn into meals or duties later.
      const monthId = { $in: await Month.find({ messId }).session(session).distinct('_id') };
      await MealRequest.deleteMany({ monthId, userId, status: 'Pending' }, { session });
      await BazaarSchedule.deleteMany({ monthId, userId, status: { $ne: 'Completed' } }, { session });
      return found;
    });
    publish([userChannel(userId)], { kind: 'note' }, `left:${userId}:${Date.now()}`);
    await notify('Member removed', `${user.name} is no longer in this mess.`, { messId });
    await notify('Removed from the mess', `You are no longer in ${actor.mess.name}.`, { userId }, '/');
  });
}

/** The money has changed hands: writes the opposite of the balance into the accounts, so that it becomes zero. */
export async function settleMember(userId: string) {
  return run(async (actor) => {
    requireManager(actor);
    requireSubscription(actor);
    const filter = inMess(actor, userId, 'Member');
    const messId = actor.mess.id;
    const { name, amount } = await inTransaction(async (session) => {
      await lockMess(messId, session);
      const user = await User.findOne(filter).select('name').session(session).lean<{ name: string }>();
      if (!user) throw new AppError('This member could not be found.');
      const { monthId, meals, personal, shared, deposit } = await standing(messId, userId, session);
      if (meals || personal || shared) throw new AppError(ENTRIES);
      if (!deposit) throw new AppError('This balance is already zero.');
      await Deposit.create([{ monthId, userId, amount: -deposit, date: dayStart(dayKey()) }], { session });
      return { name: user.name, amount: deposit };
    });
    const taka = num(Math.abs(amount), 2);
    await notify('Balance settled', amount > 0 ? `${name} got ৳${taka} back. The balance is now zero.` : `${name} paid ৳${taka}. The balance is now zero.`, { messId });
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
