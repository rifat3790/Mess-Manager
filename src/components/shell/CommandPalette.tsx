'use client';

import { type KeyboardEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Languages, type LucideIcon, Moon, Search, Sun } from 'lucide-react';
import { Avatar, Modal, SearchInput } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useData } from '@/lib/data';
import { money, ROLE_LABEL } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Me } from '@/lib/types';
import { cn } from '@/lib/utils';
import { navFor } from './nav';

interface Entry { key: string; label: string; hint?: string; icon?: LucideIcon; person?: string; run: () => void }

/** Search for pages, people and settings. Opens with Ctrl+K. */
export function CommandPalette({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)} aria-label={t`Search`}
        className="flex h-10 items-center gap-2.5 rounded-control text-muted transition hover:bg-sunken max-sm:w-10 max-sm:justify-center sm:w-56 sm:border sm:border-line sm:px-3 xl:w-72"
      >
        <Search className="size-[18px] sm:size-4" aria-hidden />
        <span className="hidden flex-1 text-left text-[15px] sm:block">{t`Search`}</span>
        <kbd className="hidden rounded border border-line px-1.5 text-xs xl:block">Ctrl K</kbd>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t`Search`}>{open && <Results me={me} onClose={() => setOpen(false)} />}</Modal>
    </>
  );
}

function Results({ me, onClose }: { me: Me; onClose: () => void }) {
  const router = useRouter();
  const { theme, language, set } = usePreferences();
  const { data: home } = useData(me.role === 'Super Admin' ? null : 'home');
  const [search, setSearch] = useState('');
  const [index, setIndex] = useState(0);

  const entries = useMemo<Entry[]>(() => {
    const dark = theme === 'dark';
    return [
      ...navFor(me).flatMap((group) => group.items.map((item) => ({ key: item.href, label: item.label, hint: group.title, icon: item.icon, run: () => router.push(item.href) }))),
      ...(home?.report?.members ?? []).map((member) => ({ key: member._id, label: member.name, hint: `${ROLE_LABEL[member.role]}, ${money(member.balance)}`, person: member.name, run: () => router.push('/members') })),
      { key: 'theme', label: dark ? t`Use the light theme` : t`Use the dark theme`, icon: dark ? Sun : Moon, run: () => set('theme', dark ? 'light' : 'dark') },
      { key: 'language', label: language === 'en' ? 'বাংলা' : 'English', hint: t`Language`, icon: Languages, run: () => set('language', language === 'en' ? 'bn' : 'en') },
    ];
  }, [me, home, theme, language, router, set]);

  const term = search.trim().toLowerCase();
  const found = entries.filter((entry) => `${entry.label} ${entry.hint ?? ''}`.toLowerCase().includes(term)).slice(0, 9);
  const choose = (entry?: Entry) => {
    if (!entry) return;
    onClose();
    entry.run();
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length));
    }
    if (event.key === 'Enter') choose(found[index]);
  };

  return (
    <div onKeyDown={press}>
      <SearchInput autoFocus placeholder={t`Find a page or a person`} value={search} onChange={(event) => { setSearch(event.target.value); setIndex(0); }} />
      <ul className="mt-3 min-h-72">
        {found.map((entry, position) => (
          <li key={entry.key}>
            <button
              type="button" onClick={() => choose(entry)} onPointerMove={() => setIndex(position)}
              className={cn('flex h-12 w-full items-center gap-3 rounded-control px-3 text-left', position === index && 'bg-brand-50')}
            >
              {entry.icon ? <entry.icon className="size-[18px] shrink-0 text-brand-700" aria-hidden /> : <Avatar name={entry.person} className="size-7 text-sm" />}
              <span className="truncate font-medium text-ink">{entry.label}</span>
              <span className="truncate text-sm text-muted">{entry.hint}</span>
              {position === index && <CornerDownLeft className="ml-auto size-4 shrink-0 text-muted" aria-hidden />}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="py-10 text-center text-muted">{t`Nothing matches`}</li>}
      </ul>
    </div>
  );
}
