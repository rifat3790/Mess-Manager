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

async function sync({ force = false }: { force?: boolean }) {
  const { auth, sdk } = await loadAuth();
  await auth.authStateReady();
  if (!auth.currentUser) throw new SignedOutError(t`Log in again.`);

  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: await auth.currentUser.getIdToken(force), name: signupName }),
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 410) {
    // The account is gone, so this phone must not stay signed in.
    const message = translate(body.error);
    await clearSession();
    await sdk.signOut(auth);
    toast.error(message, { id: 'removed', duration: 8000 });
    throw new SignedOutError(message);
  }
  if (!response.ok) throw new UserError(body.error ? translate(body.error) : t`Could not reach the server.`);

  localStorage.setItem(EXPIRY_KEY, String(body.expiresAt));
  if (!force && remaining() < MARGIN_MS) await sync({ force: true });
}

export async function clearSession() {
  localStorage.removeItem(EXPIRY_KEY);
  await fetch('/api/session', { method: 'DELETE' }).catch(() => {});
}

export async function fetchData<T>(key: string, retry = true): Promise<T> {
  await ensureSession();
  const response = await fetch(`/api/data/${key}`);
  if (response.ok) return response.json();
  if (response.status === 401 && retry) {
    await syncSession({ force: true });
    return fetchData(key, false);
  }
  const body = await response.json().catch(() => ({}));
  throw new UserError(body.error ? translate(body.error) : t`Could not load the data.`);
}
