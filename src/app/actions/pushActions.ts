'use server';

import type { Language } from '@/lib/i18n';
import PushDevice from '@/models/PushDevice';
import { touch } from '@/server/platform';
import { push, pushKeys } from '@/server/push';
import { oneOf, run } from '@/server/run';
import { AppError } from '@/server/session';

// The server sends requests to this address, so accept only the browsers' own notification services.
const SERVICES = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;
const MAX_DEVICES = 10;

export async function getPushKey() {
  return run(async () => ({ key: (await pushKeys()).publicKey }), null);
}

export async function saveDevice(input: { endpoint: string; keys: { p256dh: string; auth: string } }, language: Language) {
  return run(async (actor) => {
    const url = URL.canParse(input?.endpoint) ? new URL(input.endpoint) : null;
    const { p256dh, auth } = input?.keys ?? {};
    if (!url || url.protocol !== 'https:' || !SERVICES.test(url.hostname) || typeof p256dh !== 'string' || typeof auth !== 'string') {
      throw new AppError('This browser is not supported.');
    }
    const { upsertedCount } = await PushDevice.updateOne(
      { endpoint: url.href },
      { $set: { userId: actor.id, keys: { p256dh, auth }, language: oneOf(language, ['en', 'bn'] as const), createdAt: new Date() } },
      { upsert: true },
    );
    // Not distinct(): it ignores skip and would name every device.
    const extra = await PushDevice.find({ userId: actor.id }).sort({ createdAt: -1 }).skip(MAX_DEVICES).select('_id').lean();
    if (extra.length) await PushDevice.deleteMany({ _id: { $in: extra.map((row) => row._id) } });
    // The manager sees who can be reached.
    if (upsertedCount && actor.mess) await touch(actor.mess.id);
    return { key: (await pushKeys()).publicKey };
  }, null);
}

export async function removeDevice(endpoint: string) {
  return run(async (actor) => {
    await PushDevice.deleteOne({ endpoint: String(endpoint), userId: actor.id });
    if (actor.mess) await touch(actor.mess.id);
  }, null);
}

export async function sendTestNotification() {
  return run(async (actor) => {
    const sent = await push([actor.id], { title: 'Notifications are on', body: 'You will hear about meals, deposits, expenses and messages here.', url: '/profile', tag: `test-${Date.now()}` });
    return { sent };
  }, null);
}
