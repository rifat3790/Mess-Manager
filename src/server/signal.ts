import 'server-only';
import { after } from 'next/server';
import { Types } from 'mongoose';
import type { LiveEvent } from '@/lib/types';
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
