import { createHash } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { dayKey } from '@/lib/dates';
import { queries, TAGGED } from '@/server/queries';
import { getPlatform } from '@/server/platform';
import { type Actor, AppError, getActor } from '@/server/session';

const MAX_AGE_MS = 10 * 60_000;

/**
 * Names one state of the data: who asks, what they may see, and how often the mess has changed.
 * It also changes with the day, and every few minutes in case the database was edited by hand.
 */
async function tagFor(key: string, actor: Actor) {
  const { lastGroupChatRead, readRev, ...person } = actor;
  const { chatRev, noteRev, ...mess } = actor.mess!;
  // A new message must not make everyone load the accounts again.
  const extra = { live: [chatRev, noteRev, lastGroupChatRead, readRev], chat: [chatRev, lastGroupChatRead], me: (await getPlatform()).announcement }[key];
  const state = [process.env.VERCEL_GIT_COMMIT_SHA, key, { ...person, mess }, extra, dayKey(), Math.floor(Date.now() / MAX_AGE_MS)];
  return `"${createHash('sha1').update(JSON.stringify(state)).digest('base64url')}"`;
}

/** All reads go through here, so the browser can load them in parallel. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await params;
    if (!Object.hasOwn(queries, key)) throw new AppError('Not found', 404);
    const actor = await getActor();
    const tag = actor.mess && TAGGED.has(key) ? await tagFor(key, actor) : null;
    const headers: Record<string, string> = tag ? { 'Cache-Control': 'private, no-cache', ETag: tag } : { 'Cache-Control': 'private, no-store' };
    // Most requests end here: nothing changed since the browser last asked.
    if (tag && request.headers.get('if-none-match')?.replace(/^W\//, '') === tag) return new NextResponse(null, { status: 304, headers });
    return NextResponse.json(await queries[key](actor, request.nextUrl.searchParams), { headers });
  } catch (error) {
    if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error(error);
    return NextResponse.json({ error: 'Could not load the data.' }, { status: 500 });
  }
}
