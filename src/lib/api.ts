import { t, translate } from './i18n';
import { ensureSession, syncSession, UserError } from './session';

/** Sends a message or a call step. An answer from the server throws a UserError, a lost connection any other error. */
export async function post<T = object>(path: string, body: object, retry = true): Promise<T> {
  await ensureSession();
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (response.ok) return response.json();
  if (response.status === 401 && retry) {
    await syncSession({ force: true });
    return post(path, body, false);
  }
  const { error } = await response.json().catch(() => ({ error: null }));
  if (!error) throw new Error(t`Could not reach the server.`);
  throw new UserError(translate(error));
}
