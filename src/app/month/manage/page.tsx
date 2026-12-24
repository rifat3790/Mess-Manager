'use client';

import { type FormEvent, useState } from 'react';
import { CalendarRange, Plus } from 'lucide-react';
import { setActiveMonth, startMonth } from '@/app/actions/monthActions';
import {
  Badge, Button, Card, Confirm, type Confirmation, Denied, Empty, Field, Input, LoadError, Modal, Notice, PageHeader, PageSkeleton, Switch,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { MONTHS_KEPT } from '@/lib/config';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatDate } from '@/lib/dates';
import { num, isManager } from '@/lib/format';
import { getLanguage, t } from '@/lib/i18n';

/** The name of this month, with a number when a month was already started under it. */
function suggestName(taken: string[]) {
  const name = new Intl.DateTimeFormat(getLanguage() === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka', month: 'long', year: 'numeric' }).format();
  let count = 1;
  const next = () => (count === 1 ? name : `${name} (${num(count)})`);
  while (taken.includes(next())) count += 1;
  return next();
}

export default function MonthsPage() {
  const me = useMe();
  const allowed = isManager(me);
  const { data, error, mutate } = useData(allowed ? 'months' : null);
  const { act, busy } = useAct();
  const [draft, setDraft] = useState<{ name: string; date: string; carry: boolean } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!allowed) return <Denied />;
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const expiring = data.slice(MONTHS_KEPT - 1);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft && (await act('start', () => startMonth(draft.name, draft.date, draft.carry), t`${draft.name} has started`))) setDraft(null);
  };

  return (
    <>
      <PageHeader title={t`Months`} hint={t`New meals, deposits and expenses go to the active month`}>
        <Button icon={Plus} onClick={() => setDraft({ name: suggestName(data.map((month) => month.name)), date: dayKey(), carry: data.length > 0 })}>{t`Start a new month`}</Button>
      </PageHeader>
      <Card order={0}>
        {data.length === 0 && <Empty icon={CalendarRange} title={t`No months yet`}>{t`Start the first month to begin keeping accounts.`}</Empty>}
        <ul className="divide-y divide-line">
          {data.map((month) => (
            <li key={month._id} className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1"><p className="font-medium text-ink">{month.name}</p><p className="text-sm text-muted">{t`From ${formatDate(month.startDate)}`}</p></div>
              {month.isActive ? (
                <Badge tone="brand">{t`Active`}</Badge>
              ) : (
                <Button
                  size="sm" variant="secondary"
                  onClick={() => setConfirm({
                    title: t`Switch to ${month.name}?`, message: t`From now on, all new meals, deposits and expenses go to this month.`, action: t`Switch month`,
                    run: () => act('active', () => setActiveMonth(month._id), t`${month.name} is now the active month`),
                  })}
                >
                  {t`Switch to this`}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={t`New month`}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label={t`Month name`}><Input required maxLength={40} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
            <Field label={t`Start date`}><Input type="date" required value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} /></Field>
            {data.length > 0 && <Switch label={t`Bring balances forward`} hint={t`What everyone has or owes moves to the new month`} checked={draft.carry} onChange={(carry) => setDraft({ ...draft, carry })} />}
            {expiring.length > 0 && (
              <Notice tone="danger" icon={CalendarRange} title={t`${expiring.map((month) => month.name).join(', ')} will be deleted`}>
                {t`Only the last ${num(MONTHS_KEPT)} months are kept. Print older ones from "Past months" first if you need them.`}
              </Notice>
            )}
            <Button type="submit" busy={busy === 'start'}>{t`Start month`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
