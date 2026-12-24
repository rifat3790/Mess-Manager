'use client';

import { type FormEvent, useState } from 'react';
import { useAuth, useMe } from '@/context/AuthContext';
import { deleteMess, updateMess } from '@/app/actions/messActions';
import { Button, Card, Denied, Field, Input, Modal, PageHeader, Switch } from '@/components/ui';
import { instant, useAct } from '@/lib/data';
import { isManager } from '@/lib/format';
import type { TabKey } from '@/lib/types';
import { t } from '@/lib/i18n';

const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: 'ledger', get label() { return t`Ledger`; }, get hint() { return t`A list of every meal, deposit and expense`; } },
  { key: 'history', get label() { return t`Monthly accounts`; }, get hint() { return t`Reports for the active and past months`; } },
];

export default function SettingsPage() {
  const me = useMe();
  const { signOut } = useAuth();
  const { act, busy } = useAct();
  const [name, setName] = useState(me.mess?.name ?? '');
  const [cutoff, setCutoff] = useState(me.mess?.mealCutoff ?? '');
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  if (!isManager(me) || !me.mess) return <Denied />;
  const { mess } = me;

  const rename = (event: FormEvent) => {
    event.preventDefault();
    void act('name', () => updateMess({ name }), t`Mess name changed`);
  };
  const saveCutoff = (event: FormEvent) => {
    event.preventDefault();
    void act('cutoff', () => updateMess({ mealCutoff: cutoff }), t`Time saved`);
  };
  const remove = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('delete', () => deleteMess(typed), t`Mess deleted`)) await signOut();
  };

  return (
    <>
      <PageHeader title={t`Mess settings`} />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
        <Card order={0} className="p-4 sm:p-5">
          <form onSubmit={rename} className="flex items-end gap-3">
            <div className="flex-1"><Field label={t`Mess name`}><Input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></Field></div>
            <Button type="submit" busy={busy === 'name'} disabled={!name.trim() || name.trim() === mess.name}>{t`Save`}</Button>
          </form>
        </Card>
        <Card order={1} className="p-4 sm:p-5">
          <form onSubmit={saveCutoff}>
            <div className="flex items-end gap-3">
              <div className="flex-1"><Field label={t`Last time to ask for today's meals`}><Input type="time" value={cutoff} onChange={(event) => setCutoff(event.target.value)} /></Field></div>
              <Button type="submit" busy={busy === 'cutoff'} disabled={cutoff === mess.mealCutoff}>{t`Save`}</Button>
            </div>
            <p className="mt-1.5 text-sm text-muted">{t`After this time members can only ask for tomorrow. Leave it empty for no limit.`}</p>
          </form>
        </Card>
        <Card order={2} className="px-4 pt-4 pb-1 sm:px-5">
          <h2 className="text-base">{t`What members can see`}</h2>
          <div className="divide-y divide-line">
            {TABS.map(({ key, ...tab }) => (
              <Switch key={key} {...tab} checked={mess.visibleTabs[key] !== false} disabled={busy === key} onChange={(value) => act(key, () => updateMess({ visibleTabs: { [key]: value } }), undefined, instant('me', (person) => (person.mess ? { ...person, mess: { ...person.mess, visibleTabs: { ...person.mess.visibleTabs, [key]: value } } } : person)))} />
            ))}
          </div>
        </Card>
        <Card order={3} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="flex-1 basis-60"><h2 className="text-base">{t`Delete the mess`}</h2><p className="text-[15px] text-muted">{t`All months, meals, deposits, expenses and chats will be deleted for good.`}</p></div>
          <Button variant="dangerGhost" onClick={() => setDeleting(true)}>{t`Delete mess`}</Button>
        </Card>
      </div>
      <Modal open={deleting} onClose={() => { setDeleting(false); setTyped(''); }} title={t`Delete this mess?`}>
        <form onSubmit={remove} className="grid gap-4">
          <p>{t`This cannot be undone. Every member will leave the mess.`}</p>
          <Field label={t`To confirm, type: ${mess.name}`}><Input required autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} /></Field>
          <Button type="submit" variant="danger" busy={busy === 'delete'} disabled={typed !== mess.name}>{t`Delete for good`}</Button>
        </form>
      </Modal>
    </>
  );
}
