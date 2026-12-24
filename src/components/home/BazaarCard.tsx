'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react';
import { addChecklistItem, deleteChecklistItem, toggleChecklistItem } from '@/app/actions/bazaarActions';
import { Avatar, Badge, Card, CardHeader, IconButton, Input } from '@/components/ui';
import { instant, useAct } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { num } from '@/lib/format';
import type { ChecklistItem, Schedule } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

export function BazaarCard({ schedules, checklist, meId, canManage }: { schedules: Schedule[]; checklist: ChecklistItem[]; meId: string; canManage: boolean }) {
  const [item, setItem] = useState('');
  // Ticks show at once. The server's answer replaces them when it arrives.
  const { act, busy } = useAct();

  const today = dayKey();
  const settled = schedules.filter((row) => row.status !== 'Pending');
  const now = settled.filter((row) => dayKey(row.fromDate) <= today && today <= dayKey(row.toDate));
  const mine = settled.find((row) => row.userId?._id === meId && row.status === 'Approved' && dayKey(row.fromDate) > today);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('add', () => addChecklistItem(item))) setItem('');
  };
  const change = (update: (list: ChecklistItem[]) => ChecklistItem[]) => instant('home', (home) => ({ ...home, checklist: update(home.checklist) }));
  const toggle = (row: ChecklistItem) => {
    const next = !row.isCompleted;
    void act(`tick${row._id}`, () => toggleChecklistItem(row._id, next), undefined, change((list) => list.map((item) => (item._id === row._id ? { ...item, isCompleted: next } : item))));
  };

  return (
    <Card order={4}>
      <CardHeader title={t`Today's bazaar`}>
        <Link href="/bazaar" className="rounded-control py-2 text-[15px] font-medium text-brand-700 hover:underline">{t`All dates`}</Link>
      </CardHeader>
      <div className="space-y-2 px-4 pb-3 sm:px-5">
        {now.length === 0 && <p className="text-muted">{t`Nobody is on duty today.`}</p>}
        {now.map((row) => (
          <div key={row._id} className="flex items-center gap-3">
            <Avatar name={row.userId?.name} photo={row.userId?.photoURL} />
            <p className="min-w-0 flex-1 truncate font-medium text-ink">{row.userId?._id === meId ? t`It is your turn today` : (row.userId?.name ?? t`Former member`)}</p>
            <Badge tone={row.status === 'Completed' ? 'brand' : 'gold'}>{row.status === 'Completed' ? t`Completed` : t`In progress`}</Badge>
          </div>
        ))}
        {mine && <p className="text-[15px]">{t`Your next turn is`}{' '}<b className="font-semibold text-ink">{formatDay(mine.fromDate)}</b></p>}
      </div>

      <div className="border-t border-line px-4 py-3 sm:px-5">
        <h3 className="flex items-center gap-2 text-[15px]">
          <ListChecks className="size-4 text-brand-600" aria-hidden />{' '}{t`Shopping list`}
          {checklist.length > 0 && <span className="ml-auto text-sm font-normal text-muted">{num(checklist.filter((row) => row.isCompleted).length)}/{num(checklist.length)}</span>}
        </h3>
        {checklist.length === 0 && !canManage && <p className="mt-1 text-[15px] text-muted">{t`The list is empty.`}</p>}
        <ul className="mt-1">
          {checklist.map((row) => (
            <li key={row._id} className="flex items-center">
              <button type="button" role="checkbox" aria-checked={row.isCompleted} onClick={() => toggle(row)} className="flex min-h-10 min-w-0 flex-1 items-center gap-3 text-left">
                <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border transition duration-200', row.isCompleted ? 'border-brand-600 bg-brand-600 text-white' : 'border-edge')}>
                  {row.isCompleted && <Check className="size-3.5 animate-pop" strokeWidth={3} aria-hidden />}
                </span>
                <span className={cn('break-words transition-colors', row.isCompleted ? 'text-muted line-through' : 'text-ink')}>{row.item}</span>
              </button>
              {canManage && <IconButton icon={Trash2} label={t`Delete ${row.item}`} danger busy={busy === row._id} onClick={() => act(row._id, () => deleteChecklistItem(row._id), undefined, change((list) => list.filter((item) => item._id !== row._id)))} />}
            </li>
          ))}
        </ul>
        {canManage && (
          <form onSubmit={add} className="mt-2 flex gap-2">
            <Input required maxLength={80} value={item} onChange={(event) => setItem(event.target.value)} placeholder={t`Add to the list`} aria-label={t`Add to the list`} />
            <IconButton type="submit" icon={Plus} label={t`Add`} busy={busy === 'add'} className="size-11 bg-brand-50 text-brand-700 hover:bg-brand-100" />
          </form>
        )}
      </div>
    </Card>
  );
}
