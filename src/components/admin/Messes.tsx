'use client';

import { useState } from 'react';
import { Ban, Building2, CirclePlay, Crown, Download } from 'lucide-react';
import { setMessStatus } from '@/app/actions/adminActions';
import { AccountsTable } from '@/components/AccountsTable';
import { BarChart, COLORS } from '@/components/Charts';
import { CopyCode } from '@/components/CopyCode';
import { SubscriptionHistory } from '@/components/SubscriptionHistory';
import { StatStrip } from '@/components/StatStrip';
import {
  Avatar, Badge, Button, Card, Confirm, type Confirmation, Empty, IconButton, LoadError, Modal, PageHeader, PageSkeleton,
  SearchInput, Select, Skeleton,
} from '@/components/ui';
import { downloadCsv } from '@/lib/csv';
import { useAct, useData, useMessDetail } from '@/lib/data';
import { dayKey, dayStart, formatDate, formatDay } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import { subscriptionState } from '@/lib/subscription';
import type { AdminMess } from '@/lib/types';
import { daysSince, has } from './shared';
import { DaysBadge, SubscriptionEditor } from './subscription';

type Filter = 'all' | 'subscribed' | 'ending' | 'expired' | 'quiet' | 'suspended';
type Order = 'new' | 'members' | 'meal';

const FILTERS: Record<Filter, (mess: AdminMess) => boolean> = {
  all: () => true,
  subscribed: (mess) => ['active', 'ending'].includes(subscriptionState(mess.subscriptionExpiresAt)),
  ending: (mess) => subscriptionState(mess.subscriptionExpiresAt) === 'ending',
  expired: (mess) => ['ended', 'none'].includes(subscriptionState(mess.subscriptionExpiresAt)),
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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [order, setOrder] = useState<Order>('new');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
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
              <div className="min-w-0 flex-1 basis-56">
                <div className="flex flex-wrap items-center gap-x-1">
                  <button type="button" onClick={() => setOpenId(mess._id)} className="min-h-8 text-left font-medium text-ink hover:text-brand-700 hover:underline">{mess.name}</button>
                  <CopyCode code={mess.code} className="text-muted hover:bg-sunken hover:text-ink" />
                  {mess.status === 'Suspended' && <Badge tone="danger">{t`Suspended`}</Badge>}
                </div>
                <button type="button" tabIndex={-1} onClick={() => setOpenId(mess._id)} className="block min-h-8 w-full truncate text-left text-sm text-muted">{t`${num(mess.memberCount)} people`}, {mess.creator?.email ?? t`Unknown`}</button>
              </div>
              <span className="hidden w-44 text-sm text-muted lg:block">{mess.lastMeal ? t`Last meal ${formatDay(mess.lastMeal)}` : t`No meals yet`}</span>
              <DaysBadge end={mess.subscriptionExpiresAt} />
              <div className="ml-auto flex gap-1">
                <IconButton icon={Crown} label={t`Change the subscription of ${mess.name}`} onClick={() => setEditingId(mess._id)} />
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
      <SubscriptionEditor mess={data.messes.find((mess) => mess._id === editingId) ?? null} mode="add" onClose={() => setEditingId(null)} />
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
          <section><h3 className="mb-2 font-semibold text-ink">{t`Accounts`}</h3><div className="overflow-hidden rounded-card border border-line"><AccountsTable members={data.report.members} former={data.report.former} /></div></section>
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
      <section>
        <h3 className="mb-1 flex flex-wrap items-center gap-2 font-semibold text-ink">{t`Subscription`}<DaysBadge end={mess.subscriptionExpiresAt} /></h3>
        <SubscriptionHistory rows={data.history} />
      </section>
    </div>
  );
}
