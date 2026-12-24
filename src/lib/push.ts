import { getPushKey, removeDevice, saveDevice, sendTestNotification } from '@/app/actions/pushActions';
import { getLanguage, t } from './i18n';

export type PushState = 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on';

/** Set when someone turns notifications off themselves. Then the app does not turn them on again. */
const OFF_KEY = 'push_off';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

const subscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

export async function pushState(): Promise<PushState> {
  // On an iPhone, notifications work only in the installed app.
  if (!supported()) return isApple() ? 'install-first' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off';
}

const save = (device: PushSubscription) => {
  const { endpoint, keys } = device.toJSON();
  return saveDevice({ endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth } }, getLanguage());
};

/** Must run from a click, or the browser will not ask for permission. */
export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') return { success: false as const, error: t`Notifications were not allowed.` };
  localStorage.removeItem(OFF_KEY);
  return register();
}

async function register() {
  const result = await getPushKey();
  if (!result.success) return result;
  const registration = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: result.key };
  const device = await registration.pushManager.subscribe(options).catch(async () => {
    // Left over from other keys, for example from another copy of the website.
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    return registration.pushManager.subscribe(options);
  });
  return save(device);
}

/** Sends a notification to this person's devices. A device the server or the browser's service has lost is set up again. */
export async function testPush() {
  const first = await sendTestNotification();
  if (!first.success || first.sent) return first;
  await (await subscription())?.unsubscribe();
  const renewed = await enablePush();
  if (!renewed.success) return renewed;
  const second = await sendTestNotification();
  if (second.success && !second.sent) return { success: false as const, error: t`The notification could not be sent. Try again in a minute.` };
  return second;
}

const keyOf = (device: PushSubscription) => {
  const key = device.options.applicationServerKey;
  return key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/**
 * Runs whenever the app opens. Someone who once allowed notifications keeps getting them: after a new
 * login, when the browser has dropped or renewed the address, and when the keys have changed.
 */
export async function keepPush() {
  for (const wait of [0, 5000, 30_000]) {
    await new Promise((done) => setTimeout(done, wait));
    try {
      return await refreshPush();
    } catch {
      // The service of the browser does not answer every time.
    }
  }
}

async function refreshPush() {
  if (!supported() || Notification.permission !== 'granted' || localStorage.getItem(OFF_KEY)) return;
  const device = await subscription();
  const renew = async () => {
    const result = await register();
    if (!result.success) throw new Error(result.error);
  };
  if (!device) return renew();
  const saved = await save(device);
  if (!saved.success) throw new Error(saved.error);
  const key = keyOf(device);
  if (!key || key === saved.key) return;
  await device.unsubscribe();
  await renew();
}

export async function turnOffPush() {
  localStorage.setItem(OFF_KEY, '1');
  return disablePush();
}

/** Forgets this device, for example when someone logs out. */
export async function disablePush() {
  const device = supported() ? await subscription() : null;
  if (!device) return { success: true as const };
  const result = await removeDevice(device.endpoint);
  await device.unsubscribe();
  return result;
}
