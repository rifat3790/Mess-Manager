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
import { bn, isManager, ROLE_LABEL } from '@/lib/format';
import { type Member, type Permission, type Permissions, PERMISSIONS } from '@/lib/types';

const ACCESS: Record<Permission, { label: string; hint: string }> = {
  canManageMeals: { label: 'মিল', hint: 'মিল যোগ, বদল, অনুরোধ মঞ্জুর আর মেনু' },
  canManageExpenses: { label: 'খরচ', hint: 'বাজার, যৌথ আর ব্যক্তিগত খরচ' },
  canManageDeposits: { label: 'জমা', hint: 'টাকা জমা আর জরুরি নম্বর' },
  canManageNotices: { label: 'নোটিশ', hint: 'নোটিশ দেওয়া ও বদলানো' },
  canManageBazaar: { label: 'বাজার', hint: 'বাজারের তারিখ আর ফর্দ' },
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
    navigator.clipboard.writeText(me.mess!.code).then(() => toast.success('মেস কোড কপি হয়েছে'), () => toast.error('কপি করা যায়নি'));
  const save = async () => {
    if (editing && (await act('save', () => setPermissions(editing.member._id, editing.permissions), 'অনুমতি বদলানো হয়েছে'))) setEditing(null);
  };

  return (
    <>
      <PageHeader title="সদস্য" hint={`${bn(members.length)} জন`}>
        <Button variant="secondary" icon={Copy} onClick={copyCode}>মেস কোড <b className="font-semibold tracking-wider">{me.mess?.code}</b></Button>
      </PageHeader>

      {pending.length > 0 && (
        <Card order={0} className="mb-4 border-gold-400/50">
          <CardHeader title={`যোগ দিতে চান (${bn(pending.length)})`} />
          <ul className="divide-y divide-line">
            {pending.map((member) => (
              <li key={member._id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <Avatar name={member.name} photo={member.photoURL} />
                <div className="min-w-0 flex-1 basis-40"><p className="truncate font-medium text-ink">{member.name}</p><p className="truncate text-sm text-muted">{member.email}</p></div>
                <Button
                  size="sm" variant="dangerGhost" icon={X}
                  onClick={() => setConfirm({
                    title: 'অনুরোধ বাতিল করবেন?', message: `${member.name} মেসে ঢুকতে পারবেন না। চাইলে আবার অনুরোধ করতে পারবেন।`, action: 'বাতিল করুন',
                    run: () => act('reject', () => rejectMember(member._id), 'অনুরোধ বাতিল হয়েছে'),
                  })}
                >
                  বাতিল
                </Button>
                <Button size="sm" icon={Check} busy={busy === member._id} onClick={() => act(member._id, () => approveMember(member._id), `${member.name} এখন মেসের সদস্য`)}>মঞ্জুর</Button>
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
                  <p className="flex items-center gap-2"><span className="truncate font-medium text-ink">{member.name}</span>{member._id === me._id && <span className="text-sm text-muted">আপনি</span>}</p>
                  <p className="truncate text-sm text-muted">{member.role === 'Member' && granted.length > 0 ? `দায়িত্ব: ${granted.map((key) => ACCESS[key].label).join(', ')}` : member.email}</p>
                </div>
                <Badge tone={member.role === 'Member' ? 'neutral' : 'brand'}>{ROLE_LABEL[member.role]}</Badge>
                {manage && member.role === 'Member' && (
                  <div className="ml-auto flex">
                    <IconButton icon={KeyRound} label={`${member.name}: অনুমতি`} onClick={() => setEditing({ member, permissions: member.permissions })} />
                    <IconButton
                      icon={UserCog} label={`${member.name}-কে ম্যানেজার করুন`}
                      onClick={() => setConfirm({
                        title: `${member.name}-কে ম্যানেজার করবেন?`, message: 'মেসের পুরো দায়িত্ব নতুন ম্যানেজার পাবেন। আপনি সাধারণ সদস্য হয়ে যাবেন।', action: 'ম্যানেজার বদলান',
                        run: () => act('manager', () => changeManager(member._id), 'ম্যানেজার বদলানো হয়েছে'),
                      })}
                    />
                    <IconButton
                      icon={UserMinus} label={`${member.name}-কে বাদ দিন`} danger
                      onClick={() => setConfirm({
                        title: `${member.name}-কে বাদ দেবেন?`, message: 'চলমান মাসে হিসাব থাকলে বাদ দেওয়া যাবে না। আগের মাসের তালিকা থেকেও নামটি সরে যাবে।', action: 'বাদ দিন',
                        run: () => act('remove', () => removeMember(member._id), 'সদস্য বাদ দেওয়া হয়েছে'),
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
        open={!!editing} onClose={() => setEditing(null)} title={editing ? `${editing.member.name}: অনুমতি` : ''}
        footer={<Button busy={busy === 'save'} onClick={save} className="w-full sm:w-auto">অনুমতি সেভ করুন</Button>}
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
