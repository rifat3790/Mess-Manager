'use client';

import { useState } from 'react';
import { Check, Copy, KeyRound, UserMinus, UserCog, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { approveMember, changeManager, rejectMember, removeMember, setPermissions } from '@/app/actions/memberActions';
import {
  Avatar, Badge, Button, Card, CardHeader, Confirm, type Confirmation, IconButton, LoadError, Modal, PageHeader, PageSkeleton, Switch,
} from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { num, isManager, ROLE_LABEL } from '@/lib/format';
import { type Member, type Permission, type Permissions, PERMISSIONS } from '@/lib/types';
import { t } from '@/lib/i18n';

const ACCESS: Record<Permission, { label: string; hint: string }> = {
  canManageMeals: { get label() { return t`Meals`; }, get hint() { return t`Add and edit meals, approve requests, set the menu`; } },
  canManageExpenses: { get label() { return t`Expenses`; }, get hint() { return t`Bazaar, shared and personal expenses`; } },
  canManageDeposits: { get label() { return t`Deposits`; }, get hint() { return t`Deposits and important numbers`; } },
  canManageNotices: { get label() { return t`Notices`; }, get hint() { return t`Post and edit notices`; } },
  canManageBazaar: { get label() { return t`Bazaar`; }, get hint() { return t`Bazaar dates and shopping list`; } },
};

export default function MembersPage() {
  const me = useMe();
  const manage = isManager(me);
  const { data, error, mutate } = useData('members', 30_000);
  const { act, busy } = useAct();
  const [editing, setEditing] = useState<{ member: Member; permissions: Permissions } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const pending = data.filter((member) => member.role === 'Pending');
  const members = data.filter((member) => member.role !== 'Pending');
  const copyCode = () =>
    navigator.clipboard.writeText(me.mess!.code).then(() => toast.success(t`Mess code copied`), () => toast.error(t`Could not copy`));
  const save = async () => {
    if (editing && (await act('save', () => setPermissions(editing.member._id, editing.permissions), t`Permissions changed`))) setEditing(null);
  };

  return (
    <>
      <PageHeader title={t`Members`} hint={t`${num(members.length)} people`}>
        <Button variant="secondary" icon={Copy} onClick={copyCode}>{t`Mess code`}{' '}<b className="font-semibold tracking-wider">{me.mess?.code}</b></Button>
      </PageHeader>

      {pending.length > 0 && (
        <Card order={0} className="mb-4 border-gold-400/50">
          <CardHeader title={t`Waiting to join (${num(pending.length)})`} />
          <ul className="divide-y divide-line">
            {pending.map((member) => (
              <li key={member._id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <Avatar name={member.name} photo={member.photoURL} />
                <div className="min-w-0 flex-1 basis-40"><p className="truncate font-medium text-ink">{member.name}</p><p className="truncate text-sm text-muted">{member.email}</p></div>
                <Button
                  size="sm" variant="dangerGhost" icon={X}
                  onClick={() => setConfirm({
                    title: t`Reject this request?`, message: t`${member.name} will not be able to enter the mess. They can ask again.`, action: t`Reject`,
                    run: () => act('reject', () => rejectMember(member._id), t`Request rejected`),
                  })}
                >
                  {t`Reject`}
                </Button>
                <Button size="sm" icon={Check} busy={busy === member._id} onClick={() => act(member._id, () => approveMember(member._id), t`${member.name} is now a member`)}>{t`Approve`}</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card order={1}>
        <ul className="divide-y divide-line">
          {members.map((member) => {
            const granted = PERMISSIONS.filter((key) => member.permissions[key]);
            return (
              <li key={member._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
                <Avatar name={member.name} photo={member.photoURL} />
                <div className="min-w-0 flex-1 basis-36">
                  <p className="flex items-center gap-2"><span className="truncate font-medium text-ink">{member.name}</span>{member._id === me._id && <span className="text-sm text-muted">{t`You`}</span>}</p>
                  <p className="truncate text-sm text-muted">{member.role === 'Member' && granted.length > 0 ? t`Manages: ${granted.map((key) => ACCESS[key].label).join(', ')}` : member.email}</p>
                </div>
                <Badge tone={member.role === 'Member' ? 'neutral' : 'brand'}>{ROLE_LABEL[member.role]}</Badge>
                {manage && member.role === 'Member' && (
                  <div className="ml-auto flex">
                    <IconButton icon={KeyRound} label={t`${member.name}: permissions`} onClick={() => setEditing({ member, permissions: member.permissions })} />
                    <IconButton
                      icon={UserCog} label={t`Make ${member.name} the manager`}
                      onClick={() => setConfirm({
                        title: t`Make ${member.name} the manager?`, message: t`The new manager takes over the whole mess. You become an ordinary member.`, action: t`Change manager`,
                        run: () => act('manager', () => changeManager(member._id), t`Manager changed`),
                      })}
                    />
                    <IconButton
                      icon={UserMinus} label={t`Remove ${member.name}`} danger
                      onClick={() => setConfirm({
                        title: t`Remove ${member.name}?`, message: t`Members with entries in the active month cannot be removed. Their name also disappears from past months.`, action: t`Remove`,
                        run: () => act('remove', () => removeMember(member._id), t`Member removed`),
                      })}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <Modal
        open={!!editing} onClose={() => setEditing(null)} title={editing ? t`${editing.member.name}: permissions` : ''}
        footer={<Button busy={busy === 'save'} onClick={save} className="w-full sm:w-auto">{t`Save permissions`}</Button>}
      >
        <div className="divide-y divide-line">
          {editing && PERMISSIONS.map((key) => (
            <Switch key={key} {...ACCESS[key]} checked={editing.permissions[key]} onChange={(value) => setEditing({ ...editing, permissions: { ...editing.permissions, [key]: value } })} />
          ))}
        </div>
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
