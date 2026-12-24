'use client';

import { type FormEvent, useState } from 'react';
import { Check, Plus, Trash2, Vote, X } from 'lucide-react';
import { closePoll, createPoll, deletePoll, vote } from '@/app/actions/pollActions';
import { Badge, Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Modal, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { instant, useAct, useData } from '@/lib/data';
import { formatAgo } from '@/lib/dates';
import { isManager, num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Poll } from '@/lib/types';
import { cn } from '@/lib/utils';

const MAX_OPTIONS = 6;

export default function PollsPage() {
  const { data, error, mutate } = useData('polls', 15_000);
  const { act, busy } = useAct();
  const [draft, setDraft] = useState<{ question: string; options: string[] } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const start = () => setDraft({ question: '', options: ['', ''] });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft && (await act('create', () => createPoll(draft.question, draft.options), t`Poll started`))) setDraft(null);
  };

  return (
    <>
      <PageHeader title={t`Polls`} hint={t`Decide together: the menu, a feast or the cleaning day`}>
        <Button icon={Plus} onClick={start}>{t`Start a poll`}</Button>
      </PageHeader>
      {data.length === 0 && <Card><Empty icon={Vote} title={t`No polls yet`}>{t`Ask the mess something. Everyone can vote once.`}</Empty></Card>}
      <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {data.map((poll, index) => <PollCard key={poll._id} poll={poll} order={Math.min(index, 8)} onConfirm={setConfirm} />)}
      </div>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={t`New poll`}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label={t`Question`}><Input required maxLength={160} value={draft.question} placeholder={t`For example: What should we eat on Friday?`} onChange={(event) => setDraft({ ...draft, question: event.target.value })} /></Field>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-[15px] font-medium text-ink">{t`Answers`}</legend>
              {draft.options.map((option, index) => (
                <div key={index} className="flex animate-enter gap-1">
                  <Input required maxLength={80} value={option} aria-label={t`Answer ${num(index + 1)}`} placeholder={t`Answer ${num(index + 1)}`} onChange={(event) => setDraft({ ...draft, options: draft.options.map((item, at) => (at === index ? event.target.value : item)) })} />
                  {draft.options.length > 2 && <IconButton icon={X} label={t`Remove`} onClick={() => setDraft({ ...draft, options: draft.options.filter((_, at) => at !== index) })} />}
                </div>
              ))}
              {draft.options.length < MAX_OPTIONS && <Button variant="ghost" size="sm" icon={Plus} className="justify-self-start" onClick={() => setDraft({ ...draft, options: [...draft.options, ''] })}>{t`Add an answer`}</Button>}
            </fieldset>
            <Button type="submit" busy={busy === 'create'}>{t`Start poll`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function PollCard({ poll, order, onConfirm }: { poll: Poll; order: number; onConfirm: (value: Confirmation) => void }) {
  const me = useMe();
  const { act } = useAct();
  const change = (update: (item: Poll) => Poll) => instant('polls', (list) => list.map((item) => (item._id === poll._id ? update(item) : item)));
  const total = poll.options.reduce((sum, option) => sum + option.votes.length, 0);
  const most = Math.max(...poll.options.map((option) => option.votes.length));
  const owner = isManager(me) || poll.createdBy?._id === me._id;
  return (
    <Card order={order} className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg break-words">{poll.question}</h2>
          <p className="text-sm text-muted">{poll.createdBy?.name ?? t`Former member`}, {formatAgo(poll.createdAt)}</p>
        </div>
        <Badge tone={poll.closed ? 'neutral' : 'brand'}>{poll.closed ? t`Closed` : t`Open`}</Badge>
      </div>
      <ul className="mt-4 space-y-2">
        {poll.options.map((option) => {
          const mine = option.votes.some((person) => person._id === me._id);
          const share = total ? option.votes.length / total : 0;
          return (
            <li key={option._id}>
              <button
                type="button" disabled={poll.closed} aria-pressed={mine} onClick={() => act(option._id, () => vote(poll._id, option._id), undefined, change((item) => ({
                  ...item,
                  options: item.options.map((row) => {
                    const others = row.votes.filter((person) => person._id !== me._id);
                    return { ...row, votes: row._id === option._id ? [...others, { _id: me._id, name: me.name }] : others };
                  }),
                })))}
                title={option.votes.map((person) => person.name).join(', ')}
                className={cn('relative flex min-h-11 w-full items-center gap-2 overflow-hidden rounded-control border px-3.5 py-2 text-left transition active:scale-[0.99]', mine ? 'border-brand-600' : 'border-line enabled:hover:border-brand-300')}
              >
                <span className="absolute inset-0 origin-left bg-brand-50 transition-transform duration-500 ease-out-soft" style={{ transform: `scaleX(${share})` }} aria-hidden />
                {mine && <Check className="relative size-4 shrink-0 animate-pop text-brand-700" aria-hidden />}
                <span className={cn('relative min-w-0 flex-1 break-words text-ink', poll.closed && most > 0 && option.votes.length === most && 'font-semibold')}>{option.text}</span>
                <span className="relative text-sm font-semibold text-ink tabular-nums">{num(share * 100)}%</span>
              </button>
            </li>
          );
        })}
      </ul>
      <footer className="mt-3 flex min-h-10 items-center justify-between text-[15px] text-muted">
        {t`${num(total)} votes`}
        {owner && (
          <span className="flex">
            {!poll.closed && <Button size="sm" variant="ghost" onClick={() => act('close', () => closePoll(poll._id), t`Poll closed`, change((item) => ({ ...item, closed: true })))}>{t`Close poll`}</Button>}
            <IconButton icon={Trash2} label={t`Delete`} danger onClick={() => onConfirm({ title: t`Delete this poll?`, message: poll.question, action: t`Delete it`, run: () => act('delete', () => deletePoll(poll._id), t`Poll deleted`, instant('polls', (list) => list.filter((item) => item._id !== poll._id))) })} />
          </span>
        )}
      </footer>
    </Card>
  );
}
