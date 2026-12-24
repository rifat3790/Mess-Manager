'use server';

import type { Role } from '@/lib/types';
import Mess from '@/models/Mess';
import User from '@/models/User';
import { notify } from '@/server/notify';
import { id, oneOf, run, text } from '@/server/run';
import { AppError, requireSuperAdmin } from '@/server/session';

export async function setMessStatus(messId: string, status: 'Active' | 'Suspended') {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const mess = await Mess.findByIdAndUpdate(id(messId), { status: oneOf(status, ['Active', 'Suspended'] as const) });
    if (!mess) throw new AppError('মেসটি পাওয়া যায়নি।');
  });
}

export async function setUserRole(userId: string, role: Role) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const next = oneOf(role, ['Super Admin', 'Manager', 'Member', 'Pending'] as const);
    if (id(userId) === actor.id) throw new AppError('নিজের রোল বদলানো যাবে না।');
    const user = await User.findById(userId);
    if (!user) throw new AppError('ইউজার পাওয়া যায়নি।');
    if ((next === 'Manager' || next === 'Member') && !user.messId) throw new AppError('ইউজারটি কোনো মেসে যুক্ত নন।');
    user.role = next;
    await user.save();
  });
}

export async function broadcast(title: string, message: string, messId?: string) {
  return run(async (actor) => {
    requireSuperAdmin(actor);
    const heading = text(title, 'শিরোনাম', 120);
    const body = text(message, 'বার্তা', 1000);
    const targets = messId ? [id(messId)] : (await Mess.find().distinct('_id')).map(String);
    await Promise.all(targets.map((target) => notify(heading, body, { messId: target })));
  });
}
