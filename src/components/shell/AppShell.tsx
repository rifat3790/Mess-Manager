'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, CheckCheck, Download, LogOut, Menu, WifiOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { markNotificationsRead } from '@/app/actions/boardActions';
import { Avatar, Button, Empty, IconButton, LoadError, Modal, PageSkeleton } from '@/components/ui';
import { type DataKey, useAct, useData, usePrefetch } from '@/lib/data';
import { formatAgo } from '@/lib/dates';
import { bn, ROLE_LABEL } from '@/lib/format';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useInstall } from './InstallPrompt';
import { Logo } from './Logo';
import { MessSetup, Suspended } from './MessSetup';
import { navFor, type NavItem, tabsFor } from './nav';

const PUBLIC = ['/login', '/register'];
const never = () => () => {};
/** False in the prerendered HTML and on the first paint, so cached data never causes a mismatch. */
const useMounted = () => useSyncExternalStore(never, () => true, () => false);

export function AppShell({ children }: { children: React.ReactNode }) {
  const { status, me, error, refresh } = useAuth();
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
        <LoadError message={error ?? 'সংযোগ করা যায়নি।'} onRetry={() => window.location.reload()} />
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
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6"><PageSkeleton /></div>
    </div>
  </div>
);

function Shell({ me, children }: { me: Me; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const { data: live } = useData('live', 15_000);
  const { act, busy } = useAct();
  const prefetch = usePrefetch();
  const groups = navFor(me);
  const tabs = tabsFor(me);
  const unread = live?.notifications.filter((item) => !item.read).length ?? 0;
  const unreadChat = pathname === '/chat' ? 0 : (live?.unreadChat ?? 0);
  const isAdmin = me.role === 'Super Admin';

  useEffect(() => {
    if (isAdmin) return;
    const paths = new Set(navFor(me).flatMap((group) => group.items.map((item) => item.href)));
    const keys: DataKey[] = ['members', 'notices', 'bazaar', 'chat', 'subscription'];
    if (paths.has('/ledger')) keys.push('ledger');
    if (paths.has('/expense')) keys.push('expenses');
    if (paths.has('/month/manage')) keys.push('months');
    const timer = setTimeout(() => prefetch(keys), 1200);
    return () => clearTimeout(timer);
    // Once per visit is enough. Each page refreshes its own data when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me._id]);

  const badge = (href: string) => (href === '/chat' && unreadChat > 0 ? unreadChat : 0);

  return (
    <div className="flex min-h-dvh print:block">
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <Link href="/" className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <Logo />
              <span className="truncate text-lg font-semibold text-ink">{me.mess?.name ?? 'অ্যাডমিন'}</span>
            </Link>
            <div className="ml-auto flex items-center gap-1">
              <IconButton
                icon={Bell}
                label={unread ? `নোটিফিকেশন, ${bn(unread)}টি নতুন` : 'নোটিফিকেশন'}
                onClick={() => setBellOpen(true)}
                className={cn('relative', unread > 0 && 'after:absolute after:top-2 after:right-2 after:size-2.5 after:rounded-full after:border-2 after:border-surface after:bg-danger-500')}
              />
              {tabs.length === 0 && <IconButton icon={Menu} label="মেনু" onClick={() => setMenuOpen(true)} className="lg:hidden" />}
              <span className="ml-1 hidden sm:block"><Avatar name={me.name} photo={me.photoURL} /></span>
            </div>
          </div>
          <Offline />
        </header>

        <main key={pathname} className="mx-auto w-full max-w-6xl flex-1 animate-enter px-4 pt-5 pb-28 sm:px-6 sm:pt-7 lg:pb-12 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {tabs.length > 0 && (
        <nav aria-label="প্রধান মেনু" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-md lg:hidden print:hidden">
          <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
            {tabs.map((item) => (
              <Tab key={item.href} item={item} active={pathname === item.href} badge={badge(item.href)} />
            ))}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[13px] text-muted transition active:scale-95"
            >
              <span className="flex h-7 items-center"><Menu className="size-[22px]" aria-hidden /></span> আরও
            </button>
          </div>
        </nav>
      )}

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title="মেনু">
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
                </Link>
              ))}
            </div>
          </div>
        ))}
        <Account me={me} />
      </Modal>

      <Modal open={bellOpen} onClose={() => setBellOpen(false)} title="নোটিফিকেশন">
        {!live?.notifications.length ? (
          <Empty icon={Bell} title="কোনো নোটিফিকেশন নেই" />
        ) : (
          <>
            {unread > 0 && (
              <Button variant="secondary" size="sm" icon={CheckCheck} busy={busy === 'read'} className="mb-2" onClick={() => act('read', markNotificationsRead)}>
                সব পড়া হয়েছে
              </Button>
            )}
            <ul className="divide-y divide-line">
              {live.notifications.map((item) => (
                <li key={item._id} className="flex gap-3 py-3">
                  <span className={cn('mt-2 size-2 shrink-0 rounded-full', item.read ? 'bg-line' : 'bg-brand-500')}>
                    {!item.read && <span className="sr-only">নতুন</span>}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{item.title}</p>
                    <p className="text-[15px] break-words">{item.message}</p>
                    <p className="text-sm text-muted">{formatAgo(item.createdAt)}</p>
                  </div>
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
  <Link href="/" className="flex items-center gap-3 px-5 py-5">
    <Logo />
    <span className="min-w-0">
      <span className="block truncate text-lg leading-tight font-semibold">{me.mess?.name ?? 'মেস ম্যানেজার'}</span>
      {me.mess && <span className="block text-sm text-white/55">কোড {me.mess.code}</span>}
    </span>
  </Link>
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
    {value > 99 ? '৯৯+' : bn(value)}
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
          অ্যাপ ইনস্টল করুন
        </Button>
      )}
      <div className="flex items-center gap-3 px-1">
        <Avatar name={me.name} photo={me.photoURL} className="size-9" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className={cn('truncate font-medium', dark ? 'text-white' : 'text-ink')}>{me.name}</p>
          <p className={cn('text-sm', dark ? 'text-white/55' : 'text-muted')}>{ROLE_LABEL[me.role]}</p>
        </div>
        <IconButton icon={LogOut} label="লগআউট" onClick={signOut} className={cn(quiet)} />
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
      <WifiOff className="size-4" aria-hidden /> ইন্টারনেট নেই। আগের তথ্য দেখানো হচ্ছে।
    </p>
  );
}
