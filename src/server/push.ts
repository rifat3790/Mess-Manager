import 'server-only';
import webpush from 'web-push';
import { SUPPORT_EMAIL } from '@/lib/config';
import { type Language, translate } from '@/lib/i18n';
import PushDevice from '@/models/PushDevice';
import PushKey from '@/models/PushKey';

interface Keys { publicKey: string; privateKey: string }
let keys: Promise<Keys> | undefined;

async function loadKeys(): Promise<Keys> {
  const saved = await PushKey.findById('push').lean<Keys>();
  if (saved) return saved;
  // Two servers may start together. The first one to save wins and both read the result.
  await PushKey.updateOne({ _id: 'push' }, { $setOnInsert: webpush.generateVAPIDKeys() }, { upsert: true }).catch(() => {});
  return (await PushKey.findById('push').lean<Keys>())!;
}

export function pushKeys() {
  keys ??= loadKeys().catch((error) => {
    keys = undefined;
    throw error;
  });
  return keys;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  /** A newer notification with the same tag replaces the older one. */
  tag?: string;
  /** A ringing call. Useless a minute later. */
  call?: boolean;
}

/** Sends to every device of these people, each in its own language. Returns how many devices accepted it. */
export async function push(userIds: string[], message: PushMessage) {
  if (!userIds.length) return 0;
  try {
    const devices = await PushDevice.find({ userId: { $in: userIds } }).lean();
    if (!devices.length) return 0;
    const { publicKey, privateKey } = await pushKeys();
    const gone: unknown[] = [];
    let sent = 0;
    await Promise.all(
      devices.map(async (device) => {
        const language = device.language as Language;
        const payload = { ...message, title: translate(message.title, language), body: translate(message.body, language) };
        const send = () => webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys! }, JSON.stringify(payload), {
          vapidDetails: { subject: `mailto:${SUPPORT_EMAIL}`, publicKey, privateKey }, TTL: message.call ? 40 : 4 * 86_400, urgency: 'high', timeout: 8000,
        });
        const codeOf = (error: unknown) => (error as { statusCode?: number }).statusCode ?? 0;
        try {
          await send().catch(async (error) => {
            // The service of the browser was busy or not reachable for a moment.
            if (codeOf(error) && codeOf(error) !== 429 && codeOf(error) < 500) throw error;
            await new Promise((done) => setTimeout(done, 700));
            await send();
          });
          sent += 1;
        } catch (error) {
          // The app was uninstalled, notifications were turned off, or the address belongs to other keys. The app registers again when it opens.
          if ([401, 403, 404, 410].includes(codeOf(error))) gone.push(device._id);
          else console.error('Push failed', codeOf(error), (error as Error).message);
        }
      }),
    );
    if (gone.length) await PushDevice.deleteMany({ _id: { $in: gone } });
    return sent;
  } catch (error) {
    console.error('Push failed', error);
    return 0;
  }
}
