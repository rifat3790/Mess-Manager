'use client';

import { type FormEvent, useState } from 'react';
import { CalendarRange, Check, Shuffle, Trash2 } from 'lucide-react';
import { assignBazaar, deleteBazaar, generateBazaar, requestBazaar, setBazaarStatus } from '@/app/actions/bazaarActions';
import {
  Avatar, Badge, Button, Card, CardHeader, Confirm, type Confirmation, Empty, Field, IconButton, Input, LoadError, Notice, PageHeader, PageSkeleton,
  Select, Stepper,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { instant, useAct, useData } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { num, can } from '@/lib/format';
import type { Schedule } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const STATUS = {
  Pending: { tone: 'gold', get label() { return t`Requested`; } },
  Approved: { tone: 'info', get label() { return t`Confirmed`; } },
  Completed: { tone: 'brand', get label() { return t`Completed`; } },
} as const;

export default function BazaarPage() {
  const me = useMe();
  const manage = can(me, 'canManageBazaar');
  const { data, error, mutate } = useData('bazaar', 30_000);
  const { data: members } = useData(manage ? 'members' : null);
  const { act, busy } = useAct();
  const today = dayKey();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [userId, setUserId] = useState('');
  const [turn, setTurn] = useState(2);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const waiting = data.some((row) => row.status === 'Pending' && row.userId?._id === me._id);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void (manage ? act('save', () => assignBazaar(userId, from, to), t`Duty assigned`) : act('save', () => requestBazaar(from, to), t`Request sent`));
  };
  const range = (row: Schedule) => (dayKey(row.fromDate) === dayKey(row.toDate) ? formatDay(row.fromDate) : `${formatDay(row.fromDate)} – ${formatDay(row.toDate)}`);

  return (
    <>
      <PageHeader title={t`Bazaar dates`} hint={t`Who does the shopping, and when`} />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          {!manage && waiting ? (
            <Notice tone="gold" icon={CalendarRange} title={t`Your request is waiting`}>{t`It will appear in the list once the manager approves it.`}</Notice>
          ) : (
            <Card order={0} className="p-4 sm:p-5">
              <h2 className="mb-4 text-base">{manage ? t`Assign duty` : t`Ask for a date`}</h2>
              <form onSubmit={submit} className="grid gap-4">
                {manage && (
                  <Field label={t`Member`}>
                    <Select required value={userId} onChange={(event) => setUserId(event.target.value)}>
                      <option value="" disabled>{t`Choose a member`}</option>
                      {members?.filter((member) => member.role !== 'Pending').map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
                    </Select>
                  </Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t`From`}>
                    <Input type="date" required value={from} onChange={(event) => { setFrom(event.target.value); if (event.target.value > to) setTo(event.target.value); }} />
                  </Field>
                  <Field label={t`To`}><Input type="date" required min={from} value={to} onChange={(event) => setTo(event.target.value)} /></Field>
                </div>
                <Button type="submit" busy={busy === 'save'}>{manage ? t`Assign duty` : t`Send request`}</Button>
              </form>
            </Card>
          )}
          {manage && (
            <Card order={1} className="p-4 sm:p-5">
              <h2 className="text-base">{t`Share between everyone`}</h2>
              <p className="mt-1 text-[15px] text-muted">{t`Members take turns from today until the end of the month.`}</p>
              <div className="my-4 flex items-center justify-between"><span className="font-medium text-ink">{t`Days per person`}</span><Stepper label={t`Days per person`} value={turn} step={1} max={10} onChange={(value) => setTurn(Math.max(1, value))} /></div>
              <Button
                variant="secondary" icon={Shuffle} className="w-full"
                onClick={() => setConfirm({
                  title: t`Make a new list?`, message: t`Upcoming dates that are not completed will be replaced by a new list.`, action: t`Make new list`,
                  run: () => act('generate', () => generateBazaar(turn), t`List created`),
                })}
              >
                {t`Make list`}
              </Button>
            </Card>
          )}
        </div>

        <Card order={2}>
          <CardHeader title={t`This month's list`} hint={data.length > 0 && t`${num(data.length)} entries`} />
          {data.length === 0 && <Empty icon={CalendarRange} title={t`No dates have been set yet`} />}
          <ul className="divide-y divide-line">
            {data.map((row) => {
              const current = dayKey(row.fromDate) <= today && today <= dayKey(row.toDate);
              return (
                <li key={row._id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 pr-2 pl-4 sm:pl-5', current && 'bg-brand-50/60')}>
                  <Avatar name={row.userId?.name} photo={row.userId?.photoURL} />
                  <div className="min-w-0 flex-1 basis-28">
                    <p className="truncate font-medium text-ink">{row.userId?._id === me._id ? t`You` : (row.userId?.name ?? t`Former member`)}</p>
                    <p className="text-[15px]">{range(row)}{current && `, ${t`today`}`}</p>
                  </div>
                  <Badge tone={STATUS[row.status].tone} className="mr-2">{STATUS[row.status].label}</Badge>
                  {manage && (
                    <div className="ml-auto flex items-center gap-1">
                      {row.status !== 'Completed' && (
                        <Button
                          size="sm" variant="secondary" icon={Check} busy={busy === row._id}
                          onClick={() => act(row._id, () => setBazaarStatus(row._id, row.status === 'Pending' ? 'Approved' : 'Completed'), row.status === 'Pending' ? t`Approved` : t`Bazaar completed`)}
                        >
                          {row.status === 'Pending' ? t`Approve` : t`Mark done`}
                        </Button>
                      )}
                      <IconButton
                        icon={Trash2} label={t`Delete`} danger
                        onClick={() => setConfirm({
                          title: t`Delete this date?`, message: `${row.userId?.name ?? t`Former member`}, ${range(row)}`, action: t`Delete it`,
                          run: () => act('delete', () => deleteBazaar(row._id), t`Date deleted`, instant('bazaar', (list) => list.filter((item) => item._id !== row._id))),
                        })}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
