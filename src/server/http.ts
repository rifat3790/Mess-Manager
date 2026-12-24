import 'server-only';
import { type NextRequest, NextResponse } from 'next/server';
import { actorStore } from './notify';
import { type Actor, AppError, getActor } from './session';

const MAX_BODY = 64_000;
type Body = Record<string, unknown>;

export function failure(error: unknown) {
  if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error(error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}

/** Another website must not be able to act with this person's cookie. */
function requireOwnSite(request: NextRequest) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) throw new AppError('Invalid request.', 403);
}

/**
 * A POST route where `type` in the body picks the work. Unlike server actions, these run side by
 * side, which messages and calls need.
 */
export function endpoint(works: Record<string, (actor: Actor, body: Body) => Promise<object | void>>) {
  return async (request: NextRequest) => {
    try {
      requireOwnSite(request);
      const raw = await request.text();
      if (raw.length > MAX_BODY) throw new AppError('Invalid request.', 413);
      let body: Body;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new AppError('Invalid request.');
      }
      const type = String(body?.type);
      if (!Object.hasOwn(works, type)) throw new AppError('Invalid request.');
      const actor = await getActor();
      const result = await actorStore.run({ id: actor.id }, () => works[type](actor, body));
      return NextResponse.json(result ?? {});
    } catch (error) {
      return failure(error);
    }
  };
}
