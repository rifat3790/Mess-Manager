'use client';

import { type FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Card, Field, IconButton, Input } from '@/components/ui';
import { Logo } from '@/components/shell/Logo';
import { useAuth } from '@/context/AuthContext';
import { loadAuth } from '@/lib/firebase';
import { setSignupName } from '@/lib/session';

type Mode = 'login' | 'register' | 'forgot';

const ERRORS: Record<string, string> = {
  'auth/invalid-credential': 'ইমেইল অথবা পাসওয়ার্ড ভুল।',
  'auth/wrong-password': 'ইমেইল অথবা পাসওয়ার্ড ভুল।',
  'auth/user-not-found': 'ইমেইল অথবা পাসওয়ার্ড ভুল।',
  'auth/invalid-email': 'ইমেইল ঠিকানাটি সঠিক নয়।',
  'auth/email-already-in-use': 'এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।',
  'auth/weak-password': 'পাসওয়ার্ড অন্তত ৬ অক্ষরের দিন।',
  'auth/too-many-requests': 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  'auth/network-request-failed': 'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
  'auth/popup-blocked': 'ব্রাউজার Google-এর উইন্ডো আটকে দিয়েছে। পপআপ চালু করুন।',
  'auth/user-disabled': 'এই অ্যাকাউন্টটি বন্ধ আছে।',
};
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

const COPY = {
  login: { title: 'লগইন করুন', hint: 'মেসের হিসাব দেখতে লগইন করুন।', action: 'লগইন' },
  register: { title: 'নতুন অ্যাকাউন্ট', hint: 'অ্যাকাউন্ট খুলে মেসে যোগ দিন।', action: 'অ্যাকাউন্ট খুলুন' },
  forgot: { title: 'পাসওয়ার্ড বদলান', hint: 'আপনার ইমেইলে একটি লিংক পাঠানো হবে।', action: 'লিংক পাঠান' },
};

export function AuthForm({ initial }: { initial: 'login' | 'register' }) {
  const { status, error: accountError } = useAuth();
  const [mode, setMode] = useState<Mode>(initial);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState<'form' | 'google' | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  // Loaded early, so that the browser still links Google's popup to the click.
  useEffect(() => void loadAuth(), []);

  const attempt = async (kind: 'form' | 'google', work: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    try {
      await work();
    } catch (cause) {
      const code = (cause as { code?: string }).code ?? '';
      if (!CANCELLED.includes(code)) setError(ERRORS[code] ?? 'সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setBusy(null);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void attempt('form', async () => {
      const { auth, sdk } = await loadAuth();
      if (mode === 'forgot') {
        await sdk.sendPasswordResetEmail(auth, email.trim()).catch((cause) => {
          // Do not reveal whether an account exists for this address.
          if (cause.code !== 'auth/user-not-found') throw cause;
        });
        setSent(true);
        return;
      }
      setSignupName(mode === 'register' ? name.trim() : undefined);
      if (mode === 'register') await sdk.createUserWithEmailAndPassword(auth, email.trim(), password);
      else await sdk.signInWithEmailAndPassword(auth, email.trim(), password);
      setSignedIn(true);
    });
  };

  const google = () =>
    attempt('google', async () => {
      const { auth, sdk } = await loadAuth();
      setSignupName(undefined);
      await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider());
      setSignedIn(true);
    });

  const switchTo = (next: Mode) => {
    setMode(next);
    setError('');
    setSent(false);
  };

  const copy = COPY[mode];
  const problem = error || (status === 'error' ? accountError : '');
  const opening = signedIn && !problem;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <Welcome />
      <div className="flex flex-col items-center justify-center px-4 py-10">
        <div className="mb-6 flex items-center gap-3 lg:hidden">
          <Logo className="size-11" />
          <span className="text-xl font-semibold text-ink">মেস ম্যানেজার</span>
        </div>
        <Card key={mode} order={0} className="w-full max-w-md p-6 sm:p-8">
          <h1 className="text-2xl">{copy.title}</h1>
          <p className="mt-1 text-muted">{copy.hint}</p>

          {problem && <p role="alert" className="mt-4 animate-enter rounded-control bg-danger-50 px-3.5 py-2.5 text-danger-700">{problem}</p>}
          {sent && <p role="status" className="mt-4 animate-enter rounded-control bg-brand-50 px-3.5 py-2.5 text-brand-700">লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।</p>}

          <form onSubmit={submit} className="mt-5 grid gap-4">
            {mode === 'register' && (
              <Field label="আপনার নাম"><Input required maxLength={60} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field>
            )}
            <Field label="ইমেইল"><Input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
            {mode !== 'forgot' && (
              <div className="relative">
                <Field label="পাসওয়ার্ড">
                  <Input
                    required minLength={mode === 'register' ? 6 : undefined} type={visible ? 'text' : 'password'} value={password} className="pr-12"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'} onChange={(event) => setPassword(event.target.value)}
                  />
                </Field>
                <IconButton icon={visible ? EyeOff : Eye} label={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'} onClick={() => setVisible(!visible)} className="absolute right-0.5 bottom-0.5" />
              </div>
            )}
            {mode === 'login' && (
              <button type="button" onClick={() => switchTo('forgot')} className="-mt-1 justify-self-end text-[15px] font-medium text-brand-700 hover:underline">পাসওয়ার্ড ভুলে গেছেন?</button>
            )}
            <Button type="submit" busy={busy === 'form' || opening} disabled={!!busy}>{opening ? 'খুলছে' : copy.action}</Button>
          </form>

          {mode === 'forgot' ? (
            <Button variant="ghost" onClick={() => switchTo('login')} className="mt-2 w-full">লগইনে ফিরে যান</Button>
          ) : (
            <>
              <div className="my-5 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">অথবা</div>
              <Button variant="secondary" busy={busy === 'google'} disabled={!!busy || opening} onClick={google} className="w-full">
                {busy !== 'google' && <GoogleMark />} Google দিয়ে চালিয়ে যান
              </Button>
              <p className="mt-6 text-center">
                {mode === 'login' ? 'অ্যাকাউন্ট নেই?' : 'অ্যাকাউন্ট আছে?'}{' '}
                <Link href={mode === 'login' ? '/register' : '/login'} className="font-semibold text-brand-700 hover:underline">{mode === 'login' ? 'নতুন খুলুন' : 'লগইন করুন'}</Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </main>
  );
}

/** A sample of the ledger, so newcomers see what the app does before they sign up. */
function Welcome() {
  const rows = [
    { name: 'মিল', note: 'সকাল, দুপুর, রাত', value: '২.৫' },
    { name: 'বাজার', note: 'চাল, ডাল, মুরগি', value: '৳১,২৪০' },
    { name: 'জমা', note: 'মাসের শুরুতে', value: '৳৩,০০০' },
  ];
  return (
    <section className="relative hidden flex-col justify-between overflow-hidden bg-brand-950 p-12 text-white lg:flex xl:p-16">
      <div className="flex items-center gap-3 text-lg font-semibold"><Logo className="size-11" /> মেস ম্যানেজার</div>
      <div>
        <p className="max-w-lg text-5xl leading-[1.2] font-semibold tracking-tight text-balance">কে কত খেল, কে কত দিল, সব হিসাব পরিষ্কার।</p>
        <div className="mt-10 max-w-md rounded-card bg-white/6">
          {rows.map((row, index) => (
            <div key={row.name} style={{ '--i': index + 2 } as React.CSSProperties} className="rise flex items-baseline justify-between border-b border-white/10 px-5 py-3.5">
              <span><span className="font-medium">{row.name}</span> <span className="ml-2 text-white/55">{row.note}</span></span>
              <span className="text-lg font-semibold tabular-nums">{row.value}</span>
            </div>
          ))}
          <div style={{ '--i': 5 } as React.CSSProperties} className="rise flex items-baseline justify-between px-5 py-4 text-gold-400">
            <span className="font-medium">মিল রেট নিজে থেকেই</span><span className="text-2xl font-semibold">৳৪৯.৬</span>
          </div>
        </div>
      </div>
      <p className="text-white/55">মিল, বাজার, জমা আর খরচ এক জায়গায়।</p>
    </section>
  );
}

const GoogleMark = () => (
  <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.95 11.95 0 0 0 0 12c0 1.94.47 3.76 1.29 5.38l3.98-3.09z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
  </svg>
);
