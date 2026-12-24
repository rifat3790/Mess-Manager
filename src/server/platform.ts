import 'server-only';
import { PAYMENT_NUMBER, PLANS } from '@/lib/config';
import type { PlatformSettings } from '@/lib/types';
import AdminLog from '@/models/AdminLog';
import Mess from '@/models/Mess';
import Platform from '@/models/Platform';
import { messChannel, publish } from './hub';
import type { Actor } from './session';

const FRESH_MS = 15_000;
/** Actions and routes are separate bundles, so the copy they share is kept on globalThis. */
const store = globalThis as { platformCopy?: { at: number; value: Promise<PlatformSettings> } };

async function load(): Promise<PlatformSettings> {
  const row = await Platform.findById('platform').lean<Partial<PlatformSettings>>();
  return {
    paymentNumber: row?.paymentNumber || PAYMENT_NUMBER,
    plans: row?.plans?.length ? row.plans.map(({ months, price }) => ({ months, price })) : [...PLANS],
    signupsOpen: row?.signupsOpen !== false,
    trialDays: row?.trialDays ?? 0,
    announcement: row?.announcement ?? '',
  };
}

/** Read on nearly every request, so each server keeps a copy for a few seconds. */
export function getPlatform() {
  if (!store.platformCopy || Date.now() - store.platformCopy.at > FRESH_MS) {
    const value = load();
    store.platformCopy = { at: Date.now(), value };
    value.catch(forgetPlatform);
  }
  return store.platformCopy.value;
}
export const forgetPlatform = () => {
  store.platformCopy = undefined;
};

export async function log(actor: Actor, action: string, detail = '') {
  await AdminLog.create({ actorId: actor.id, actorName: actor.name, action, detail });
}

/**
 * Every change to a mess raises a counter. The counter is part of the ETag, so a browser that asks
 * again gets "nothing new" without any of the accounts being read. Connected browsers are told at once.
 */
export async function touch(messId: unknown, counter: Counter = 'rev') {
  const mess = await Mess.findByIdAndUpdate(messId, { $inc: { [counter]: 1 } }, { returnDocument: 'after' }).select(counter).lean();
  if (mess) publish([messChannel(messId)], { kind: KINDS[counter] }, `${messId}:${counter}:${mess[counter]}`);
}
export type Counter = 'rev' | 'chatRev' | 'noteRev';
const KINDS = { rev: 'all', chatRev: 'chat', noteRev: 'note' } as const;
