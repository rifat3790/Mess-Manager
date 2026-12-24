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
import { bn, isManager } from '@/lib/format';

const suggestName = () => new Intl.DateTimeFormat('bn-BD', { timeZone: 'Asia/Dhaka', month: 'long', year: 'numeric' }).format();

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
    if (draft && (await act('start', () => startMonth(draft.name, draft.date, draft.carry), `${draft.name} শুরু হয়েছে`))) setDraft(null);
  };

  return (
    <>
      <PageHeader title="মাস" hint="মিল, জমা আর খরচ চলমান মাসের হিসাবে যোগ হয়">
        <Button icon={Plus} onClick={() => setDraft({ name: suggestName(), date: dayKey(), carry: data.length > 0 })}>নতুন মাস শুরু করুন</Button>
      </PageHeader>
      <Card order={0}>
        {data.length === 0 && <Empty icon={CalendarRange} title="এখনো কোনো মাস নেই">প্রথম মাস শুরু করলে হিসাব রাখা যাবে।</Empty>}
        <ul className="divide-y divide-line">
          {data.map((month) => (
            <li key={month._id} className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1"><p className="font-medium text-ink">{month.name}</p><p className="text-sm text-muted">শুরু {formatDate(month.startDate)}</p></div>
              {month.isActive ? (
                <Badge tone="brand">চলমান</Badge>
              ) : (
                <Button
                  size="sm" variant="secondary"
                  onClick={() => setConfirm({
                    title: `${month.name} চালু করবেন?`, message: 'এর পর থেকে সব নতুন মিল, জমা আর খরচ এই মাসে যোগ হবে।', action: 'মাসটি চালু করুন',
                    run: () => act('active', () => setActiveMonth(month._id), `${month.name} এখন চলমান মাস`),
                  })}
                >
                  চালু করুন
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Modal open={!!draft} onClose={() => setDraft(null)} title="নতুন মাস">
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label="মাসের নাম"><Input required maxLength={40} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
            <Field label="শুরুর তারিখ"><Input type="date" required value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} /></Field>
            {data.length > 0 && <Switch label="আগের ব্যালেন্স নিয়ে আসুন" hint="সবার জমা বা বাকি নতুন মাসে যোগ হবে" checked={draft.carry} onChange={(carry) => setDraft({ ...draft, carry })} />}
            {expiring.length > 0 && (
              <Notice tone="danger" icon={CalendarRange} title={`${expiring.map((month) => month.name).join(', ')} মুছে যাবে`}>
                শুধু সর্বশেষ {bn(MONTHS_KEPT)} মাস রাখা হয়। দরকার হলে আগে &quot;আগের মাসগুলো&quot; থেকে প্রিন্ট করে রাখুন।
              </Notice>
            )}
            <Button type="submit" busy={busy === 'start'}>মাস শুরু করুন</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
