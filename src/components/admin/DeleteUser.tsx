'use client';

import { type FormEvent, useState } from 'react';
import { TriangleAlert, Trash2 } from 'lucide-react';
import { deleteUser } from '@/app/actions/adminActions';
import { Button, Field, Input, Modal, Notice, Select, Skeleton, Switch } from '@/components/ui';
import { useAct, useUserDetail } from '@/lib/data';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { AdminUser } from '@/lib/types';

/** Asks before an account is deleted for good, and says exactly what goes and what stays. */
export function DeleteUser({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  return (
    <Modal open={!!user} onClose={onClose} title={user ? t`Delete ${user.name}?` : ''}>
      {user && <Form key={user._id} user={user} onClose={onClose} />}
    </Modal>
  );
}

function Form({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { data, error } = useUserDetail(user._id);
  const { act, busy } = useAct();
  const [name, setName] = useState('');
  const [heirId, setHeirId] = useState('');
  const [withEntries, setWithEntries] = useState(false);
  if (error && !data) return <p>{error.message}</p>;
  if (!data) return <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-11" /></div>;

  const entries = data.meals + data.deposits + data.expenses;
  const ready = name.trim() === user.name.trim() && (!data.heirs.length || !!heirId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (ready && (await act('delete', () => deleteUser(user._id, { name, heirId: heirId || undefined, withEntries }), t`User deleted`))) onClose();
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      <Notice tone="danger" icon={TriangleAlert} title={t`This cannot be undone`}>
        {t`The account, chat messages (${num(data.messages)}), support messages, notifications, votes and bazaar dates are removed from the database. They are signed out on every device.`}
      </Notice>
      {data.heirs.length > 0 && (
        <Field label={t`New manager of ${user.messName ?? ''}`} hint={t`This person is the only manager, so someone has to take over.`}>
          <Select required value={heirId} onChange={(event) => setHeirId(event.target.value)}>
            <option value="">{t`Choose a member`}</option>
            {data.heirs.map((heir) => <option key={heir._id} value={heir._id}>{heir.name}</option>)}
          </Select>
        </Field>
      )}
      {entries > 0 && (
        <div className="rounded-card border border-line px-4 py-1">
          <Switch
            checked={withEntries} onChange={setWithEntries}
            label={t`Also delete ${num(data.meals)} meals, ${num(data.deposits)} deposits and ${num(data.expenses)} personal expenses`}
            hint={withEntries ? t`The meal rate and the balance of everyone else in the mess will change.` : t`They stay in the accounts without a name, so nobody else's balance changes.`}
          />
        </div>
      )}
      <Field label={t`Type the name to confirm`} hint={user.name}><Input required autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Button type="submit" variant="danger" icon={Trash2} disabled={!ready} busy={busy === 'delete'}>{t`Delete user`}</Button>
    </form>
  );
}
