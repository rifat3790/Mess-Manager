'use client';

import { type FormEvent, useState } from 'react';
import { BellRing, Send } from 'lucide-react';
import { broadcast } from '@/app/actions/adminActions';
import { Button, Card, Chip, Field, Input, LoadError, PageHeader, PageSkeleton, Select, Textarea } from '@/components/ui';
import { useAct, useData } from '@/lib/data';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';

const templates = () => [
  { name: t`Maintenance`, title: t`Short maintenance tonight`, message: t`The app may be slow for a few minutes tonight. Your accounts are safe.` },
  { name: t`New feature`, title: t`Something new in the app`, message: t`We added a new feature. Open the app and take a look.` },
  { name: t`Renewal`, title: t`Renew your subscription`, message: t`Your subscription ends soon. Renew it to keep adding meals and expenses.` },
];

export default function Broadcast() {
  const { data, error, mutate } = useData('admin');
  const [draft, setDraft] = useState({ title: '', message: '', target: '' });
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const people = draft.target ? (data.messes.find((mess) => mess._id === draft.target)?.memberCount ?? 0) : data.messes.reduce((sum, mess) => sum + mess.memberCount, 0);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('send', () => broadcast(draft.title, draft.message, draft.target || undefined), t`Message sent`)) setDraft({ title: '', message: '', target: '' });
  };
  return (
    <>
      <PageHeader title={t`Send message`} hint={t`Arrives as a notification, also when the app is closed`} />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.4fr_1fr]">
        <Card order={0} className="p-4 sm:p-6">
          <form onSubmit={submit} className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              {templates().map(({ name, title, message }) => <Chip key={name} onClick={() => setDraft({ ...draft, title, message })}>{name}</Chip>)}
            </div>
            <Field label={t`Send to`}>
              <Select value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value })}>
                <option value="">{t`All messes (${num(data.messes.length)})`}</option>{data.messes.map((mess) => <option key={mess._id} value={mess._id}>{mess.name} ({mess.code})</option>)}
              </Select>
            </Field>
            <Field label={t`Title`}><Input required maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></Field>
            <Field label={t`Message`}><Textarea required maxLength={1000} rows={5} value={draft.message} onChange={(event) => setDraft({ ...draft, message: event.target.value })} /></Field>
            <Button type="submit" icon={Send} busy={busy === 'send'}>{t`Send to ${num(people)} people`}</Button>
          </form>
        </Card>
        <Card order={1} className="p-4 sm:p-6">
          <h2 className="mb-3 text-base">{t`How it will look`}</h2>
          <div className="flex gap-3 rounded-card border border-line bg-sunken p-4">
            <BellRing className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
            <div className="min-w-0">
              <p className="font-semibold break-words text-ink">{draft.title || t`Title`}</p>
              <p className="text-[15px] break-words whitespace-pre-line">{draft.message || t`Message`}</p>
              <p className="mt-1 text-sm text-muted">{t`Just now`}</p>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
