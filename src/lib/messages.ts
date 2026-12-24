import { useCallback } from 'react';
import toast from 'react-hot-toast';
import { useSWRConfig } from 'swr';
import { post } from './api';
import { UserError } from './session';
import { createStore } from './store';
import type { Chat, ChatMessage, SupportMessage } from './types';

export const GROUP = 'group';

/** The conversation a message belongs to, seen by this person. */
export const roomOf = (message: ChatMessage, meId: string) =>
  !message.receiverId ? GROUP : (message.senderId?._id === meId ? message.receiverId._id : message.senderId?._id) ?? '';

const same = (one: { _id: string; clientId?: string }, two: { _id: string; clientId?: string }) =>
  one._id === two._id || (!!one.clientId && one.clientId === two.clientId);
export const addTo = <T extends { _id: string; clientId?: string }>(list: T[], message: T) => (list.some((item) => same(item, message)) ? list : [...list, message]);

export const addToChat = (chat: Chat, message: ChatMessage): Chat =>
  message.receiverId ? { ...chat, direct: addTo(chat.direct, message) } : { ...chat, group: addTo(chat.group, message) };

/** The conversation on screen now, so that it makes no alert. */
export const viewing = { room: '' };
export const isViewing = (room: string) => viewing.room === room && document.visibilityState === 'visible';

/* Who is typing. A new sign is sent every few seconds, so an old one simply runs out. */
const TYPING_MS = 5000;
const typing = createStore<Record<string, { name: string; by: string }>>({});
const timers = new Map<string, ReturnType<typeof setTimeout>>();
export function setTyping(room: string, person: { name: string; by: string } | null) {
  clearTimeout(timers.get(room));
  if (!person && !typing.get()[room]) return;
  typing.set((current) => {
    const next = { ...current };
    if (person) next[room] = person;
    else delete next[room];
    return next;
  });
  if (person) timers.set(room, setTimeout(() => setTyping(room, null), TYPING_MS));
}
export const useTyping = (room: string) => typing.use()[room];

/* Messages on their way. They show at once, go out in order, and are tried again after a lost connection.
   The server saves each clientId once, so trying again never makes a double. */
export interface Outgoing {
  clientId: string;
  room: string;
  text: string;
  createdAt: string;
  replyTo?: { _id: string; name: string; text: string };
  failed?: boolean;
}
const outbox = createStore<Outgoing[]>([]);
const queues = new Map<string, Promise<void>>();
const WAITS = [700, 1500, 3000, 6000, 10_000];

const change = (clientId: string, update: (item: Outgoing) => Outgoing | null) =>
  outbox.set((list) => list.flatMap((item) => (item.clientId === clientId ? (update(item) ?? []) : [item])));

async function deliver(path: string, body: object, waits = WAITS): Promise<{ message?: unknown }> {
  try {
    return await post(path, body);
  } catch (error) {
    if (error instanceof UserError || !waits.length) throw error;
    await new Promise((done) => setTimeout(done, waits[0]));
    return deliver(path, body, waits.slice(1));
  }
}

/** `room` names the conversation. For support it is `support` or `support:<user id>`. */
export function useOutbox(room: string) {
  const { mutate } = useSWRConfig();
  const waiting = outbox.use().filter((item) => item.room === room);

  const transmit = useCallback(
    (item: Outgoing) => {
      const [kind, userId] = room.split(':');
      const support = kind === 'support';
      const key = support ? (userId ? `adminSupportChat?id=${userId}` : 'support') : 'chat';
      const body = support
        ? { type: 'send', userId, text: item.text, clientId: item.clientId }
        : { type: 'send', room, text: item.text, clientId: item.clientId, replyTo: item.replyTo?._id };
      const work = async () => {
        try {
          const { message } = await deliver(support ? '/api/support' : '/api/chat', body);
          if (!message) await mutate(key);
          else if (support) await mutate(key, (list?: SupportMessage[]) => list && addTo(list, message as SupportMessage), false);
          else await mutate(key, (chat?: Chat) => chat && addToChat(chat, message as ChatMessage), false);
          change(item.clientId, () => null);
        } catch (error) {
          change(item.clientId, (current) => ({ ...current, failed: true }));
          if (error instanceof UserError) toast.error(error.message, { id: 'action-failed' });
        }
      };
      queues.set(room, (queues.get(room) ?? Promise.resolve()).then(work));
    },
    [mutate, room],
  );

  const send = (text: string, replyTo?: Outgoing['replyTo']) => {
    const item: Outgoing = { clientId: crypto.randomUUID(), room, text, replyTo, createdAt: new Date().toISOString() };
    outbox.set((list) => [...list, item]);
    transmit(item);
  };
  const retry = (clientId: string) => {
    const item = outbox.get().find((row) => row.clientId === clientId);
    if (!item?.failed) return;
    change(clientId, (current) => ({ ...current, failed: false }));
    transmit(item);
  };
  const discard = (clientId: string) => change(clientId, () => null);
  return { waiting, send, retry, discard };
}

