import 'server-only';
import { after } from 'next/server';
import { Types } from 'mongoose';
import type { CallInfo } from '@/lib/types';
import Call from '@/models/Call';
import ChatMessage from '@/models/ChatMessage';
import { memberIds, PERSON } from './chat';
import { touch } from './platform';
import { push } from './push';
import { id } from './run';
import { type Actor, AppError, type MessActor, requireMess } from './session';
import { tell } from './signal';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Body = Record<string, unknown>;

/** Everyone sends sound to everyone else, so a phone can only handle a small group. */
const MAX_PEOPLE = 8;
const RING_MS = 45_000;
/** Someone who has not reported for this long has lost the connection or closed the browser. */
const GONE_MS = 75_000;
const MAX_STARTS = 12;

const alive = (person: { seenAt: Date }) => Date.now() - new Date(person.seenAt).getTime() < GONE_MS;
const deviceOf = (value: unknown) => {
  if (typeof value !== 'string' || !/^[\w-]{8,64}$/.test(value)) throw new AppError('Invalid request.');
  return value;
};
const everyone = (call: any): string[] => [...new Set([call.callerId?._id ?? call.callerId, ...call.invited].map(String))];
const without = (people: string[], person: string) => people.filter((other) => other !== person);
const forMe = (actor: MessActor) => ({ messId: actor.mess.id, endedAt: null, $or: [{ callerId: actor.id }, { invited: new Types.ObjectId(actor.id) }] });

/** A public server helps two phones find each other. A relay (TURN) is needed on some mobile networks. */
function iceServers() {
  const list = (value?: string) => (value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
  const relay = list(process.env.TURN_URLS);
  return [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    ...(relay.length ? [{ urls: relay, username: process.env.TURN_USERNAME ?? '', credential: process.env.TURN_CREDENTIAL ?? '' }] : []),
  ];
}

const view = (call: any): CallInfo => ({
  _id: String(call._id), isGroup: call.isGroup, caller: { ...call.callerId, _id: String(call.callerId._id) },
  people: call.people.filter(alive).map((person: any) => String(person.userId)),
  invited: call.invited.map(String),
});

/** Ends a call once, tells everyone and leaves a line in the chat. */
async function finish(callId: unknown, reason: 'ended' | 'declined' | 'missed' = 'ended') {
  const call = await Call.findOneAndUpdate({ _id: callId, endedAt: null }, { endedAt: new Date(), people: [] }, { returnDocument: 'after' }).populate('callerId', PERSON).lean<any>();
  if (!call?.callerId) return;
  tell(everyone(call), { kind: 'call', type: 'ended', callId: String(call._id), reason });
  const answered = !!call.answeredAt;
  await ChatMessage.create({
    messId: call.messId, senderId: call.callerId._id, receiverId: call.isGroup ? undefined : call.invited[0], isGroup: call.isGroup,
    message: 'Audio call', isRead: answered || reason === 'declined',
    call: { answered, seconds: answered ? Math.round((call.endedAt.getTime() - call.answeredAt.getTime()) / 1000) : 0 },
  });
  await touch(call.messId, 'chatRev');
  if (!answered && reason !== 'declined' && !call.isGroup) {
    after(() => push(call.invited.map(String), { title: call.callerId.name, body: 'Missed audio call', url: `/chat?with=${call.callerId._id}`, tag: `call-${call._id}` }));
  }
}

/** Calls whose people all lost their connection. */
async function sweep(messId: string) {
  const calls = await Call.find({ messId, endedAt: null }).lean<any[]>();
  await Promise.all(calls.filter((call) => !call.people.some(alive)).map((call) => finish(call._id)));
}

async function leaveOthers(actor: MessActor) {
  const calls = await Call.find({ messId: actor.mess.id, endedAt: null, 'people.userId': actor.id }).select('_id').lean<any[]>();
  for (const call of calls) await depart(actor, String(call._id));
}

export async function start(actor: Actor, body: Body) {
  requireMess(actor);
  const device = deviceOf(body.device);
  const isGroup = body.room === 'group';
  const partner = isGroup ? null : id(body.room);
  if (partner === actor.id) throw new AppError('Invalid request.');
  await Promise.all([sweep(actor.mess.id), leaveOthers(actor)]);

  // Someone already started it, or both people are calling each other at the same moment.
  const same = await Call.findOne({ messId: actor.mess.id, endedAt: null, isGroup, ...(isGroup ? {} : { callerId: partner, invited: actor.id }) }).select('_id').lean<any>();
  if (same) return enter(actor, String(same._id), device);

  const [ids, busy, recent] = await Promise.all([
    memberIds(actor.mess.id),
    partner ? Call.findOne({ messId: actor.mess.id, endedAt: null, 'people.userId': partner }).select('people').lean<any>() : null,
    Call.countDocuments({ messId: actor.mess.id, callerId: actor.id, createdAt: { $gt: new Date(Date.now() - 300_000) } }),
  ]);
  if (partner && !ids.includes(partner)) throw new AppError('This person is not in the mess.');
  if (busy) throw new AppError('This person is in another call.');
  if (recent >= MAX_STARTS) throw new AppError('Too many calls. Wait a few minutes.');
  const invited = partner ? [partner] : without(ids, actor.id);
  if (!invited.length) throw new AppError('There is nobody to call yet.');

  const call = (await Call.create({ messId: actor.mess.id, callerId: actor.id, isGroup, invited, people: [{ userId: actor.id, device, seenAt: new Date() }] })).toObject();
  const info = view({ ...call, callerId: { _id: actor.id, name: actor.name, role: actor.role, photoURL: actor.photoURL } });
  tell(invited, { kind: 'call', type: 'ring', call: info });
  after(() => push(invited, {
    title: isGroup ? `${actor.name} (${actor.mess.name})` : actor.name, body: isGroup ? 'Incoming group call' : 'Incoming audio call',
    url: '/chat', tag: `call-${info._id}`, call: true,
  }));
  return { call: info, peers: [], iceServers: iceServers() };
}

async function enter(actor: MessActor, callId: string, device: string) {
  const me = new Types.ObjectId(actor.id);
  const others = { $filter: { input: '$people', cond: { $ne: ['$$this.userId', me] } } };
  // One step, so that of two people who join together each knows who was first. The later one connects.
  const before = await Call.findOneAndUpdate(
    { ...forMe(actor), _id: callId, $expr: { $lt: [{ $size: others }, MAX_PEOPLE] } },
    [{
      $set: {
        people: { $concatArrays: [others, [{ userId: me, device, seenAt: '$$NOW' }]] },
        answeredAt: { $ifNull: ['$answeredAt', { $cond: [{ $eq: ['$callerId', me] }, null, '$$NOW'] }] },
      },
    }],
    { updatePipeline: true, returnDocument: 'before' },
  ).populate('callerId', PERSON).lean<any>();
  if (!before?.callerId) {
    const full = await Call.exists({ ...forMe(actor), _id: callId });
    throw new AppError(full ? 'This call is full.' : 'This call has ended.');
  }
  const info = view(before);
  const peers = without(info.people, actor.id);
  // Stops the ringing on this person's other devices.
  tell([actor.id], { kind: 'call', type: 'answered', callId, device });
  tell(before.isGroup ? without(everyone(before), actor.id) : peers, { kind: 'call', type: 'joined', callId, userId: actor.id });
  return { call: { ...info, people: [...peers, actor.id] }, peers, iceServers: iceServers() };
}

export async function join(actor: Actor, body: Body) {
  requireMess(actor);
  const callId = id(body.callId);
  const device = deviceOf(body.device);
  const others = await Call.find({ messId: actor.mess.id, endedAt: null, 'people.userId': actor.id, _id: { $ne: callId } }).select('_id').lean<any[]>();
  for (const call of others) await depart(actor, String(call._id));
  return enter(actor, callId, device);
}

/** Leaves the call. The last person, or either side of a direct call, ends it. */
async function depart(actor: MessActor, callId: string, device?: string) {
  const call = await Call.findOneAndUpdate(
    { ...forMe(actor), _id: callId, people: { $elemMatch: { userId: actor.id, ...(device ? { device } : {}) } } },
    { $pull: { people: { userId: actor.id } } },
    { returnDocument: 'after' },
  ).lean<any>();
  if (!call) return;
  if (!call.isGroup || !call.people.some(alive)) return finish(callId, call.answeredAt ? 'ended' : 'missed');
  tell(everyone(call), { kind: 'call', type: 'left', callId, userId: actor.id });
}

export async function leave(actor: Actor, body: Body) {
  requireMess(actor);
  await depart(actor, id(body.callId), deviceOf(body.device));
}

export async function decline(actor: Actor, body: Body) {
  requireMess(actor);
  const callId = id(body.callId);
  const call = await Call.findOne({ ...forMe(actor), _id: callId }).select('isGroup answeredAt').lean<any>();
  if (!call) return;
  if (!call.isGroup && !call.answeredAt) return finish(callId, 'declined');
  tell([actor.id], { kind: 'call', type: 'answered', callId, device: '' });
}

/** Passes connection details from one phone to another in the same call. */
export async function signal(actor: Actor, body: Body) {
  requireMess(actor);
  const callId = id(body.callId);
  const to = id(body.to);
  const both = await Call.exists({ ...forMe(actor), _id: callId, 'people.userId': { $all: [actor.id, to] } });
  if (!both) throw new AppError('This call has ended.', 410);
  tell([to], { kind: 'call', type: 'signal', callId, from: actor.id, data: body.data as never });
}

/** Sent every few seconds. It keeps the person in the call and returns who else is there. */
export async function beat(actor: Actor, body: Body) {
  requireMess(actor);
  const device = deviceOf(body.device);
  const call = await Call.findOneAndUpdate(
    { ...forMe(actor), _id: id(body.callId), people: { $elemMatch: { userId: actor.id, device } } },
    { $set: { 'people.$[mine].seenAt': new Date() } },
    { arrayFilters: [{ 'mine.device': device }], returnDocument: 'after' },
  ).lean<any>();
  if (!call) return { ended: true };
  const gone = call.people.filter((person: any) => !alive(person)).map((person: any) => person.userId);
  if (gone.length) await Call.updateOne({ _id: call._id }, { $pull: { people: { userId: { $in: gone } } } });
  return { people: call.people.filter(alive).map((person: any) => String(person.userId)) };
}

/** A call that is ringing for this person, and the group call that is going on. For a page that has just opened. */
export async function current(actor: Actor) {
  if (!actor.mess || actor.role === 'Pending' || actor.mess.suspended) return {};
  const calls = await Call.find({ ...forMe(actor as MessActor) }).sort({ createdAt: -1 }).populate('callerId', PERSON).lean<any[]>();
  const running = calls.filter((call) => call.callerId && call.people.some(alive));
  const ringing = running.find((call) => {
    const mine = String(call.callerId._id) === actor.id || call.people.some((person: any) => String(person.userId) === actor.id);
    return !mine && (call.isGroup || !call.answeredAt) && Date.now() - call.createdAt.getTime() < RING_MS;
  });
  const group = running.find((call) => call.isGroup);
  if (running.length < calls.length) after(() => sweep(actor.mess!.id));
  return { ringing: ringing && view(ringing), group: group && view(group) };
}
