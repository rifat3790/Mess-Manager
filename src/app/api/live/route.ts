import type { NextRequest } from 'next/server';
import User from '@/models/User';
import { failure } from '@/server/http';
import { messChannel, subscribe, userChannel } from '@/server/hub';
import { getActor } from '@/server/session';

/** Hosts such as Vercel end long requests. The browser connects again by itself. */
export const maxDuration = 300;
const LIFE_MS = 285_000;
const BEAT_MS = 20_000;
/** How often the time of the last visit is saved. */
const SEEN_MS = 120_000;

/** An open connection that says when something changed. */
export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    const channels = [userChannel(actor.id), ...(actor.mess ? [messChannel(actor.mess.id)] : [])];
    const encoder = new TextEncoder();
    let stop = () => {};
    const body = new ReadableStream({
      start(controller) {
        const send = (text: string) => {
          try {
            controller.enqueue(encoder.encode(text));
          } catch {
            stop();
          }
        };
        const leave = subscribe(channels, (event) => send(`data: ${JSON.stringify(event)}\n\n`));
        const beat = setInterval(() => send('data: beat\n\n'), BEAT_MS);
        const saveSeen = () => void User.updateOne({ _id: actor.id }, { lastSeen: new Date() }).catch(() => {});
        saveSeen();
        const seen = setInterval(saveSeen, SEEN_MS);
        const end = setTimeout(() => stop(), LIFE_MS);
        stop = () => {
          stop = () => {};
          leave();
          clearInterval(beat);
          clearInterval(seen);
          clearTimeout(end);
          try {
            controller.close();
          } catch {
            // The browser has already gone.
          }
        };
        request.signal.addEventListener('abort', () => stop());
        send('retry: 1000\ndata: beat\n\n');
      },
      cancel: () => stop(),
    });
    return new Response(body, {
      // no-transform also keeps the server from holding the text back to compress it.
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' },
    });
  } catch (error) {
    return failure(error);
  }
}
