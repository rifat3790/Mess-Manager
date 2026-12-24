'use client';

import { Headset, LockKeyhole } from 'lucide-react';
import { SupportChat } from '@/components/SupportChat';
import { Card } from '@/components/ui';
import { t } from '@/lib/i18n';

export default function SupportPage() {
  return (
    <Card className="mx-auto flex w-full min-h-0 flex-1 max-w-4xl flex-col overflow-hidden max-sm:rounded-none max-sm:border-x-0 max-sm:border-t-0">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white"><Headset className="size-5" aria-hidden /></span>
        <div className="min-w-0 leading-tight">
          <h1 className="text-base">{t`Support`}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted"><LockKeyhole className="size-3.5 shrink-0" aria-hidden />{t`Only you and support can read this`}</p>
        </div>
      </header>
      <SupportChat />
    </Card>
  );
}
