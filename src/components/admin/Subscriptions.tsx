'use client';

import { useState } from 'react';
import { CalendarCog, Crown, Download, Minus, Plus } from 'lucide-react';
import { CopyCode } from '@/components/CopyCode';
import { Avatar, Button, Card, Empty, IconButton, LoadError, PageHeader, PageSkeleton, SearchInput, Segments, Select } from '@/components/ui';
import { downloadCsv } from '@/lib/csv';
import { useData } from '@/lib/data';
import { dayKey, formatDate } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import { daysLeft, subscriptionState, type SubscriptionState } from '@/lib/subscription';
import type { AdminMess, AdminUser } from '@/lib/types';
import { count, has, Kpis } from './shared';
import { DaysBadge, type Mode, SubscriptionEditor } from './subscription';

type Order = 'soon' | 'long' | 'name';
const PAGE = 60;
const STATES: SubscriptionState[] = ['active', 'ending', 'ended', 'none'];
const label = (state: SubscriptionState) =>
  ({ active: t`Active`, ending: t`Ends within a week`, ended: t`Ended`, none: t`Never had one` })[state];

const endOf = (mess?: AdminMess) => mess?.subscriptionExpiresAt ?? null;
/** What runs out first comes first, then what has run out, then those that never had one. */
const urgency = (mess?: AdminMess) => {
  const end = endOf(mess);
  if (!end) return Infinity;
  const time = new Date(end).getTime();
  return daysLeft(end) > 0 ? time : 1e14 - time;
};

export default function Subscriptions() {
  const { data, error, mutate } = useData('admin', 20_000);
  const [view, setView] = useState<'messes' | 'people'>('messes');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SubscriptionState | 'all'>('all');
  const [order, setOrder] = useState<Order>('soon');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<{ id: string; mode: Mode } | null>(null);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const byId = new Map(data.messes.map((mess) => [mess._id, mess]));
  const messOf = (user: AdminUser) => (user.messId ? byId.get(user.messId) : undefined);
  const fits = (mess?: AdminMess) => filter === 'all' || subscriptionState(endOf(mess)) === filter;
  const compare = (a: { name: string; mess?: AdminMess }, b: { name: string; mess?: AdminMess }) => {
    if (order === 'name') return a.name.localeCompare(b.name);
    if (order === 'long') return daysLeft(endOf(b.mess)) - daysLeft(endOf(a.mess)) || a.name.localeCompare(b.name);
    const [x, y] = [urgency(a.mess), urgency(b.mess)];
    return x === y ? a.name.localeCompare(b.name) : x - y;
  };
  const messes = data.messes
    .map((mess) => ({ name: mess.name, mess }))
    .filter(({ mess }) => fits(mess) && has(search, mess.name, mess.code, mess.creator?.name, mess.creator?.email))
    .sort(compare);
  const people = data.users
    .filter((user) => user.role !== 'Super Admin')
    .map((user) => ({ name: user.name, user, mess: messOf(user) }))
    .filter(({ user, mess }) => fits(mess) && has(search, user.name, user.email, mess?.name, mess?.code))
    .sort(compare);
  const size = view === 'messes' ? messes.length : people.length;
  const editingMess = editing ? (byId.get(editing.id) ?? null) : null;

  const reset = () => setLimit(PAGE);
  const cells = (mess?: AdminMess) => [label(subscriptionState(endOf(mess))), daysLeft(endOf(mess)), endOf(mess) ? dayKey(endOf(mess)!) : ''];
  const save = () =>
    view === 'messes'
      ? downloadCsv(`subscriptions-${dayKey()}`, [
          [t`Mess`, t`Code`, t`Members`, t`Status`, t`Days left`, t`Subscribed until`],
          ...messes.map(({ mess }) => [mess.name, mess.code, mess.memberCount, ...cells(mess)]),
        ])
      : downloadCsv(`subscriptions-users-${dayKey()}`, [
          [t`Name`, t`Email`, t`Role`, t`Mess`, t`Status`, t`Days left`, t`Subscribed until`],
          ...people.map(({ user, mess }) => [user.name, user.email, ROLE_LABEL[user.role], mess?.name ?? '', ...cells(mess)]),
        ]);

  const controls = (mess: AdminMess) => {
    const running = daysLeft(mess.subscriptionExpiresAt) > 0;
    return (
      <div className="flex gap-1">
        <IconButton icon={Minus} label={t`Reduce the time of ${mess.name}`} disabled={!running} onClick={() => setEditing({ id: mess._id, mode: 'reduce' })} />
        <IconButton icon={Plus} label={t`Add time to ${mess.name}`} onClick={() => setEditing({ id: mess._id, mode: 'add' })} />
        <IconButton icon={CalendarCog} label={t`Set the last day of ${mess.name}`} onClick={() => setEditing({ id: mess._id, mode: 'until' })} />
      </div>
    );
  };
  const time = (mess?: AdminMess) => (
    <div className="flex min-w-36 flex-col items-start gap-0.5">
      <DaysBadge end={endOf(mess)} />
      {endOf(mess) && <span className="pl-1 text-sm text-muted">{formatDate(endOf(mess)!)}</span>}
    </div>
  );

  return (
    <>
      <PageHeader title={t`Subscriptions`} hint={t`One subscription covers everyone in the mess`}>
        <Button variant="secondary" icon={Download} onClick={save} disabled={!size}>{t`Excel file`}</Button>
      </PageHeader>
      <Kpis
        className="mb-4 lg:grid-cols-4"
        items={STATES.map((state) => {
          const rows = data.messes.filter((mess) => subscriptionState(mess.subscriptionExpiresAt) === state);
          return { label: label(state), value: rows.length, format: count, note: t`${num(rows.reduce((sum, mess) => sum + mess.memberCount, 0))} people` };
        })}
      />
      <Card order={3}>
        <div className="grid gap-3 border-b border-line p-4 *:min-w-0 sm:grid-cols-2 sm:px-5 xl:grid-cols-[auto_1fr_auto_auto]">
          <Segments label={t`Show by`} value={view} onChange={(value) => { setView(value); reset(); }} options={[{ value: 'messes', label: t`Messes` }, { value: 'people', label: t`Users` }]} />
          <SearchInput placeholder={t`Name, email or mess`} value={search} onChange={(event) => { setSearch(event.target.value); reset(); }} />
          <Select aria-label={t`Show`} value={filter} onChange={(event) => { setFilter(event.target.value as typeof filter); reset(); }}>
            <option value="all">{t`All`}</option>
            {STATES.map((state) => <option key={state} value={state}>{label(state)}</option>)}
          </Select>
          <Select aria-label={t`Sort`} value={order} onChange={(event) => setOrder(event.target.value as Order)}>
            <option value="soon">{t`Ends first`}</option>
            <option value="long">{t`Most days left`}</option>
            <option value="name">{t`Name`}</option>
          </Select>
        </div>
        <ul className="divide-y divide-line">
          {view === 'messes'
            ? messes.slice(0, limit).map(({ mess }) => (
                <li key={mess._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-sunken/60 sm:px-5">
                  <div className="min-w-0 flex-1 basis-52">
                    <div className="flex flex-wrap items-center gap-x-1"><span className="font-medium text-ink">{mess.name}</span><CopyCode code={mess.code} className="text-muted hover:bg-sunken hover:text-ink" /></div>
                    <p className="truncate text-sm text-muted">{t`${num(mess.memberCount)} people`}, {mess.creator?.email ?? t`Unknown`}</p>
                  </div>
                  {time(mess)}
                  <div className="ml-auto">{controls(mess)}</div>
                </li>
              ))
            : people.slice(0, limit).map(({ user, mess }) => (
                <li key={user._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-sunken/60 sm:px-5">
                  <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                    <Avatar name={user.name} photo={user.photoURL} />
                    <div className="min-w-0"><p className="truncate font-medium text-ink">{user.name}</p><p className="truncate text-sm text-muted">{mess ? `${mess.name}, ${ROLE_LABEL[user.role]}` : t`No mess`}</p></div>
                  </div>
                  {time(mess)}
                  <div className="ml-auto min-w-30">{mess && controls(mess)}</div>
                </li>
              ))}
        </ul>
        {size === 0 && <Empty icon={Crown} title={t`Nothing matches`} />}
        {size > limit && <div className="border-t border-line p-3 text-center"><Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>{t`Show more`}</Button></div>}
      </Card>
      <SubscriptionEditor mess={editingMess} mode={editing?.mode ?? 'add'} onClose={() => setEditing(null)} />
    </>
  );
}
