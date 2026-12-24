'use client';

import { type FormEvent, useState } from 'react';
import { Hourglass, LogOut, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cancelJoin, createMess, joinMess } from '@/app/actions/messActions';
import { Button, Card, Field, Input, Segments } from '@/components/ui';
import { SUPPORT_EMAIL } from '@/lib/config';
import { useAct } from '@/lib/data';
import type { Me } from '@/lib/types';
import { Logo } from './Logo';

function Frame({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-6 size-14" />
      <Card order={0} className="w-full max-w-md p-6 sm:p-8">{children}</Card>
      <Button variant="ghost" icon={LogOut} onClick={signOut} className="mt-4">লগআউট</Button>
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
        <h1 className="mt-4 text-xl">ম্যানেজারের অনুমতির অপেক্ষা</h1>
        <p className="mt-2">
          <b className="font-semibold text-ink">{me.mess.name}</b> মেসে আপনার অনুরোধ পাঠানো হয়েছে। ম্যানেজার মঞ্জুর করলেই ঢুকতে পারবেন।
        </p>
        <div className="mt-6 grid gap-2">
          <Button icon={RefreshCw} busy={busy === 'check'} onClick={() => act('check', async () => { await onChange(); return { success: true }; })}>
            মঞ্জুর হয়েছে কি না দেখুন
          </Button>
          <Button variant="secondary" busy={busy === 'cancel'} onClick={() => act('cancel', cancelJoin, 'অনুরোধ তুলে নেওয়া হয়েছে')}>
            অনুরোধ তুলে নিন
          </Button>
        </div>
      </Frame>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === 'join') void act('save', () => joinMess(code), 'অনুরোধ পাঠানো হয়েছে');
    else void act('save', () => createMess(name), 'মেস খোলা হয়েছে');
  };

  return (
    <Frame>
      <h1 className="text-xl">স্বাগতম, {me.name}</h1>
      <p className="mt-1 mb-5 text-muted">শুরু করতে একটি মেসে যোগ দিন, অথবা নতুন মেস খুলুন।</p>
      <Segments
        label="কীভাবে শুরু করবেন"
        value={mode}
        onChange={setMode}
        options={[{ value: 'join', label: 'মেসে যোগ দিন' }, { value: 'create', label: 'নতুন মেস খুলুন' }]}
      />
      <form onSubmit={submit} className="mt-5 grid gap-5">
        {mode === 'join' ? (
          <Field label="মেস কোড" hint="ম্যানেজারের কাছ থেকে ৬ অক্ষরের কোডটি নিন।">
            <Input
              key="code" required minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              className="text-center text-lg font-semibold tracking-[0.35em]"
            />
          </Field>
        ) : (
          <Field label="মেসের নাম" hint="আপনি এই মেসের ম্যানেজার হবেন।">
            <Input key="name" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="যেমন: মহাখালী মেস" />
          </Field>
        )}
        <Button type="submit" busy={busy === 'save'}>{mode === 'join' ? 'অনুরোধ পাঠান' : 'মেস খুলুন'}</Button>
      </form>
    </Frame>
  );
}

export function Suspended({ onCheck }: { onCheck: () => Promise<unknown> }) {
  const { act, busy } = useAct();
  return (
    <Frame>
      <ShieldAlert className="size-8 text-danger-500" aria-hidden />
      <h1 className="mt-4 text-xl">মেসটি সাময়িকভাবে স্থগিত</h1>
      <p className="mt-2">সুপার অ্যাডমিন এই মেসটি স্থগিত রেখেছেন। আবার চালু করতে সাপোর্টে যোগাযোগ করুন। আপনার হিসাব সংরক্ষিত আছে।</p>
      <div className="mt-6 grid gap-2">
        <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-brand-600 font-medium text-white transition hover:bg-brand-700 active:scale-[0.97]">
          <Mail className="size-4" aria-hidden /> সাপোর্টে ইমেইল করুন
        </a>
        <Button variant="secondary" icon={RefreshCw} busy={busy === 'check'} onClick={() => act('check', async () => { await onCheck(); return { success: true }; })}>
          আবার দেখুন
        </Button>
      </div>
    </Frame>
  );
}
