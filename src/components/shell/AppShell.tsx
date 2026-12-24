'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, CheckCheck, Download, LogOut, Megaphone, Menu, WifiOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAccountPreferences } from '@/context/PreferencesContext';
import { CopyCode } from '@/components/CopyCode';
import { markNotificationsRead } from '@/app/actions/boardActions';
import { Avatar, Button, Empty, IconButton, LoadError, Modal, PageSkeleton } from '@/components/ui';
import { type DataKey, instant, useAct, useData, usePrefetch } from '@/lib/data';
import { formatAgo } from '@/lib/dates';
import { num, ROLE_LABEL } from '@/lib/format';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { CallPanel } from './CallPanel';
import { CommandPalette } from './CommandPalette';
import { useInstall } from './InstallPrompt';
import { LiveAlerts, PushPrompt } from './LiveAlerts';
import { Logo } from './Logo';
import { MessSetup, Suspended } from './MessSetup';
import { LanguageToggle, ThemeToggle } from './Toggles';
import { navFor, type NavItem, tabsFor } from './nav';
import { t, translate } from '@/lib/i18n';

const PUBLIC = ['/login', '/register'];
/** Pages that fill the screen and scroll inside, so that the field for writing is always in view. */
const FULL_SCREEN = ['/chat', '/support', '/admin/support'];
const never = () => () => {};
/** False in the prerendered HTML and on the first paint, so cached data never causes a mismatch. */
const useMounted = () => useSyncExternalStore(never, () => true, () => false);

export function AppShell({ children }: { children: React.ReactNode }) {
  const { status, me, error, refresh, signOut } = useAuth();
  const mounted = useMounted();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC.includes(pathname);

  useEffect(() => {
    if (status === 'guest' && !isPublic) router.replace('/login');
    if (status === 'ready' && isPublic) router.replace('/');
  }, [status, isPublic, router]);

  if (isPublic) return <>{children}</>;
  if (mounted && status === 'error') {
    return (
      <main className="mx-auto max-w-md px-4 pt-24">
        <LoadError message={error ?? t`Could not connect.`} onRetry={() => window.location.reload()} />
        <Button variant="ghost" icon={LogOut} className="mt-3 w-full" onClick={signOut}>{t`Use another account`}</Button>
      </main>
    );
  }
  if (!mounted || !me) return <Splash />;
  if (me.role !== 'Super Admin' && (!me.mess || me.role === 'Pending')) return <MessSetup me={me} onChange={refresh} />;
  if (me.role !== 'Super Admin' && me.mess?.suspended) return <Suspended onCheck={refresh} />;
  return <Shell me={me}>{children}</Shell>;
}

const Splash = () => (
  <div className="flex min-h-dvh">
    <div className="hidden w-64 shrink-0 bg-brand-950 lg:block" />
    <div className="min-w-0 flex-1">
      <div className="flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6"><Logo className="lg:hidden" /></div>
      <div className="mx-auto max-w-[112rem] px-4 py-6 sm:px-6 xl:px-8"><PageSkeleton /></div>
    </div>
  </div>
);

function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  useAccountPreferences(me);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const { data: live } = useData('live');
  const { act, busy } = useAct();
  const prefetch = usePrefetch();
  const groups = navFor(me);
  const tabs = tabsFor(me);
  const unread = live?.notifications.filter((item) => !item.read).length ?? 0;
  const unreadChat = pathname === '/chat' ? 0 : (live?.unreadChat ?? 0);
  const isAdmin = me.role === 'Super Admin';
  const full = FULL_SCREEN.includes(pathname);

  useEffect(() => {
    if (isAdmin) return;
    const paths = new Set(navFor(me).flatMap((group) => group.items.map((item) => item.href)));
    const keys: DataKey[] = ['members', 'notices', 'bazaar', 'chat', 'subscription', 'polls'];
    if (paths.has('/insights')) keys.push('insights', 'daybook');
    if (paths.has('/ledger')) keys.push('ledger');
    if (paths.has('/expense')) keys.push('expenses');
    if (paths.has('/month/manage')) keys.push('months');
    const timer = setTimeout(() => prefetch(keys), 1200);
    return () => clearTimeout(timer);
    // Once per visit is enough. Each page refreshes its own data when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me._id]);

  const badge = (href: string) => (href === '/chat' ? unreadChat : href.endsWith('/support') ? (live?.unreadSupport ?? 0) : 0);

  return (
    <div className="group/shell flex min-h-dvh print:block">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand-950 text-white lg:flex print:hidden">
        <Brand me={me} />
        <nav className="flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:#24483d_transparent]">
          {groups.map((group, index) => (
            <div key={group.title ?? index} className="mt-4 first:mt-0">
              {group.title && <p className="px-3 pb-1 text-sm text-white/50">{group.title}</p>}
              {group.items.map((item) => (
                <SideLink key={item.href} item={item} active={pathname === item.href} badge={badge(item.href)} />
              ))}
            </div>
          ))}
        </nav>
        <Account me={me} dark />
      </aside>

      <div className={cn('flex min-w-0 flex-1 flex-col', full && 'h-dvh')}>
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 xl:px-8">
            <Link href="/" className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <Logo />
              <span className="truncate text-lg font-semibold text-ink">{me.mess?.name ?? t`Admin`}</span>
            </Link>
            <div className="ml-auto lg:mr-auto lg:ml-0"><CommandPalette me={me} /></div>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <LanguageToggle className="mr-1 max-sm:hidden" />
              <ThemeToggle />
              <IconButton
                icon={Bell}
                label={unread ? t`Notifications, ${num(unread)} new` : t`Notifications`}
                onClick={() => setBellOpen(true)}
                className={cn('relative', unread > 0 && 'after:absolute after:top-2 after:right-2 after:size-2.5 after:rounded-full after:border-2 after:border-surface after:bg-danger-500')}
              />
              <Link href="/profile" aria-label={t`My profile`} className="ml-1 hidden rounded-full transition hover:brightness-95 active:scale-95 sm:block"><Avatar name={me.name} photo={me.photoURL} /></Link>
            </div>
          </div>
          {me.announcement && (
            <p className={cn('flex items-center justify-center gap-2 bg-brand-900 px-4 py-2 text-center text-[15px] text-white', full && '[@media(max-height:560px)]:hidden')}>
              <Megaphone className="size-4 shrink-0 text-gold-400" aria-hidden /> {me.announcement}
            </p>
          )}
          <Offline />
        </header>

        <main
          key={pathname}
          className={cn(
            'mx-auto w-full max-w-[112rem] flex-1 animate-enter print:max-w-none print:p-0',
            full
              ? 'flex min-h-0 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 sm:pb-[calc(5.25rem+env(safe-area-inset-bottom))] xl:px-8 lg:pb-5 [@media(max-height:560px)]:group-has-[textarea:focus]/shell:pb-0'
              : 'px-4 pt-5 pb-28 sm:px-6 sm:pt-6 xl:px-8 lg:pb-12',
          )}
        >
          {!full && <PushPrompt />}
          {children}
        </main>
        <LiveAlerts />
        <CallPanel />
      </div>

      {tabs.length > 0 && (
        <nav aria-label={t`Main menu`} className="pb-safe [@media(max-height:560px)]:group-has-[textarea:focus]/shell:hidden fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md lg:hidden print:hidden">
          <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
            {tabs.map((item) => (
              <Tab key={item.href} item={item} active={pathname === item.href} badge={badge(item.href)} />
            ))}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[13px] text-muted transition active:scale-95"
            >
              <span className="flex h-7 items-center"><Menu className="size-[22px]" aria-hidden /></span>{' '}{t`More`}
            </button>
          </div>
        </nav>
      )}

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title={t`Menu`}>
        {groups.map((group, index) => (
          <div key={group.title ?? index} className="mt-3 first:mt-0">
            {group.title && <p className="pb-1.5 text-sm text-muted">{group.title}</p>}
            <div className="grid grid-cols-2 gap-2">
              {group.items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    'flex h-12 items-center gap-2.5 rounded-control border px-3 font-medium transition active:scale-[0.97]',
                    pathname === href ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink',
                  )}
                >
                  <Icon className="size-[18px] shrink-0 text-brand-600" aria-hidden />
                  <span className="truncate">{label}</span>
                  {badge(href) > 0 && <CountBadge value={badge(href)} className="ml-auto" />}
                </Link>
              ))}
            </div>
          </div>
        ))}
        <div className="mt-4 flex items-center justify-between sm:hidden"><span className="font-medium text-ink">{t`Language`}</span><LanguageToggle /></div>
        <Account me={me} />
      </Modal>

      <Modal open={bellOpen} onClose={() => setBellOpen(false)} title={t`Notifications`}>
        {!live?.notifications.length ? (
          <Empty icon={Bell} title={t`No notifications`} />
        ) : (
          <>
            {unread > 0 && (
              <Button variant="secondary" size="sm" icon={CheckCheck} busy={busy === 'read'} className="mb-2" onClick={() => act('read', markNotificationsRead, undefined, instant('live', (data) => ({ ...data, notifications: data.notifications.map((item) => ({ ...item, read: true })) })))}>
                {t`Mark all as read`}
              </Button>
            )}
            <ul className="divide-y divide-line">
              {live.notifications.map((item) => (
                <li key={item._id}>
                <Link href={item.url} onClick={() => setBellOpen(false)} className="-mx-2 flex gap-3 rounded-control px-2 py-3 transition-colors hover:bg-sunken">
                  <span className={cn('mt-2 size-2 shrink-0 rounded-full', item.read ? 'bg-line' : 'bg-brand-500')}>
                    {!item.read && <span className="sr-only">{t`New`}</span>}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{translate(item.title)}</p>
                    <p className="text-[15px] break-words">{translate(item.message)}</p>
                    <p className="text-sm text-muted">{formatAgo(item.createdAt)}</p>
                  </div>
                </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    </div>
  );
}

const Brand = ({ me }: { me: Me }) => (
  <div className="flex items-center gap-3 px-5 py-5">
    <Link href="/" aria-label={t`Home`}><Logo /></Link>
    <div className="min-w-0">
      <Link href="/" className="block truncate text-lg leading-tight font-semibold">{me.mess?.name ?? t`Mess Manager`}</Link>
      {me.mess?.code && <CopyCode code={me.mess.code} label={t`Code`} className="-mb-1.5 -ml-1.5 text-white/60 hover:bg-white/10 hover:text-white" />}
    </div>
  </div>
);

function SideLink({ item: { href, label, icon: Icon }, active, badge }: { item: NavItem; active: boolean; badge: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-10 items-center gap-3 rounded-control px-3 text-[15px] transition-colors duration-150',
        active ? 'bg-white/12 font-medium text-white' : 'text-white/70 hover:bg-white/6 hover:text-white',
      )}
    >
      <Icon className={cn('size-[18px] transition-colors', active && 'text-gold-400')} aria-hidden />
      {label}
      {badge > 0 && <CountBadge value={badge} className="ml-auto" />}
    </Link>
  );
}

function Tab({ item: { href, label, icon: Icon }, active, badge }: { item: NavItem; active: boolean; badge: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn('flex flex-col items-center justify-center gap-0.5 text-[13px] transition active:scale-95', active ? 'font-medium text-brand-700' : 'text-muted')}
    >
      <span className={cn('relative flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-200', active && 'bg-brand-100')}>
        <Icon className="size-[22px]" aria-hidden />
        {badge > 0 && <CountBadge value={badge} className="absolute -top-1 right-1" />}
      </span>
      {label}
    </Link>
  );
}

const CountBadge = ({ value, className }: { value: number; className?: string }) => (
  <span className={cn('min-w-5 rounded-full bg-danger-500 px-1.5 text-center text-xs leading-5 font-semibold text-white', className)}>
    {value > 99 ? t`99+` : num(value)}
  </span>
);

function Account({ me, dark }: { me: Me; dark?: boolean }) {
  const { signOut } = useAuth();
  const { available, install } = useInstall();
  const quiet = dark && 'text-white/70 hover:bg-white/10 hover:text-white';
  return (
    <div className={cn(dark ? 'border-t border-white/10 p-3' : 'mt-5 border-t border-line pt-3')}>
      {available && (
        <Button variant={dark ? 'ghost' : 'secondary'} icon={Download} onClick={install} className={cn('mb-2 w-full', dark && 'justify-start', quiet)}>
          {t`Install app`}
        </Button>
      )}
      <div className="flex items-center gap-3 px-1">
        <Avatar name={me.name} photo={me.photoURL} className="size-9" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className={cn('truncate font-medium', dark ? 'text-white' : 'text-ink')}>{me.name}</p>
          <p className={cn('text-sm', dark ? 'text-white/55' : 'text-muted')}>{ROLE_LABEL[me.role]}</p>
        </div>
        <IconButton icon={LogOut} label={t`Log out`} onClick={signOut} className={cn(quiet)} />
      </div>
    </div>
  );
}

const subscribeOnline = (notify: () => void) => {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
};

function Offline() {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="status" className="flex items-center justify-center gap-2 bg-gold-50 px-4 py-1.5 text-sm text-gold-700">
      <WifiOff className="size-4" aria-hidden />{' '}{t`You are offline. Showing saved data.`}
    </p>
  );
}
