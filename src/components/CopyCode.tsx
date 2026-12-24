'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** The join code of a mess. A click copies it. */
export function CopyCode({ code, label, className }: { code: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      title={t`Copy mess code`}
      aria-label={t`Copy mess code ${code}`}
      onClick={async () => setCopied(await copyText(code, t`Mess code copied`))}
      className={cn('group inline-flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-sm transition active:scale-95', className)}
    >
      {label && <span>{label}</span>}
      <span className="font-medium tracking-wider">{code}</span>
      <Icon key={String(copied)} className={cn('size-3.5 shrink-0', copied ? 'animate-pop' : 'opacity-60 transition-opacity group-hover:opacity-100')} aria-hidden />
    </button>
  );
}
