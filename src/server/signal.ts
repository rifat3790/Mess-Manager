import 'server-only';
import { after } from 'next/server';
import { Types } from 'mongoose';
import type { CallEvent, LiveEvent } from '@/lib/types';
import Signal from '@/models/Signal';
import { publish, userChannel } from './hub';

/** Sends news to the open screens of these people, and to nobody else. */
export function tell(userIds: string[], event: LiveEvent) {
  if (!userIds.length) return;
  const _id = new Types.ObjectId();
  const plain = JSON.parse(JSON.stringify(event)) as LiveEvent;
  publish(userIds.map(userChannel), plain, `signal:${_id}`);
  // For people connected to another server.
  after(() => Signal.create({ _id, to: userIds, event: plain }).catch((error) => console.error('Signal failed', error.message)));
}

/** Connection details of the last minute. A phone whose live connection was down for a moment missed them. */
export async function missedSignals(userId: string, callId: string) {
  const found = await Signal.find({ to: userId, 'event.kind': 'call', 'event.type': 'signal', 'event.callId': callId }).sort({ createdAt: 1 }).lean<{ event: Extract<CallEvent, { type: 'signal' }> }[]>();
  return found.map(({ event }) => ({ from: event.from, data: event.data }));
}
