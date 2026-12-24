'use client';

import { Moon, Sun } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { LANGUAGES, t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function LanguageToggle({ className }: { className?: string }) {
  const { language, set } = usePreferences();
  return (
    <div role="group" aria-label={t`Language`} className={cn('flex h-10 items-center rounded-control bg-track p-1 text-sm font-medium', className)}>
      {LANGUAGES.map((item) => (
        <button
          key={item.value} type="button" lang={item.value} aria-pressed={language === item.value} aria-label={item.label} onClick={() => set('language', item.value)}
          className={cn('h-8 rounded-[7px] px-2.5 transition duration-200', language === item.value ? 'bg-surface text-brand-700 shadow-sm' : 'text-muted hover:text-ink')}
        >
          {item.value === 'en' ? 'EN' : 'বাং'}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { set } = usePreferences();
  // Both icons are drawn and CSS picks one, because the server does not know the theme.
  return (
    <span className={cn('contents', className)}>
      <IconButton icon={Moon} label={t`Use the dark theme`} onClick={(event) => set('theme', 'dark', event)} className="dark:hidden" />
      <IconButton icon={Sun} label={t`Use the light theme`} onClick={(event) => set('theme', 'light', event)} className="hidden dark:inline-flex" />
    </span>
  );
}
