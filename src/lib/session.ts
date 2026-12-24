import type { User } from 'firebase/auth';
import toast from 'react-hot-toast';
import { loadAuth } from './firebase';
import { t, translate } from './i18n';

const EXPIRY_KEY = 'mess_session_expiry';
const MARGIN_MS = 2 * 60_000;

/** An error whose message can be shown as it is. */
export class UserError extends Error {}
export class SignedOutError extends UserError {}

const remaining = () => Number(localStorage.getItem(EXPIRY_KEY) ?? 0) - Date.now();

let syncing: Promise<void> | null = null;
let signupName: string | undefined;

/** The name typed in the sign-up form. Set it first, because Firebase signs in before the form can reply. */
export function setSignupName(name: string | undefined) {
  signupName = name;
}

/** Gives the server a fresh login token. The server keeps it in an httpOnly cookie. */
export function syncSession(options: { force?: boolean } = {}) {
  return (syncing ??= sync(options).finally(() => {
    syncing = null;
  }));
}

/** Resolves at once while the cookie is still valid, so cached logins need no extra request. */
export const ensureSession = () => (remaining() > MARGIN_MS ? Promise.resolve() : syncSession());

/** Data that came along with the login, for the first page. */
let arrived = new Map<string, unknown>();
let arrivedAt = 0;
/** Whether this device already shows data, so that a renewed login needs to bring none. */
let hasData = false;

const RETRY_MS = [500, 1500, 3000];
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** The login itself is no longer valid, for example after the password was changed on another device. */
const ENDED = ['auth/user-token-expired', 'auth/user-disabled', 'auth/user-not-found', 'auth/invalid-user-token'];

async function leave(message: string): Promise<never> {
  const { auth, sdk } = await loadAuth();
  await clearSession();
  await sdk.signOut(auth);
  throw new SignedOutError(message);
}

/** Phones lose the connection for a moment all the time, and a server may be starting. Neither is an error yet. */
async function post(user: User, force: boolean, retries = RETRY_MS): Promise<Response> {
  let response: Response | undefined;
  try {
    const token = await user.getIdToken(force);
    response = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, name: signupName, first: !hasData }),
    });
    if (response.status < 500) return response;
  } catch (error) {
    if (ENDED.includes((error as { code?: string }).code ?? '')) return leave(t`Your session has ended. Log in again.`);
  }
  if (!retries.length) throw new UserError(response ? t`The server is busy. Try again in a moment.` : t`Check your internet connection and try again.`);
  await pause(retries[0]);
  return post(user, force, retries.slice(1));
}

async function sync({ force = false }: { force?: boolean }) {
  const { auth, sdk } = await loadAuth().catch(() => {
    throw new UserError(t`Check your internet connection and try again.`);
  });
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new SignedOutError(t`Log in again.`);

  const response = await post(user, force);
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && !force) return sync({ force: true });
  if (response.status === 410) {
    // The account is gone, so this phone must not stay signed in.
    const message = translate(body.error);
    toast.error(message, { id: 'removed', duration: 8000 });
    return leave(message);
  }
  if (response.status === 409) {
    // The address belongs to an older account. Opening the link proves that it is the same person.
    await sdk.sendEmailVerification(user).catch(() => {});
    throw new UserError(t`This email already has an account here. We sent you a link: open it, then log in again.`);
  }
  if (!response.ok) throw new UserError(body.error ? translate(body.error) : t`Could not reach the server.`);

  arrived = new Map(Object.entries(body.data ?? {}));
  arrivedAt = Date.now();
  // Counted from now, because the clock of a phone can be wrong.
  localStorage.setItem(EXPIRY_KEY, String(Date.now() + body.expiresIn));
  if (!force && remaining() < MARGIN_MS) await sync({ force: true });
}

export async function clearSession() {
  localStorage.removeItem(EXPIRY_KEY);
  hasData = false;
  arrived.clear();
  await fetch('/api/session', { method: 'DELETE' }).catch(() => {});
}

export async function fetchData<T>(key: string, retry = true): Promise<T> {
  await ensureSession();
  hasData = true;
  if (arrived.has(key) && Date.now() - arrivedAt < 10_000) {
    const data = arrived.get(key) as T;
    arrived.delete(key);
    return data;
  }
  const response = await fetch(`/api/data/${key}`).catch(() => {
    throw new UserError(t`Check your internet connection and try again.`);
  });
  if (response.ok) return response.json();
  if (response.status === 401 && retry) {
    await syncSession({ force: true });
    return fetchData(key, false);
  }
  const body = await response.json().catch(() => ({}));
  throw new UserError(body.error ? translate(body.error) : t`Could not load the data.`);
}
