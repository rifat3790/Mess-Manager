import 'server-only';
import { after } from 'next/server';
import { Types } from 'mongoose';
import ChatMessage from '@/models/ChatMessage';
import User from '@/models/User';
import { touch } from './platform';
import { push } from './push';
import { id, text } from './run';
import { type Actor, AppError, type MessActor, requireMess } from './session';
import { tell } from './signal';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const PERSON = 'name role photoURL';
const PAGE = 50;
const GROUP = 'group';

export const memberIds = (messId: string) =>
  User.find({ messId, role: { $ne: 'Pending' }, blocked: { $ne: true } }).distinct('_id').then((ids) => ids.map(String));

/** The other person of a direct chat, or null for the group. */
async function partnerOf(actor: MessActor, room: unknown) {
  if (room === GROUP) return null;
  const partner = await User.findOne({ _id: id(room), messId: actor.mess.id, role: { $ne: 'Pending' }, blocked: { $ne: true } }).select(PERSON).lean<any>();
  if (!partner || String(partner._id) === actor.id) throw new AppError('This person is not in the mess.');
  return partner;
}

const inRoom = (actor: MessActor, room: string) => ({
  messId: actor.mess.id,
  ...(room === GROUP
    ? { isGroup: true }
    : { isGroup: false, $or: [{ senderId: actor.id, receiverId: id(room) }, { senderId: id(room), receiverId: actor.id }] }),
});

export function clientId(value: unknown) {
  if (typeof value !== 'string' || !/^[\w-]{8,64}$/.test(value)) throw new AppError('Invalid request.');
  return value;
}

export async function send(actor: Actor, body: Record<string, unknown>) {
  requireMess(actor);
  const message = text(body.text, 'Message', 2000);
  const room = body.room as string;
  const [partner, ids, original] = await Promise.all([
    partnerOf(actor, room),
    room === GROUP ? memberIds(actor.mess.id) : null,
    body.replyTo ? ChatMessage.findOne({ _id: id(body.replyTo), ...inRoom(actor, room), deletedAt: null }).populate('senderId', 'name').lean<any>() : null,
  ]);
  const row = {
    _id: new Types.ObjectId(), messId: actor.mess.id, senderId: actor.id, receiverId: partner?._id, isGroup: !partner, isRead: false,
    message, clientId: clientId(body.clientId), createdAt: new Date(),
    replyTo: original ? { _id: original._id, name: original.senderId?.name ?? '', text: original.message.slice(0, 140) } : undefined,
  };
  try {
    await ChatMessage.create(row);
  } catch (error) {
    // Sent again after a lost connection. The first copy is already there.
    if ((error as { code?: number }).code === 11000) return {};
    throw error;
  }
  const saved = {
    ...row,
    senderId: { _id: actor.id, name: actor.name, role: actor.role, photoURL: actor.photoURL },
    receiverId: partner,
  };
  const people = ids ?? [actor.id, String(partner._id)];
  tell(people, { kind: 'message', message: saved as never });
  after(async () => {
    await touch(actor.mess.id, 'chatRev');
    const others = people.filter((person) => person !== actor.id);
    await push(others, partner
      ? { title: actor.name, body: message, url: `/chat?with=${actor.id}`, tag: `chat-${actor.id}` }
      : { title: `${actor.name} (${actor.mess.name})`, body: message, url: '/chat', tag: 'chat-group' });
  });
  return { message: saved };
}

export async function read(actor: Actor, body: Record<string, unknown>) {
  requireMess(actor);
  if (body.room === GROUP) {
    await User.updateOne({ _id: actor.id }, { lastGroupChatRead: new Date() });
    return;
  }
  const from = id(body.room);
  const { modifiedCount } = await ChatMessage.updateMany(
    { messId: actor.mess.id, isGroup: false, senderId: from, receiverId: actor.id, isRead: { $ne: true } }, { isRead: true },
  );
  if (!modifiedCount) return;
  tell([from], { kind: 'read', by: actor.id });
  await touch(actor.mess.id, 'chatRev');
}

export async function typing(actor: Actor, body: Record<string, unknown>) {
  requireMess(actor);
  const partner = await partnerOf(actor, body.room);
  const people = partner ? [String(partner._id)] : (await memberIds(actor.mess.id)).filter((person) => person !== actor.id);
  tell(people, { kind: 'typing', by: actor.id, name: actor.name, room: partner ? actor.id : GROUP });
}

/** Takes back one's own message for everyone. */
export async function remove(actor: Actor, body: Record<string, unknown>) {
  requireMess(actor);
  const messageId = id(body.messageId);
  const row = await ChatMessage.findOneAndUpdate(
    { _id: messageId, messId: actor.mess.id, senderId: actor.id, call: null, deletedAt: null },
    { message: ' ', deletedAt: new Date(), $unset: { replyTo: '' } },
  );
  if (!row) throw new AppError('This message could not be found.');
  await ChatMessage.updateMany({ messId: actor.mess.id, 'replyTo._id': messageId }, { 'replyTo.text': '' });
  await touch(actor.mess.id, 'chatRev');
}

export async function older(actor: Actor, room: string, before: string) {
  requireMess(actor);
  const date = new Date(before);
  if (Number.isNaN(date.getTime())) throw new AppError('Invalid request.');
  const rows = await ChatMessage.find({ ...inRoom(actor, room), createdAt: { $lt: date } })
    .sort({ createdAt: -1 }).limit(PAGE).populate('senderId', PERSON).populate('receiverId', PERSON).lean();
  return { messages: rows.reverse(), more: rows.length === PAGE };
}

/** When each member last had the app open. */
export async function presence(actor: Actor) {
  requireMess(actor);
  const rows = await User.find({ messId: actor.mess.id, lastSeen: { $ne: null } }).select('lastSeen').lean<any[]>();
  return Object.fromEntries(rows.map((row) => [String(row._id), row.lastSeen]));
}
