'use client';

import { type FormEvent, useState } from 'react';
import { Check, CheckCheck, Megaphone, PencilLine, Plus, Trash2 } from 'lucide-react';
import { acknowledgeNotice, deleteNotice, saveNotice } from '@/app/actions/boardActions';
import {
  Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader, PageSkeleton, SearchInput, Textarea,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { bn, can } from '@/lib/format';

export default function NoticePage() {
  const me = useMe();
  const manage = can(me, 'canManageNotices');
  const { data, error, mutate } = useData('notices', 30_000);
  const { act, busy } = useAct();
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<{ id?: string; title: string; content: string } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const term = search.trim().toLowerCase();
  const shown = data.filter((notice) => `${notice.title} ${notice.content}`.toLowerCase().includes(term));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft && (await act('save', () => saveNotice(draft.title, draft.content, draft.id), draft.id ? 'নোটিশ বদলানো হয়েছে' : 'নোটিশ দেওয়া হয়েছে'))) setDraft(null);
  };

  return (
    <>
      <PageHeader title="নোটিশ বোর্ড" hint="মেসের সব ঘোষণা">
        {manage && <Button icon={Plus} onClick={() => setDraft({ title: '', content: '' })}>নোটিশ দিন</Button>}
      </PageHeader>
      {data.length > 4 && <SearchInput placeholder="নোটিশ খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} className="mb-4 sm:max-w-sm" />}
      {shown.length === 0 && <Card><Empty icon={Megaphone} title={term ? 'কিছু মেলেনি' : 'এখনো কোনো নোটিশ নেই'} /></Card>}
      <div className="space-y-4">
        {shown.map((notice, index) => {
          const read = notice.acknowledgedBy.some((person) => person._id === me._id);
          return (
            <Card key={notice._id} order={Math.min(index, 6)}>
              <article className="p-4 sm:p-5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg break-words">{notice.title}</h2>
                    <p className="text-sm text-muted">{notice.createdBy?.name ?? 'ম্যানেজার'}, {formatDate(notice.createdAt)}</p>
                  </div>
                  {manage && (
                    <div className="-mt-1.5 -mr-2 flex">
                      <IconButton icon={PencilLine} label="বদলান" onClick={() => setDraft({ id: notice._id, title: notice.title, content: notice.content })} />
                      <IconButton
                        icon={Trash2} label="মুছুন" danger
                        onClick={() => setConfirm({
                          title: 'নোটিশটি মুছবেন?', message: `"${notice.title}" সবার কাছ থেকে মুছে যাবে।`, action: 'মুছে ফেলুন',
                          run: () => act('delete', () => deleteNotice(notice._id), 'নোটিশ মুছে গেছে'),
                        })}
                      />
                    </div>
                  )}
                </div>
                <p className="mt-3 max-w-prose break-words whitespace-pre-line">{notice.content}</p>
              </article>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 sm:px-5">
                <details className="min-w-0 flex-1 text-[15px]">
                  <summary className="cursor-pointer text-muted">{bn(notice.acknowledgedBy.length)} জন পড়েছেন</summary>
                  <p className="pt-1">{notice.acknowledgedBy.map((person) => person.name).join(', ') || 'এখনো কেউ না'}</p>
                </details>
                {read ? (
                  <span className="flex h-9 items-center gap-1.5 text-[15px] font-medium text-brand-700"><CheckCheck className="size-4" aria-hidden /> আপনি পড়েছেন</span>
                ) : (
                  <Button size="sm" variant="secondary" icon={Check} busy={busy === notice._id} onClick={() => act(notice._id, () => acknowledgeNotice(notice._id))}>পড়েছি</Button>
                )}
              </footer>
            </Card>
          );
        })}
      </div>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'নোটিশ বদলান' : 'নতুন নোটিশ'}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label="শিরোনাম"><Input required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="যেমন: গ্যাস বিল" /></Field>
            <Field label="বিবরণ"><Textarea required maxLength={3000} rows={6} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'save'}>{draft.id ? 'সেভ করুন' : 'নোটিশ দিন'}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
