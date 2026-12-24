'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Headset } from 'lucide-react';
import { SupportReply } from '@/components/SupportChat';
import { Avatar, Card, Empty, IconButton, LoadError, PageSkeleton, SearchInput } from '@/components/ui';
import { useData } from '@/lib/data';
import { dayKey, formatDay, formatTime } from '@/lib/dates';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { SupportThread } from '@/lib/types';
import { cn } from '@/lib/utils';
import { has } from './shared';

export default function Support() {
  return <Suspense fallback={<PageSkeleton />}><Inbox /></Suspense>;
}

function Inbox() {
  const router = useRouter();
  const chosen = useSearchParams().get('user');
  const { data, error, mutate } = useData('adminSupport', 10_000);
  // Someone who has not written yet can be opened from the payments page.
  const { data: admin } = useData(chosen && data && !data.some((item) => item._id === chosen) ? 'admin' : null);
  const [search, setSearch] = useState('');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const open = (id: string | null) => (id ? router.push(`/admin/support?user=${id}`, { scroll: false }) : router.replace('/admin/support', { scroll: false }));
  const person: Pick<SupportThread, '_id' | 'name' | 'email' | 'photoURL' | 'messName'> | undefined = data.find((item) => item._id === chosen) ?? admin?.users.find((user) => user._id === chosen);
  const shown = data.filter((item) => has(search, item.name, item.email, item.messName, item.text));

  return (
    <Card className="grid min-h-0 grid-rows-[minmax(0,1fr)] flex-1 overflow-hidden max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0 md:grid-cols-[21rem_1fr]">
      <h1 className="sr-only">{t`Support messages`}</h1>
      <nav aria-label={t`Conversations`} className={cn('flex min-h-0 flex-col border-line md:flex md:border-r', chosen && 'hidden')}>
        <div className="border-b border-line p-3"><SearchInput placeholder={t`Name, mess or message`} value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {shown.length === 0 && <Empty icon={Headset} title={data.length ? t`Nothing matches` : t`No messages yet`} />}
          {shown.map((item) => (
            <button
              key={item._id} type="button" aria-current={item._id === chosen} onClick={() => open(item._id)}
              className={cn('flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left transition-colors hover:bg-sunken', item._id === chosen && 'bg-brand-50')}
            >
              <Avatar name={item.name} photo={item.photoURL} className="size-11" />
              <span className="min-w-0 flex-1 leading-snug">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{item.name}</span>
                  <span className={cn('shrink-0 text-[13px]', item.unread ? 'font-medium text-brand-700' : 'text-muted')}>{dayKey(item.at) === dayKey() ? formatTime(item.at) : formatDay(item.at)}</span>
                </span>
                <span className="block truncate text-[13px] text-muted">{item.messName ?? t`No mess`}</span>
                <span className="flex items-center gap-2">
                  <span className={cn('min-w-0 flex-1 truncate text-sm', item.unread ? 'font-medium text-ink' : 'text-muted')}>{item.fromSupport ? t`You: ${item.text}` : item.text}</span>
                  {item.unread > 0 && <span className="min-w-5 animate-pop rounded-full bg-brand-600 px-1.5 text-center text-xs leading-5 font-semibold text-white">{num(item.unread)}</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      </nav>
      <section className={cn('min-h-0 min-w-0 flex-col md:flex', chosen ? 'flex' : 'hidden')}>
        {!person ? (
          <div className="my-auto"><Empty icon={Headset} title={t`Choose a conversation`} /></div>
        ) : (
          <>
            <header className="flex h-16 shrink-0 items-center gap-2.5 border-b border-line px-2 sm:px-4">
              <IconButton icon={ArrowLeft} label={t`All conversations`} onClick={() => open(null)} className="md:hidden" />
              <Avatar name={person.name} photo={person.photoURL} className="size-11" />
              <div className="min-w-0 leading-tight">
                <h2 className="truncate text-base">{person.name}</h2>
                <p className="truncate text-sm text-muted">{person.messName ? `${person.messName}, ` : ''}{person.email}</p>
              </div>
            </header>
            <SupportReply key={person._id} userId={person._id} name={person.name} photo={person.photoURL} />
          </>
        )}
      </section>
    </Card>
  );
}
