'use client';

import { useEffect } from 'react';
import { Headset } from 'lucide-react';
import { Conversation, type Line, outgoingLine } from '@/components/Conversation';
import { Empty, LoadError, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { post } from '@/lib/api';
import { useData, useSupportChat } from '@/lib/data';
import { t } from '@/lib/i18n';
import { useOutbox, viewing } from '@/lib/messages';
import type { SupportMessage } from '@/lib/types';
import { useSWRConfig } from 'swr';

/** A private conversation between one person and support. */
export function SupportChat() {
  const { data, error, mutate } = useData('support', 5000);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  return <Thread messages={data} />;
}

/** The same conversation from the side of support. */
export function SupportReply({ userId, name, photo }: { userId: string; name: string; photo?: string }) {
  const { data, error, mutate } = useSupportChat(userId);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  return <Thread messages={data} userId={userId} name={name} photo={photo} />;
}

function Thread({ messages, userId, name = '', photo }: { messages: SupportMessage[]; userId?: string; name?: string; photo?: string }) {
  const me = useMe();
  const { mutate } = useSWRConfig();
  const room = userId ? `support:${userId}` : 'support';
  const { waiting, send, retry, discard } = useOutbox(room);
  const asAdmin = !!userId;
  const sent = new Set(messages.map((item) => item.clientId));
  const lines: Line[] = [
    ...messages.map((item) => {
      const mine = item.fromSupport === asAdmin;
      return {
        key: item.clientId, _id: item._id, text: item.text, mine, at: item.createdAt, photo: mine ? undefined : photo,
        name: mine ? me.name : asAdmin ? (item.senderName ?? name) : t`Support`,
        state: mine ? (item.isRead ? ('read' as const) : ('sent' as const)) : undefined,
      };
    }),
    ...waiting.filter((item) => !sent.has(item.clientId)).map((item) => outgoingLine(item, me.name)),
  ];
  const unread = messages.some((item) => item.fromSupport !== asAdmin && !item.isRead);

  useEffect(() => {
    const read = () => {
      const visible = document.visibilityState === 'visible';
      viewing.room = visible ? room : '';
      if (visible && unread) post('/api/support', { type: 'read', userId }).then(() => mutate('live')).catch(() => {});
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => {
      viewing.room = '';
      document.removeEventListener('visibilitychange', read);
    };
  }, [room, unread, userId, mutate]);

  return (
    <Conversation
      id={room} lines={lines} onSend={send} onRetry={retry} onDiscard={discard} showNames={asAdmin}
      empty={asAdmin ? undefined : <Empty icon={Headset} title={t`How can we help?`}>{t`Write your question here. Only you and support can read this conversation.`}</Empty>}
    />
  );
}
