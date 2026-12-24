'use client';

import { type ComponentProps, type FormEvent, useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CircleAlert, Copy, ExternalLink, Eye, EyeOff, LockKeyhole, type LucideIcon, Mail, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
import { useSWRConfig } from 'swr';
import { LedgerDemo } from '@/components/LedgerDemo';
import { Button, Field, IconButton, Input, Segments } from '@/components/ui';
import { LanguageToggle, ThemeToggle } from '@/components/shell/Toggles';
import { Logo } from '@/components/shell/Logo';
import { useAuth } from '@/context/AuthContext';
import { copyText } from '@/lib/clipboard';
import { loadAuth } from '@/lib/firebase';
import { t } from '@/lib/i18n';
import { chromeLink, inAppBrowser } from '@/lib/in-app';
import { setSignupName, syncSession, UserError } from '@/lib/session';

type Mode = 'login' | 'register' | 'forgot';

const wrong = () => t`Wrong email or password. If you joined with Google, use the Google button.`;
const offline = () => t`Check your internet connection and try again.`;
const ERRORS: Record<string, () => string> = {
  'auth/invalid-credential': wrong,
  'auth/invalid-login-credentials': wrong,
  'auth/wrong-password': wrong,
  'auth/user-not-found': wrong,
  'auth/missing-password': () => t`Enter your password.`,
  'auth/missing-email': () => t`Enter your email address.`,
  'auth/invalid-email': () => t`This email address is not valid.`,
  'auth/email-already-in-use': () => t`An account with this email already exists. Log in instead.`,
  'auth/account-exists-with-different-credential': () => t`An account with this email already exists. Log in instead.`,
  'auth/weak-password': () => t`Use at least 6 characters for the password.`,
  'auth/password-does-not-meet-requirements': () => t`Choose a stronger password.`,
  'auth/too-many-requests': () => t`Too many attempts. Try again in a little while.`,
  'auth/quota-exceeded': () => t`Too many attempts. Try again in a little while.`,
  'auth/network-request-failed': offline,
  'auth/timeout': offline,
  'auth/popup-blocked': () => t`The browser blocked the Google window. Allow pop-ups and try again.`,
  'auth/user-disabled': () => t`This account has been disabled.`,
  'auth/unauthorized-domain': () => t`Google login does not work on this address. Use your email and password.`,
  'auth/operation-not-allowed': () => t`This way of logging in is switched off. Try the other one.`,
  'auth/operation-not-supported-in-this-environment': () => t`Google login does not work in this browser. Open the page in Chrome or Safari.`,
  'auth/web-storage-unsupported': () => t`This browser blocks storage. Turn off private mode or allow cookies, then try again.`,
};
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

const explain = (cause: unknown) => {
  if (cause instanceof UserError) return cause.message;
  if (!navigator.onLine) return offline();
  const code = (cause as { code?: string }).code ?? '';
  // Without a code the login program itself did not arrive.
  return ERRORS[code]?.() ?? (code ? t`Something went wrong. Try again. (${code})` : offline());
};

const COPY = {
  login: { get title() { return t`Welcome back`; }, get hint() { return t`Log in to see your mess accounts.`; }, get action() { return t`Log in`; } },
  register: { get title() { return t`Create an account`; }, get hint() { return t`It is free. Join your mess with its code, or open a new one.`; }, get action() { return t`Create account`; } },
  forgot: { get title() { return t`Reset your password`; }, get hint() { return t`We will send a link to your email.`; }, get action() { return t`Send link`; } },
};

const never = () => () => {};

export function AuthForm({ initial }: { initial: 'login' | 'register' }) {
  const { status, error: accountError, signOut } = useAuth();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  // Until the page is ready, a sent form would only reload it.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const inApp = useSyncExternalStore(never, inAppBrowser, () => null);
  const [mode, setMode] = useState<Mode>(initial);
  const [email, setEmail] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState<'form' | 'google' | 'retry' | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    // Loaded early, so that the browser still links Google's window to the click.
    loadAuth().catch(() => {});
    void fetch('/api/session').catch(() => {});
    router.prefetch('/');
  }, [router]);

  const attempt = async (kind: 'form' | 'google' | 'retry', work: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    try {
      await work();
    } catch (cause) {
      setSignedIn(false);
      if (!CANCELLED.includes((cause as { code?: string }).code ?? '')) setError(explain(cause));
    } finally {
      setBusy(null);
    }
  };
  /** Firebase knows the person now. This opens the app for them, or says why not. */
  const enter = async () => {
    setSignedIn(true);
    await syncSession();
    // The first load follows by itself. After a failed one it has to be asked for.
    if (status === 'error') await mutate('me');
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Read from the fields, because some browsers fill them in without telling the page.
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '');
    const address = read('email').trim();
    void attempt('form', async () => {
      const { auth, sdk } = await loadAuth();
      if (mode === 'forgot') {
        await sdk.sendPasswordResetEmail(auth, address).catch((cause) => {
          // Do not reveal whether an account exists for this address.
          if (cause.code !== 'auth/user-not-found') throw cause;
        });
        setSent(true);
        return;
      }
      setSignupName(mode === 'register' ? read('name').trim() : undefined);
      if (mode === 'register') await sdk.createUserWithEmailAndPassword(auth, address, read('password'));
      else await sdk.signInWithEmailAndPassword(auth, address, read('password'));
      await enter();
    });
  };

  const google = () =>
    attempt('google', async () => {
      const { auth, sdk } = await loadAuth();
      setSignupName(undefined);
      const provider = new sdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await sdk.signInWithPopup(auth, provider);
      await enter();
    });

  const switchTo = (next: Mode) => {
    setMode(next);
    setError('');
    setSent(false);
    if (next !== 'forgot') window.history.replaceState(null, '', next === 'login' ? '/login' : '/register');
  };

  const copy = COPY[mode];
  const stuck = !error && status === 'error';
  const problem = error || (stuck ? accountError : '');
  const opening = signedIn && !problem;
  const waiting = !!busy || opening || !ready;

  return (
    <main className="grid min-h-dvh bg-surface max-lg:grid-rows-[auto_1fr] lg:grid-cols-[1.1fr_1fr]">
      <Welcome />
      <div className="relative z-10 flex flex-col bg-surface max-lg:-mt-6 max-lg:rounded-t-3xl lg:items-center lg:justify-center">
        <div className="absolute top-5 right-6 hidden items-center gap-1 lg:flex"><LanguageToggle /><ThemeToggle /></div>
        <div className="mx-auto w-full max-w-md px-5 pt-5 pb-10 sm:px-8 sm:pt-7 lg:py-16">
          {mode !== 'forgot' && (
            <Segments className="mb-5 h-12 sm:mb-7 rounded-xl *:h-10" label={t`Account`} value={mode} onChange={switchTo} options={[{ value: 'login', label: t`Log in` }, { value: 'register', label: t`New account` }]} />
          )}
          <div key={mode} className="animate-enter">
            <h1 className="text-[1.75rem] tracking-tight">{copy.title}</h1>
            <p className="mt-1 text-muted">{copy.hint}</p>
          </div>

          {problem && (
            <div role="alert" className="mt-5 flex animate-enter items-start gap-2.5 rounded-xl bg-danger-50 px-3.5 py-3 text-danger-700">
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="break-words">{problem}</p>
                {stuck && (
                  <p className="mt-1 flex flex-wrap gap-x-5">
                    <button type="button" disabled={!!busy} onClick={() => attempt('retry', enter)} className="min-h-8 font-semibold underline underline-offset-4">{t`Try again`}</button>
                    <button type="button" onClick={signOut} className="min-h-8 font-semibold underline underline-offset-4">{t`Use another account`}</button>
                  </p>
                )}
              </div>
            </div>
          )}

          {sent ? (
            <div role="status" className="mt-6 animate-enter rounded-xl bg-brand-50 p-5 text-center text-brand-700">
              <MailCheck className="mx-auto size-9" strokeWidth={1.5} aria-hidden />
              <p className="mt-2 font-medium break-words">{email}</p>
              <p>{t`Link sent. Check your inbox and spam folder.`}</p>
            </div>
          ) : (
            <>
              {mode !== 'forgot' && (
                <>
                  {inApp ? <OpenElsewhere system={inApp} /> : (
                    <Button variant="secondary" busy={busy === 'google'} disabled={waiting} onClick={google} className="mt-6 h-12 w-full rounded-xl text-base shadow-sm">
                      {busy !== 'google' && <GoogleMark />}{t`Continue with Google`}
                    </Button>
                  )}
                  <div className="my-5 flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t`or with your email`}</div>
                </>
              )}
              <form method="post" onSubmit={submit} className={mode === 'forgot' ? 'mt-6 grid gap-4' : 'grid gap-4'}>
                {mode === 'register' && <IconField icon={UserRound} label={t`Your name`} name="name" required maxLength={60} autoComplete="name" />}
                <IconField icon={Mail} label={t`Email`} name="email" type="email" inputMode="email" required autoComplete="email" autoCapitalize="none" spellCheck={false} defaultValue={email} onChange={(event) => setEmail(event.target.value)} />
                {mode !== 'forgot' && (
                  <div>
                    <div className="relative">
                      <IconField
                        icon={LockKeyhole} label={t`Password`} name="password" type={visible ? 'text' : 'password'} required minLength={mode === 'register' ? 6 : undefined} className="pr-12"
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
                      />
                      <IconButton icon={visible ? EyeOff : Eye} label={visible ? t`Hide password` : t`Show password`} onClick={() => setVisible(!visible)} className="absolute right-1 bottom-1" />
                    </div>
                    {mode === 'login'
                      ? <button type="button" onClick={() => switchTo('forgot')} className="mt-1 ml-auto block min-h-9 text-[15px] font-medium text-brand-700 hover:underline">{t`Forgot your password?`}</button>
                      : <p className="mt-1.5 text-sm text-muted">{t`At least 6 characters`}</p>}
                  </div>
                )}
                <Button type="submit" busy={busy === 'form' || opening} disabled={waiting} className="group h-12 rounded-xl text-base">
                  {opening ? t`Opening` : copy.action}
                  {!waiting && <ArrowRight className="size-[18px] transition-transform group-hover:translate-x-1" aria-hidden />}
                </Button>
              </form>
            </>
          )}
          {mode === 'forgot' && <Button variant="ghost" onClick={() => switchTo('login')} className="mt-3 h-12 w-full rounded-xl">{t`Back to log in`}</Button>}
          <p className="mt-8 flex items-center justify-center gap-2 text-sm text-muted"><ShieldCheck className="size-4 shrink-0 text-brand-500" aria-hidden />{t`Only the members of your mess see its accounts.`}</p>
        </div>
      </div>
    </main>
  );
}

function IconField({ icon: Icon, label, className, ...props }: ComponentProps<'input'> & { icon: LucideIcon; label: string }) {
  return (
    <Field label={label}>
      <span className="group/field relative block">
        <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted transition-colors group-focus-within/field:text-brand-500" aria-hidden />
        <Input className={`h-12 rounded-xl pl-11 ${className ?? ''}`} {...props} />
      </span>
    </Field>
  );
}

/** Google does not allow logins inside the browsers of Facebook, Messenger and similar apps. */
function OpenElsewhere({ system }: { system: 'android' | 'ios' }) {
  return (
    <div className="mt-6 rounded-xl border border-gold-400/50 bg-gold-50 p-4">
      <p className="font-medium text-ink">{t`Google login does not work inside this app`}</p>
      <p className="mt-0.5 text-[15px]">{system === 'android' ? t`Open the page in Chrome, or use your email below.` : t`Copy the link and open it in Safari, or use your email below.`}</p>
      <Button
        size="sm" variant="secondary" icon={system === 'android' ? ExternalLink : Copy} className="mt-3"
        onClick={() => { if (system === 'android') location.href = chromeLink(); else void copyText(location.href, t`Link copied`); }}
      >
        {system === 'android' ? t`Open in Chrome` : t`Copy link`}
      </Button>
    </div>
  );
}

/** What the app does, shown by a small mess that keeps its accounts while you watch. */
function Welcome() {
  return (
    <section className="relative flex flex-col overflow-hidden bg-brand-950 text-white max-lg:px-5 max-lg:pt-[max(1rem,env(safe-area-inset-top))] max-lg:pb-12 sm:max-lg:px-8 lg:p-12 xl:p-16">
      <div className="aurora" aria-hidden />
      <div className="ruled" aria-hidden />
      <div className="relative flex items-center gap-3 text-lg font-semibold">
        <Logo className="size-10 lg:size-11" /><span className="truncate">{t`Mess Manager`}</span>
        <div className="ml-auto flex items-center gap-1 lg:hidden [&_button]:text-white/80"><LanguageToggle className="bg-white/12 [&_button[aria-pressed=true]]:bg-white [&_button[aria-pressed=true]]:text-[#0a553f]" /><ThemeToggle /></div>
      </div>
      <div className="relative my-auto lg:py-10">
        <h2 className="mt-6 max-w-xl text-[1.65rem] leading-tight tracking-tight text-white sm:text-4xl lg:mt-0 lg:text-[2.75rem] lg:leading-[1.15] xl:text-5xl xl:leading-[1.15]">{t`Who ate, who paid, and what everyone owes.`}</h2>
        <p className="mt-3 max-w-md text-white/65 max-lg:hidden lg:text-lg">{t`Add a meal or a bazaar and the meal rate is right again at once, for everyone.`}</p>
        <LedgerDemo />
      </div>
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
