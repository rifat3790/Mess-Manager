'use server';

import { num } from '@/lib/format';
import type { PlatformSettings, Role } from '@/lib/types';
import Mess from '@/models/Mess';
import Platform from '@/models/Platform';
import User from '@/models/User';
import { notify } from '@/server/notify';
import { forgetPlatform, log, touch } from '@/server/platform';
import { id, number, oneOf, run, text } from '@/server/run';
import { AppError, requireSuperAdmin } from '@/server/session';

export async function setMessStatus(messId: string, status: 'Active' | 'Suspended') {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const next = oneOf(status, ['Active', 'Suspended'] as const);
    const mess = await Mess.findByIdAndUpdate(id(messId), { status: next });
    if (!mess) throw new AppError('This mess could not be found.');
    await log(actor, next === 'Active' ? 'Mess reopened' : 'Mess suspended', mess.name);
  });
}

async function otherUser(actorId: string, userId: string) {
  if (id(userId) === actorId) throw new AppError('You cannot change your own role.');
  const user = await User.findById(userId);
  if (!user) throw new AppError('This user could not be found.');
  return user;
}

export async function setUserRole(userId: string, role: Role) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const next = oneOf(role, ['Super Admin', 'Manager', 'Member', 'Pending'] as const);
    const user = await otherUser(actor.id, userId);
    if ((next === 'Manager' || next === 'Member') && !user.messId) throw new AppError('This user is not in any mess.');
    user.role = next;
    await user.save();
    if (user.messId) await touch(user.messId);
    await log(actor, 'Role changed', `${user.name}: ${next}`);
  });
}

/** A blocked person is signed out everywhere and cannot come back until unblocked. */
export async function setUserBlocked(userId: string, blocked: boolean) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const user = await otherUser(actor.id, userId);
    user.blocked = blocked === true;
    await user.save();
    await log(actor, blocked === true ? 'User blocked' : 'User unblocked', `${user.name} (${user.email})`);
  });
}

export async function broadcast(title: string, message: string, messId?: string) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const heading = text(title, 'Title', 120);
    const body = text(message, 'Message text', 1000);
    const targets = messId ? [id(messId)] : (await Mess.find().distinct('_id')).map(String);
    await Promise.all(targets.map((target) => notify(heading, body, { messId: target })));
    await log(actor, 'Message sent', `${heading} (${num(targets.length)})`);
  });
}

export async function savePlatform(input: PlatformSettings) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const paymentNumber = text(input?.paymentNumber, 'Payment number', 20);
    if (!/^\+?[\d\s-]{6,20}$/.test(paymentNumber)) throw new AppError('Enter a valid phone number.');
    if (!Array.isArray(input.plans) || !input.plans.length || input.plans.length > 12) throw new AppError('Keep between 1 and 12 plans.');
    const plans = input.plans
      .map((plan) => ({ months: Math.round(number(plan?.months, 'Months', 1, 24)), price: number(plan?.price, 'Price', 1, 1_000_000) }))
      .sort((a, b) => a.months - b.months);
    if (new Set(plans.map((plan) => plan.months)).size !== plans.length) throw new AppError('Two plans have the same length.');
    const announcement = typeof input.announcement === 'string' ? input.announcement.trim().slice(0, 300) : '';
    await Platform.updateOne(
      { _id: 'platform' },
      {
        paymentNumber, plans, announcement,
        signupsOpen: input.signupsOpen === true,
        trialDays: Math.round(number(input.trialDays, 'Free days', 0, 90)),
        updatedAt: new Date(),
      },
      { upsert: true },
    );
    forgetPlatform();
    await log(actor, 'Website settings changed');
  });
}
