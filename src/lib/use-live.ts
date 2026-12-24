'use client';

import { useEffect, useRef } from 'react';
import { useSWRConfig } from 'swr';
import { callBusy, checkCalls, onCallEvent } from './call';
import { isActing } from './data';
import { connectLive } from './live';
import { addTo, addToChat, isViewing, roomOf, setTyping } from './messages';
import type { Chat, ChatMessage, Live, LiveEvent, Me, SupportMessage } from './types';

/** Puts news from the server on the screen the moment it arrives. */
export function useLive(me: Me, onMessage?: (message: ChatMessage) => void) {
  const { mutate } = useSWRConfig();
  const meId = me._id;
  const messId = me.mess?._id ?? '';
  const isAdmin = me.role === 'Super Admin';
  const announce = useRef(onMessage);
  useEffect(() => {
    announce.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const due = { all: false, chat: false, note: false };
    // Several changes often come together, so wait a moment and load once.
    const load = (kind: keyof typeof due) => {
      due[kind] = true;
      timer ??= setTimeout(() => {
        const { all, chat } = due;
        timer = undefined;
        due.all = due.chat = due.note = false;
        if (all && !isActing()) void mutate(() => true);
        // A notification for the admin is about a payment, a mess, a user or a message.
        else void mutate((key) => typeof key === 'string' && (key === 'live' || (chat && key === 'chat') || (isAdmin && key.startsWith('admin'))));
      }, 40);
    };

    const receive = (event: LiveEvent) => {
      if (event.kind === 'message') {
        const { message } = event;
        const room = roomOf(message, meId);
        void mutate('chat', (chat?: Chat) => chat && addToChat(chat, message), false);
        if (message.senderId?._id === meId) return;
        setTyping(room, null);
        announce.current?.(message);
        if (!isViewing(room)) void mutate('live', (live?: Live) => live && { ...live, unreadChat: live.unreadChat + 1 }, false);
      } else if (event.kind === 'read') {
        void mutate('chat', (chat?: Chat) => chat && { ...chat, direct: chat.direct.map((row) => (row.receiverId?._id === event.by ? { ...row, isRead: true } : row)) }, false);
      } else if (event.kind === 'typing') {
        if (event.by !== meId) setTyping(event.room, event);
      } else if (event.kind === 'support') {
        const { message, userId } = event;
        for (const key of [`adminSupportChat?id=${userId}`, ...(userId === meId ? ['support'] : [])]) {
          if (message) void mutate(key, (list?: SupportMessage[]) => list && addTo(list, message), false);
          else void mutate(key);
        }
        void mutate((key) => key === 'adminSupport' || key === 'live');
      } else if (event.kind === 'call') {
        onCallEvent(event, meId);
      } else {
        load(event.kind);
      }
    };
    const stop = connectLive(`${meId}-${messId}`, receive, () => void checkCalls(), callBusy);
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [meId, messId, isAdmin, mutate]);
}
