'use client';

import { type FormEvent, useState } from 'react';
import { useAuth, useMe } from '@/context/AuthContext';
import { deleteMess, updateMess } from '@/app/actions/messActions';
import { Button, Card, Denied, Field, Input, Modal, PageHeader, Switch } from '@/components/ui';
import { useAct } from '@/lib/data';
import { isManager } from '@/lib/format';
import type { TabKey } from '@/lib/types';

const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: 'ledger', label: 'খতিয়ান', hint: 'প্রতিটি মিল, জমা আর খরচের তালিকা' },
  { key: 'history', label: 'মাসের হিসাব', hint: 'চলমান ও আগের মাসের রিপোর্ট' },
];

export default function SettingsPage() {
  const me = useMe();
  const { signOut } = useAuth();
  const { act, busy } = useAct();
  const [name, setName] = useState(me.mess?.name ?? '');
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  if (!isManager(me) || !me.mess) return <Denied />;
  const { mess } = me;

  const rename = (event: FormEvent) => {
    event.preventDefault();
    void act('name', () => updateMess({ name }), 'মেসের নাম বদলানো হয়েছে');
  };
  const remove = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('delete', () => deleteMess(typed), 'মেস মুছে গেছে')) await signOut();
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="সেটিংস" />
      <div className="space-y-4">
        <Card order={0} className="p-4 sm:p-5">
          <form onSubmit={rename} className="flex items-end gap-3">
            <div className="flex-1"><Field label="মেসের নাম"><Input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></Field></div>
            <Button type="submit" busy={busy === 'name'} disabled={!name.trim() || name.trim() === mess.name}>সেভ করুন</Button>
          </form>
        </Card>
        <Card order={1} className="px-4 pt-4 pb-1 sm:px-5">
          <h2 className="text-base">সদস্যরা যা দেখতে পাবেন</h2>
          <div className="divide-y divide-line">
            {TABS.map(({ key, ...tab }) => (
              <Switch key={key} {...tab} checked={mess.visibleTabs[key] !== false} disabled={busy === key} onChange={(value) => act(key, () => updateMess({ visibleTabs: { [key]: value } }))} />
            ))}
          </div>
        </Card>
        <Card order={2} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="flex-1 basis-60"><h2 className="text-base">মেস মুছে ফেলুন</h2><p className="text-[15px] text-muted">সব মাস, মিল, জমা, খরচ আর চ্যাট চিরতরে মুছে যাবে।</p></div>
          <Button variant="dangerGhost" onClick={() => setDeleting(true)}>মেস মুছুন</Button>
        </Card>
      </div>
      <Modal open={deleting} onClose={() => { setDeleting(false); setTyped(''); }} title="মেস মুছে ফেলবেন?">
        <form onSubmit={remove} className="grid gap-4">
          <p>এটি আর ফেরানো যাবে না। সব সদস্য মেস থেকে বেরিয়ে যাবেন।</p>
          <Field label={`নিশ্চিত করতে লিখুন: ${mess.name}`}><Input required autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} /></Field>
          <Button type="submit" variant="danger" busy={busy === 'delete'} disabled={typed !== mess.name}>চিরতরে মুছে ফেলুন</Button>
        </form>
      </Modal>
    </div>
  );
}
