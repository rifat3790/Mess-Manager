import 'server-only';
import type { ChangeStream } from 'mongodb';
import mongoose from 'mongoose';
import type { LiveEvent } from '@/lib/types';

/*
 * Tells connected browsers at once that something changed. For a mess only the kind of change is
 * sent, and the browser then loads what it is allowed to see. Messages and calls go to named people.
 *
 * A change made by this server is passed on directly. Changes made by other servers arrive
 * through a MongoDB change stream, one for the whole server.
 */
type Listener = (event: LiveEvent) => void;
interface Hub {
  channels: Map<string, Set<Listener>>;
  /** Changes already passed on, because the change stream reports our own as well. */
  seen: Set<string>;
  stream?: ChangeStream;
  opening?: boolean;
  timer?: ReturnType<typeof setTimeout>;
}
// Actions and routes are separate bundles, so they meet on globalThis.
const store = globalThis as { liveHub?: Hub };
const hub: Hub = (store.liveHub ??= { channels: new Map(), seen: new Set() });

const RETRY_MS = 15_000;
const IDLE_MS = 60_000;
const MAX_SEEN = 5000;

export const messChannel = (id: unknown) => `mess:${id}`;
export const userChannel = (id: unknown) => `user:${id}`;

export function publish(channels: string[], event: LiveEvent, change: string) {
  if (hub.seen.has(change)) return;
  hub.seen.add(change);
  if (hub.seen.size > MAX_SEEN) hub.seen.delete(hub.seen.values().next().value!);
  for (const channel of channels) hub.channels.get(channel)?.forEach((listener) => listener(event));
}

export function subscribe(channels: string[], listener: Listener) {
  for (const channel of channels) {
    if (!hub.channels.has(channel)) hub.channels.set(channel, new Set());
    hub.channels.get(channel)!.add(listener);
  }
  void open();
  return () => {
    for (const channel of channels) {
      const listeners = hub.channels.get(channel);
      listeners?.delete(listener);
      if (listeners?.size === 0) hub.channels.delete(channel);
    }
    if (hub.channels.size === 0) later(IDLE_MS);
  };
}

/** Opens the stream again after a problem, or closes it when nobody has been listening for a while. */
function later(delay: number) {
  clearTimeout(hub.timer);
  hub.timer = setTimeout(() => {
    if (hub.channels.size > 0) return void open();
    void hub.stream?.close().catch(() => {});
    hub.stream = undefined;
  }, delay);
  hub.timer.unref?.();
}

const COUNTERS = { rev: 'all', chatRev: 'chat', noteRev: 'note' } as const;

async function open() {
  if (hub.stream || hub.opening) return;
  hub.opening = true;
  try {
    const stream = mongoose.connection.db!.watch(
      [
        {
          $match: {
            $or: [
              { 'ns.coll': 'messes', operationType: { $in: ['update', 'replace', 'delete'] } },
              { 'ns.coll': 'signals', operationType: 'insert' },
              // The ones that belong to a mess raise a counter of that mess.
              { 'ns.coll': 'notifications', operationType: 'insert', 'fullDocument.messId': null },
            ],
          },
        },
        { $project: { ns: 1, documentKey: 1, 'fullDocument.userId': 1, 'fullDocument.to': 1, 'fullDocument.event': 1, 'updateDescription.updatedFields': 1 } },
      ],
      { maxAwaitTimeMS: 10_000, batchSize: 100 },
    );
    hub.stream = stream;
    stream.on('change', (event) => {
      const change = event as unknown as {
        _id: { _data: string }; ns: { coll: string }; documentKey: { _id: unknown };
        fullDocument?: { userId?: unknown; to?: string[]; event?: LiveEvent }; updateDescription?: { updatedFields?: Record<string, unknown> };
      };
      const id = String(change.documentKey._id);
      const row = change.fullDocument;
      if (change.ns.coll === 'notifications') return publish([userChannel(row?.userId)], { kind: 'note' }, `note:${id}`);
      if (change.ns.coll === 'signals') return row?.event && publish(row.to!.map(userChannel), row.event, `signal:${id}`);
      const fields = Object.entries(change.updateDescription?.updatedFields ?? {});
      const counted = fields.filter(([name]) => name in COUNTERS);
      for (const [name, value] of counted) publish([messChannel(id)], { kind: COUNTERS[name as keyof typeof COUNTERS] }, `${id}:${name}:${value}`);
      if (counted.length !== fields.length || !fields.length) publish([messChannel(id)], { kind: 'all' }, change._id._data);
    });
    const lost = () => {
      if (hub.stream !== stream) return;
      hub.stream = undefined;
      void stream.close().catch(() => {});
      later(RETRY_MS);
    };
    stream.on('error', lost);
    stream.on('close', lost);
  } catch (error) {
    console.error('Live updates from other servers are off', (error as Error).message);
    later(RETRY_MS);
  } finally {
    hub.opening = false;
  }
}
