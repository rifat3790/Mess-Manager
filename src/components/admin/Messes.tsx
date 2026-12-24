'use client';

import { type FormEvent, useState } from 'react';
import { Ban, Building2, CirclePlay, Crown, Download } from 'lucide-react';
import { setMessStatus } from '@/app/actions/adminActions';
import { grantSubscription } from '@/app/actions/subscriptionActions';
import { AccountsTable } from '@/components/AccountsTable';
import { BarChart, COLORS } from '@/components/Charts';
import { StatStrip } from '@/components/StatStrip';
import {
  Avatar, Badge, Button, Card, Confirm, type Confirmation, Empty, Field, IconButton, LoadError, Modal, PageHeader, PageSkeleton,
  SearchInput, Select, Skeleton,
} from '@/components/ui';
import { downloadCsv } from '@/lib/csv';
import { useAct, useData, useMessDetail } from '@/lib/data';
import { dayKey, dayStart, formatAgo, formatDate, formatDay } from '@/lib/dates';
import { money, num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { AdminMess } from '@/lib/types';
import { daysSince, has, monthsText } from './shared';

type Filter = 'all' | 'subscribed' | 'ending' | 'expired' | 'quiet' | 'suspended';
type Order = 'new' | 'members' | 'meal';

const FILTERS: Record<Filter, (mess: AdminMess) => boolean> = {
  all: () => true,
  subscribed: (mess) => mess.subscribed,
  ending: (mess) => mess.subscribed && !!mess.subscriptionExpiresAt && -daysSince(mess.subscriptionExpiresAt) <= 7,
  expired: (mess) => !mess.subscribed,
  quiet: (mess) => !mess.lastMeal || daysSince(mess.lastMeal) > 7,
  suspended: (mess) => mess.status === 'Suspended',
};
const ORDERS: Record<Order, (a: AdminMess, b: AdminMess) => number> = {
  new: (a, b) => b.createdAt.localeCompare(a.createdAt),
  members: (a, b) => b.memberCount - a.memberCount,
  meal: (a, b) => (b.lastMeal ?? '').localeCompare(a.lastMeal ?? ''),
};

export default function Messes() {
  const { data, error, mutate } = useData('admin', 20_000);
  const { data: settings } = useData('adminSettings');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [order, setOrder] = useState<Order>('new');
  const [openId, setOpenId] = useState<string | null>(null);
  const [granting, setGranting] = useState<{ mess: AdminMess; months: number } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const shown = data.messes.filter((mess) => FILTERS[filter](mess) && has(search, mess.name, mess.code, mess.creator?.email)).sort(ORDERS[order]);
  const open = data.messes.find((mess) => mess._id === openId);

  const askSuspend = (mess: AdminMess) =>
    setConfirm({
      title: t`Suspend ${mess.name}?`, message: t`${num(mess.memberCount)} members will not be able to open the mess. Nothing is deleted and you can reopen it.`, action: t`Suspend`,
      run: () => act('status', () => setMessStatus(mess._id, 'Suspended'), t`Mess suspended`),
    });
  const grant = async (event: FormEvent) => {
    event.preventDefault();
    if (granting && (await act('grant', () => grantSubscription(granting.mess._id, granting.months), t`Subscription added`))) setGranting(null);
  };
  const save = () =>
    downloadCsv(`messes-${dayKey()}`, [
      [t`Mess`, t`Code`, t`Members`, t`Created by`, t`Created`, t`Subscribed until`, t`Last meal`, t`Status`],
      ...shown.map((mess) => [
        mess.name, mess.code, mess.memberCount, mess.creator?.email ?? '', dayKey(mess.createdAt),
        mess.subscriptionExpiresAt ? dayKey(mess.subscriptionExpiresAt) : '', mess.lastMeal ? dayKey(mess.lastMeal) : '', mess.status === 'Suspended' ? t`Suspended` : t`Active`,
      ]),
    ]);

  return (
    <>
      <PageHeader title={t`Messes`} hint={t`${num(shown.length)} of ${num(data.messes.length)}`}>
        <Button variant="secondary" icon={Download} onClick={save} disabled={!shown.length}>{t`Excel file`}</Button>
      </PageHeader>
      <Card order={0}>
        <div className="grid gap-3 border-b border-line p-4 *:min-w-0 sm:grid-cols-[1fr_auto_auto] sm:px-5">
          <SearchInput placeholder={t`Name, code or email`} value={search} onChange={(event) => setSearch(event.target.value)} />
          <Select aria-label={t`Show`} value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
            <option value="all">{t`All messes`}</option>
            <option value="subscribed">{t`Subscribed`}</option>
            <option value="ending">{t`Ends within a week`}</option>
            <option value="expired">{t`No subscription`}</option>
            <option value="quiet">{t`No meals for a week`}</option>
            <option value="suspended">{t`Suspended`}</option>
          </Select>
          <Select aria-label={t`Sort`} value={order} onChange={(event) => setOrder(event.target.value as Order)}>
            <option value="new">{t`Newest first`}</option>
            <option value="members">{t`Most members`}</option>
            <option value="meal">{t`Last active`}</option>
          </Select>
        </div>
        <ul className="divide-y divide-line">
          {shown.map((mess) => (
            <li key={mess._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-sunken/60 sm:px-5">
              <button type="button" onClick={() => setOpenId(mess._id)} className="min-w-0 flex-1 basis-56 text-left">
                <span className="flex flex-wrap items-center gap-2"><span className="font-medium text-ink">{mess.name}</span><span className="text-sm tracking-wider text-muted">{mess.code}</span>{mess.status === 'Suspended' && <Badge tone="danger">{t`Suspended`}</Badge>}</span>
                <span className="block truncate text-sm text-muted">{t`${num(mess.memberCount)} people`}, {mess.creator?.email ?? t`Unknown`}</span>
              </button>
              <span className="hidden w-44 text-sm text-muted lg:block">{mess.lastMeal ? t`Last meal ${formatDay(mess.lastMeal)}` : t`No meals yet`}</span>
              <Badge tone={mess.subscribed ? (FILTERS.ending(mess) ? 'gold' : 'brand') : 'neutral'}>{mess.subscribed ? t`Until ${formatDate(mess.subscriptionExpiresAt!)}` : t`No subscription`}</Badge>
              <div className="ml-auto flex gap-1">
                <IconButton icon={Crown} label={t`Give ${mess.name} a subscription`} onClick={() => setGranting({ mess, months: 1 })} />
                {mess.status === 'Suspended'
                  ? <IconButton icon={CirclePlay} label={t`Reopen ${mess.name}`} busy={busy === mess._id} onClick={() => act(mess._id, () => setMessStatus(mess._id, 'Active'), t`Mess reopened`)} />
                  : <IconButton icon={Ban} label={t`Suspend ${mess.name}`} danger onClick={() => askSuspend(mess)} />}
              </div>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <Empty icon={Building2} title={t`Nothing matches`} />}
      </Card>
      <Modal wide open={!!open} onClose={() => setOpenId(null)} title={open?.name ?? ''}>{open && <Detail mess={open} />}</Modal>
      <Modal open={!!granting} onClose={() => setGranting(null)} title={granting ? t`Give ${granting.mess.name} a subscription` : ''}>
        {granting && (
          <form onSubmit={grant} className="grid gap-4">
            <Field label={t`How long`} hint={t`Added to the time that is left.`}>
              <Select value={granting.months} onChange={(event) => setGranting({ ...granting, months: Number(event.target.value) })}>
                {[...new Set([1, ...(settings?.plans ?? []).map((plan) => plan.months)])].sort((a, b) => a - b).map((months) => <option key={months} value={months}>{monthsText(months)}</option>)}
              </Select>
            </Field>
            <Button type="submit" busy={busy === 'grant'}>{t`Give subscription`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function Detail({ mess }: { mess: AdminMess }) {
  const { data, error } = useMessDetail(mess._id);
  if (error && !data) return <p>{error.message}</p>;
  if (!data) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>;
  const series = [{ label: t`Meals`, color: COLORS[0] }];
  const points = data.days.map((day) => ({ key: day.day, label: formatDay(dayStart(day.day)), values: [day.meals] }));
  return (
    <div className="space-y-6">
      <p className="text-[15px]">{t`Created on ${formatDate(mess.createdAt)} by ${mess.creator?.name ?? t`Unknown`}`}</p>
      {data.report ? (
        <>
          <section>
            <h3 className="mb-2 font-semibold text-ink">{data.report.stats.monthName}</h3>
            <div className="overflow-hidden rounded-card border border-line"><StatStrip stats={data.report.stats} /></div>
            {points.length > 0 && <BarChart series={series} points={points} format={(value) => num(value, 1)} height={120} />}
          </section>
          <section><h3 className="mb-2 font-semibold text-ink">{t`Accounts`}</h3><div className="overflow-hidden rounded-card border border-line"><AccountsTable members={data.report.members} /></div></section>
        </>
      ) : <p className="text-muted">{t`There is no active month`}</p>}
      <section>
        <h3 className="mb-1 font-semibold text-ink">{t`Members`}</h3>
        <ul className="divide-y divide-line">
          {data.members.map((member) => (
            <li key={member._id} className="flex items-center gap-3 py-2">
              <Avatar name={member.name} className="size-8 text-sm" />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{member.name}</span><span className="block truncate text-sm text-muted">{member.email}</span></span>
              <span className="text-sm">{ROLE_LABEL[member.role]}</span>
            </li>
          ))}
        </ul>
      </section>
      {data.payments.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold text-ink">{t`Payments`}</h3>
          <ul className="divide-y divide-line text-[15px]">
            {data.payments.map((row) => <li key={row._id} className="flex justify-between gap-3 py-2"><span>{money(row.amount)}, {monthsText(row.months)}</span><span className="text-muted">{formatAgo(row.createdAt)}</span></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
