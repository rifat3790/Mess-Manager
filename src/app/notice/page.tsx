'use client';

import { type FormEvent, useState } from 'react';
import { Check, CheckCheck, Megaphone, PencilLine, Plus, Trash2 } from 'lucide-react';
import { acknowledgeNotice, deleteNotice, saveNotice } from '@/app/actions/boardActions';
import {
  Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader, PageSkeleton, SearchInput, Textarea,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { instant, useAct, useData } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { num, can } from '@/lib/format';
import { t } from '@/lib/i18n';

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
    if (draft && (await act('save', () => saveNotice(draft.title, draft.content, draft.id), draft.id ? t`Notice changed` : t`Notice posted`))) setDraft(null);
  };

  return (
    <>
      <PageHeader title={t`Notice board`} hint={t`Announcements for everyone in the mess`}>
        {manage && <Button icon={Plus} onClick={() => setDraft({ title: '', content: '' })}>{t`Post a notice`}</Button>}
      </PageHeader>
      {data.length > 4 && <SearchInput placeholder={t`Search notices`} value={search} onChange={(event) => setSearch(event.target.value)} className="mb-4 sm:max-w-sm" />}
      {shown.length === 0 && <Card><Empty icon={Megaphone} title={term ? t`Nothing matches` : t`No notices yet`} /></Card>}
      <div className="space-y-4">
        {shown.map((notice, index) => {
          const read = notice.acknowledgedBy.some((person) => person._id === me._id);
          return (
            <Card key={notice._id} order={Math.min(index, 6)}>
              <article className="p-4 sm:p-5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg break-words">{notice.title}</h2>
                    <p className="text-sm text-muted">{notice.createdBy?.name ?? t`Manager`}, {formatDate(notice.createdAt)}</p>
                  </div>
                  {manage && (
                    <div className="-mt-1.5 -mr-2 flex">
                      <IconButton icon={PencilLine} label={t`Edit`} onClick={() => setDraft({ id: notice._id, title: notice.title, content: notice.content })} />
                      <IconButton
                        icon={Trash2} label={t`Delete`} danger
                        onClick={() => setConfirm({
                          title: t`Delete this notice?`, message: t`"${notice.title}" will be deleted for everyone.`, action: t`Delete it`,
                          run: () => act('delete', () => deleteNotice(notice._id), t`Notice deleted`, instant('notices', (list) => list.filter((item) => item._id !== notice._id))),
                        })}
                      />
                    </div>
                  )}
                </div>
                <p className="mt-3 max-w-prose break-words whitespace-pre-line">{notice.content}</p>
              </article>
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5 sm:px-5">
                <details className="min-w-0 flex-1 text-[15px]">
                  <summary className="cursor-pointer text-muted">{t`Read by ${num(notice.acknowledgedBy.length)} people`}</summary>
                  <p className="pt-1">{notice.acknowledgedBy.map((person) => person.name).join(', ') || t`Nobody yet`}</p>
                </details>
                {read ? (
                  <span className="flex h-9 items-center gap-1.5 text-[15px] font-medium text-brand-700"><CheckCheck className="size-4" aria-hidden />{' '}{t`You have read this`}</span>
                ) : (
                  <Button size="sm" variant="secondary" icon={Check} busy={busy === notice._id} onClick={() => act(notice._id, () => acknowledgeNotice(notice._id), undefined, instant('notices', (list) => list.map((item) => (item._id === notice._id ? { ...item, acknowledgedBy: [...item.acknowledgedBy, me] } : item))))}>{t`Mark as read`}</Button>
                )}
              </footer>
            </Card>
          );
        })}
      </div>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? t`Edit notice` : t`New notice`}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label={t`Title`}><Input required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder={t`For example: Gas bill`} /></Field>
            <Field label={t`Description`}><Textarea required maxLength={3000} rows={6} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'save'}>{draft.id ? t`Save` : t`Post a notice`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
