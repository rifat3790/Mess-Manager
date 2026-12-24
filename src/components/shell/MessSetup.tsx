'use client';

import { type FormEvent, useState } from 'react';
import { Headset, Hourglass, LogOut, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth, useMe } from '@/context/AuthContext';
import { cancelJoin, createMess, joinMess } from '@/app/actions/messActions';
import { SupportChat } from '@/components/SupportChat';
import { Button, Card, Field, Input, Modal, Segments } from '@/components/ui';
import { SUPPORT_EMAIL } from '@/lib/config';
import { useAct } from '@/lib/data';
import { useLive } from '@/lib/use-live';
import type { Me } from '@/lib/types';
import { Logo } from './Logo';
import { t } from '@/lib/i18n';

/** Around the screens of someone who cannot enter a mess yet. Approval shows at once, and support is within reach. */
function Frame({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  const me = useMe();
  const [asking, setAsking] = useState(false);
  useLive(me);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-6 size-14" />
      <Card order={0} className="w-full max-w-md p-6 sm:p-8">{children}</Card>
      <div className="mt-4 flex gap-1">
        <Button variant="ghost" icon={Headset} onClick={() => setAsking(true)}>{t`Support`}</Button>
        <Button variant="ghost" icon={LogOut} onClick={signOut}>{t`Log out`}</Button>
      </div>
      <Modal open={asking} onClose={() => setAsking(false)} title={t`Support`}><div className="-mx-5 -mb-5 flex h-[65dvh] flex-col sm:h-[28rem]"><SupportChat /></div></Modal>
    </main>
  );
}

/** Shown to someone who is signed in but not yet in a mess. */
export function MessSetup({ me, onChange }: { me: Me; onChange: () => Promise<unknown> }) {
  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const { act, busy } = useAct();

  if (me.mess) {
    return (
      <Frame>
        <Hourglass className="size-8 text-gold-400" aria-hidden />
        <h1 className="mt-4 text-xl">{t`Waiting for the manager`}</h1>
        <p className="mt-2">
          {t`${me.mess.name} has received your request. You can enter once the manager approves it.`}
        </p>
        <div className="mt-6 grid gap-2">
          <Button icon={RefreshCw} busy={busy === 'check'} onClick={() => act('check', async () => { await onChange(); return { success: true }; })}>
            {t`Check again`}
          </Button>
          <Button variant="secondary" busy={busy === 'cancel'} onClick={() => act('cancel', cancelJoin, t`Request withdrawn`)}>
            {t`Withdraw request`}
          </Button>
        </div>
      </Frame>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === 'join') void act('save', () => joinMess(code), t`Request sent`);
    else void act('save', () => createMess(name), t`Mess created`);
  };

  return (
    <Frame>
      <h1 className="text-xl">{t`Welcome, ${me.name}`}</h1>
      <p className="mt-1 mb-5 text-muted">{t`Join a mess to begin, or open a new one.`}</p>
      <Segments
        label={t`How to begin`}
        value={mode}
        onChange={setMode}
        options={[{ value: 'join', label: t`Join a mess` }, { value: 'create', label: t`Open a new mess` }]}
      />
      <form onSubmit={submit} className="mt-5 grid gap-5">
        {mode === 'join' ? (
          <Field label={t`Mess code`} hint={t`Ask your manager for the 6-character code.`}>
            <Input
              key="code" required minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              className="text-center text-lg font-semibold tracking-[0.35em]"
            />
          </Field>
        ) : (
          <Field label={t`Mess name`} hint={t`You will be the manager of this mess.`}>
            <Input key="name" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder={t`For example: Green View Mess`} />
          </Field>
        )}
        <Button type="submit" busy={busy === 'save'}>{mode === 'join' ? t`Send request` : t`Open mess`}</Button>
      </form>
    </Frame>
  );
}

export function Suspended({ onCheck }: { onCheck: () => Promise<unknown> }) {
  const { act, busy } = useAct();
  return (
    <Frame>
      <ShieldAlert className="size-8 text-danger-500" aria-hidden />
      <h1 className="mt-4 text-xl">{t`This mess is suspended for now`}</h1>
      <p className="mt-2">{t`The super admin has suspended this mess. Contact support to reopen it. Your accounts are safe.`}</p>
      <div className="mt-6 grid gap-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-brand-600 font-medium text-white transition hover:bg-brand-hover active:scale-[0.97]">
          <Mail className="size-4" aria-hidden />{' '}{t`Email support`}
        </a>
        <Button variant="secondary" icon={RefreshCw} busy={busy === 'check'} onClick={() => act('check', async () => { await onCheck(); return { success: true }; })}>
          {t`Look again`}
        </Button>
      </div>
    </Frame>
  );
}
