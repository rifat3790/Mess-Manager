'use client';

import { type FormEvent, useState } from 'react';
import { SendHorizontal } from 'lucide-react';
import { sendSubscriptionMessage } from '@/app/actions/subscriptionActions';
import { IconButton, Input } from '@/components/ui';
import { useAct } from '@/lib/data';
import { formatAgo } from '@/lib/dates';
import type { SubscriptionRequest } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** The conversation about one payment, seen from either side. */
export function SupportThread({ request, asAdmin }: { request: SubscriptionRequest; asAdmin: boolean }) {
  const [message, setMessage] = useState('');
  const { act, busy } = useAct();
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('send', () => sendSubscriptionMessage(request._id, message))) setMessage('');
  };
  return (
    <>
      {request.messages.length === 0 && <p className="py-3 text-muted">{t`No messages yet.`}</p>}
      <ul className="max-h-72 space-y-3 overflow-y-auto py-2">
        {request.messages.map((item, index) => {
          const mine = (item.senderRole === 'Super Admin') === asAdmin;
          return (
            <li key={index} className={cn('flex animate-enter flex-col', mine ? 'items-end' : 'items-start')}>
              <p className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 break-words whitespace-pre-line', mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-track text-ink')}>{item.text}</p>
              <span className="mt-0.5 px-1 text-sm text-muted">{mine ? '' : `${item.senderRole === 'Super Admin' ? t`Support` : item.senderName}, `}{formatAgo(item.createdAt)}</span>
            </li>
          );
        })}
      </ul>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <Input required maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={t`Write a message`} aria-label={t`Write a message`} />
        <IconButton type="submit" icon={SendHorizontal} label={t`Send`} busy={busy === 'send'} disabled={!message.trim()} className="size-11 bg-brand-600 text-white hover:bg-brand-hover hover:text-white" />
      </form>
    </>
  );
}
