'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { Check, ListChecks, Plus, Trash2 } from 'lucide-react';
import { addChecklistItem, deleteChecklistItem, toggleChecklistItem } from '@/app/actions/bazaarActions';
import { Avatar, Badge, Card, CardHeader, IconButton, Input } from '@/components/ui';
import { useAct } from '@/lib/data';
import { dayKey, formatDay } from '@/lib/dates';
import { bn } from '@/lib/format';
import type { ChecklistItem, Schedule } from '@/lib/types';
import { cn } from '@/lib/utils';

export function BazaarCard({ schedules, checklist, meId, canManage }: { schedules: Schedule[]; checklist: ChecklistItem[]; meId: string; canManage: boolean }) {
  const [item, setItem] = useState('');
  // Ticks show at once. The server's answer replaces them when it arrives.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const { act, busy } = useAct();

  const today = dayKey();
  const settled = schedules.filter((row) => row.status !== 'Pending');
  const now = settled.filter((row) => dayKey(row.fromDate) <= today && today <= dayKey(row.toDate));
  const mine = settled.find((row) => row.userId?._id === meId && row.status === 'Approved' && dayKey(row.fromDate) > today);
  const isDone = (row: ChecklistItem) => ticks[row._id] ?? row.isCompleted;

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('add', () => addChecklistItem(item))) setItem('');
  };
  const toggle = async (row: ChecklistItem) => {
    const next = !isDone(row);
    setTicks((current) => ({ ...current, [row._id]: next }));
    if (!(await act(`tick${row._id}`, () => toggleChecklistItem(row._id, next)))) {
      setTicks((current) => ({ ...current, [row._id]: !next }));
    }
  };

  return (
    <Card order={4}>
      <CardHeader title="আজকের বাজার">
        <Link href="/bazaar" className="rounded-control py-2 text-[15px] font-medium text-brand-700 hover:underline">সব তারিখ</Link>
      </CardHeader>
      <div className="space-y-2 px-4 pb-3 sm:px-5">
        {now.length === 0 && <p className="text-muted">আজ কারও দায়িত্ব নেই।</p>}
        {now.map((row) => (
          <div key={row._id} className="flex items-center gap-3">
            <Avatar name={row.userId?.name} photo={row.userId?.photoURL} />
            <p className="min-w-0 flex-1 truncate font-medium text-ink">{row.userId?._id === meId ? 'আজ আপনার বাজার' : (row.userId?.name ?? 'সাবেক সদস্য')}</p>
            <Badge tone={row.status === 'Completed' ? 'brand' : 'gold'}>{row.status === 'Completed' ? 'সম্পন্ন' : 'চলছে'}</Badge>
          </div>
        ))}
        {mine && <p className="text-[15px]">আপনার পরের বাজার <b className="font-semibold text-ink">{formatDay(mine.fromDate)}</b></p>}
      </div>

      <div className="border-t border-line px-4 py-3 sm:px-5">
        <h3 className="flex items-center gap-2 text-[15px]">
          <ListChecks className="size-4 text-brand-600" aria-hidden /> বাজারের ফর্দ
          {checklist.length > 0 && <span className="ml-auto text-sm font-normal text-muted">{bn(checklist.filter(isDone).length)}/{bn(checklist.length)}</span>}
        </h3>
        {checklist.length === 0 && !canManage && <p className="mt-1 text-[15px] text-muted">ফর্দ খালি।</p>}
        <ul className="mt-1">
          {checklist.map((row) => (
            <li key={row._id} className="flex items-center">
              <button type="button" role="checkbox" aria-checked={isDone(row)} onClick={() => toggle(row)} className="flex min-h-10 min-w-0 flex-1 items-center gap-3 text-left">
                <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-md border transition duration-200', isDone(row) ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#b9c5c0]')}>
                  {isDone(row) && <Check className="size-3.5 animate-pop" strokeWidth={3} aria-hidden />}
                </span>
                <span className={cn('break-words transition-colors', isDone(row) ? 'text-muted line-through' : 'text-ink')}>{row.item}</span>
              </button>
              {canManage && <IconButton icon={Trash2} label={`${row.item} মুছুন`} danger busy={busy === row._id} onClick={() => act(row._id, () => deleteChecklistItem(row._id))} />}
            </li>
          ))}
        </ul>
        {canManage && (
          <form onSubmit={add} className="mt-2 flex gap-2">
            <Input required maxLength={80} value={item} onChange={(event) => setItem(event.target.value)} placeholder="ফর্দে যোগ করুন" aria-label="ফর্দে যোগ করুন" />
            <IconButton type="submit" icon={Plus} label="যোগ করুন" busy={busy === 'add'} className="size-11 bg-brand-50 text-brand-700 hover:bg-brand-100" />
          </form>
        )}
      </div>
    </Card>
  );
}
