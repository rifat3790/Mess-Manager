'use client';

import { useState } from 'react';
import { Crown, Download, Trash2, UserRoundCheck, UserRoundX, UsersRound } from 'lucide-react';
import { setUserBlocked, setUserRole } from '@/app/actions/adminActions';
import {
  Avatar, Badge, Button, Card, Confirm, type Confirmation, Empty, IconButton, LoadError, PageHeader, PageSkeleton, SearchInput, Select,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { downloadCsv } from '@/lib/csv';
import { useAct, useData } from '@/lib/data';
import { dayKey, formatDate } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import { daysLeft } from '@/lib/subscription';
import type { AdminUser, Role } from '@/lib/types';
import { DeleteUser } from './DeleteUser';
import { count, has, Kpis } from './shared';
import { DaysBadge, SubscriptionEditor } from './subscription';

const ROLES = ['Super Admin', 'Manager', 'Member', 'Pending'] as const;
const PAGE = 60;

export default function Users() {
  const me = useMe();
  const { data, error, mutate } = useData('admin', 20_000);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Role | 'all' | 'blocked'>('all');
  const [limit, setLimit] = useState(PAGE);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const messes = new Map(data.messes.map((mess) => [mess._id, mess]));
  const endOf = (user: AdminUser) => (user.messId ? messes.get(user.messId)?.subscriptionExpiresAt : null) ?? null;
  const shown = data.users.filter(
    (user) => (filter === 'all' || (filter === 'blocked' ? user.blocked : user.role === filter)) && has(search, user.name, user.email, user.messName),
  );
  const changeRole = (user: AdminUser, next: Role) =>
    setConfirm({
      title: t`Make ${user.name} ${ROLE_LABEL[next]}?`,
      message: next === 'Super Admin' ? t`They will control every mess, user and payment.` : t`Current role: ${ROLE_LABEL[user.role]}`,
      action: t`Change role`, run: () => act('role', () => setUserRole(user._id, next), t`Role changed`),
    });
  const block = (user: AdminUser) =>
    setConfirm({
      title: t`Block ${user.name}?`, message: t`They are signed out everywhere and cannot sign in until you unblock them. Their accounts stay.`, action: t`Block`,
      run: () => act('block', () => setUserBlocked(user._id, true), t`User blocked`),
    });
  const save = () =>
    downloadCsv(`users-${dayKey()}`, [
      [t`Name`, t`Email`, t`Role`, t`Mess`, t`Days left`, t`Joined`],
      ...shown.map((user) => [user.name, user.email, ROLE_LABEL[user.role], user.messName ?? '', daysLeft(endOf(user)), dayKey(user.createdAt)]),
    ]);

  return (
    <>
      <PageHeader title={t`Users`} hint={t`${num(shown.length)} of ${num(data.users.length)}`}>
        <Button variant="secondary" icon={Download} onClick={save} disabled={!shown.length}>{t`Excel file`}</Button>
      </PageHeader>
      <Kpis className="mb-4 lg:grid-cols-4" items={ROLES.map((role) => ({ label: ROLE_LABEL[role], value: data.users.filter((user) => user.role === role).length, format: count }))} />
      <Card order={3}>
        <div className="grid gap-3 border-b border-line p-4 *:min-w-0 sm:grid-cols-[1fr_auto] sm:px-5">
          <SearchInput placeholder={t`Name, email or mess`} value={search} onChange={(event) => { setSearch(event.target.value); setLimit(PAGE); }} />
          <Select aria-label={t`Show`} value={filter} onChange={(event) => { setFilter(event.target.value as typeof filter); setLimit(PAGE); }}>
            <option value="all">{t`All users`}</option>
            {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
            <option value="blocked">{t`Blocked`}</option>
          </Select>
        </div>
        <ul className="divide-y divide-line">
          {shown.slice(0, limit).map((user) => (
            <li key={user._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
              <Avatar name={user.name} photo={user.photoURL} />
              <div className="min-w-0 flex-1 basis-44">
                <p className="flex items-center gap-2"><span className="truncate font-medium text-ink">{user.name}</span>{user.blocked && <Badge tone="danger">{t`Blocked`}</Badge>}</p>
                <p className="truncate text-sm text-muted">{user.email}, {user.messName ?? t`No mess`}</p>
              </div>
              <span className="hidden w-28 text-sm text-muted xl:block">{formatDate(user.createdAt)}</span>
              {user.messId && <DaysBadge end={endOf(user)} />}
              {user._id === me._id ? <Badge tone="brand">{t`You`}</Badge> : (
                <div className="ml-auto flex items-center gap-0.5 max-sm:w-full">
                  <Select aria-label={t`Role of ${user.name}`} className="mr-0.5 w-40 max-sm:flex-1" value={user.role} onChange={(event) => changeRole(user, event.target.value as Role)}>
                    {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                  </Select>
                  {user.blocked
                    ? <IconButton icon={UserRoundCheck} label={t`Unblock ${user.name}`} busy={busy === user._id} onClick={() => act(user._id, () => setUserBlocked(user._id, false), t`User unblocked`)} />
                    : <IconButton icon={UserRoundX} label={t`Block ${user.name}`} danger onClick={() => block(user)} />}
                  {user.messId && <IconButton icon={Crown} label={t`Change the subscription of ${user.messName ?? ''}`} onClick={() => setEditingId(user.messId)} />}
                  <IconButton icon={Trash2} label={t`Delete ${user.name}`} danger onClick={() => setDeletingId(user._id)} />
                </div>
              )}
            </li>
          ))}
        </ul>
        {shown.length === 0 && <Empty icon={UsersRound} title={t`Nothing matches`} />}
        {shown.length > limit && <div className="border-t border-line p-3 text-center"><Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>{t`Show more`}</Button></div>}
      </Card>
      <SubscriptionEditor mess={(editingId && messes.get(editingId)) || null} mode="add" onClose={() => setEditingId(null)} />
      <DeleteUser user={data.users.find((user) => user._id === deletingId) ?? null} onClose={() => setDeletingId(null)} />
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
