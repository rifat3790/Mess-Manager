'use client';

import { type FormEvent, useState } from 'react';
import { MoonStar, PencilLine, Star, Sun, Sunrise } from 'lucide-react';
import { rateMenu, saveMenu } from '@/app/actions/boardActions';
import { Button, Card, CardHeader, Field, IconButton, Input, Modal } from '@/components/ui';
import { instant, useAct } from '@/lib/data';
import { num, SLOTS } from '@/lib/format';
import type { MenuInfo, Slot } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

const ICONS = { breakfast: Sunrise, lunch: Sun, dinner: MoonStar };

export function MenuCard({ info, canEdit }: { info: MenuInfo; canEdit: boolean }) {
  const [draft, setDraft] = useState<Record<Slot, string> | null>(null);
  const [showRatings, setShowRatings] = useState(false);
  const { act, busy } = useAct();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft && (await act('menu', () => saveMenu(draft), t`Menu saved`))) setDraft(null);
  };

  return (
    <Card order={3} className="flex flex-col">
      <CardHeader title={t`Today's menu`}>
        <div className="flex">
          {canEdit && info.raters.length > 0 && <IconButton icon={Star} label={t`Everyone's ratings`} onClick={() => setShowRatings(true)} />}
          {canEdit && <IconButton icon={PencilLine} label={t`Edit menu`} onClick={() => setDraft(info.menu)} />}
        </div>
      </CardHeader>
      <ul className="flex flex-1 flex-col divide-y divide-line">
        {SLOTS.map((slot) => {
          const Icon = ICONS[slot.key];
          const dish = info.menu[slot.key];
          return (
            <li key={slot.key} className="flex flex-1 items-center gap-3.5 px-4 py-3 sm:px-5">
              <Icon className="size-5 shrink-0 text-gold-700" strokeWidth={1.75} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{slot.label}{info.averages[slot.key] > 0 && `, ${t`average rating ${num(info.averages[slot.key], 1)}`}`}</p>
                <p className={cn('break-words', dish ? 'font-medium text-ink' : 'text-muted')}>{dish || t`Not set yet`}</p>
              </div>
              {dish && (
                <Rating label={slot.label} value={info.mine[slot.key]} disabled={busy === slot.key} onRate={(value) => act(slot.key, () => rateMenu(slot.key, value), undefined, instant('home', (home) => ({ ...home, menu: { ...home.menu, mine: { ...home.menu.mine, [slot.key]: value } } })))} />
              )}
            </li>
          );
        })}
      </ul>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={t`Today's menu`}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            {SLOTS.map((slot) => (
              <Field key={slot.key} label={slot.label}>
                <Input value={draft[slot.key]} maxLength={120} onChange={(event) => setDraft({ ...draft, [slot.key]: event.target.value })} placeholder={t`For example: Rice, lentils, chicken`} />
              </Field>
            ))}
            <Button type="submit" busy={busy === 'menu'}>{t`Save menu`}</Button>
          </form>
        )}
      </Modal>

      <Modal open={showRatings} onClose={() => setShowRatings(false)} title={t`Today's ratings`}>
        <table className="w-full text-center">
          <thead className="text-sm text-muted">
            <tr><th className="py-2 text-left font-medium">{t`Member`}</th>{SLOTS.map((slot) => <th key={slot.key} className="font-medium">{slot.label}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {info.raters.map((rater, index) => (
              <tr key={index}>
                <td className="py-2.5 text-left font-medium text-ink">{rater.name}</td>
                {SLOTS.map((slot) => <td key={slot.key}>{rater[slot.key] ? num(rater[slot.key]) : '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Modal>
    </Card>
  );
}

function Rating({ value, onRate, label, disabled }: { value: number; onRate: (value: number) => void; label: string; disabled: boolean }) {
  return (
    <div role="group" aria-label={t`Rate the food: ${label}`} className="flex shrink-0">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star} type="button" disabled={disabled} aria-label={t`${num(star)} stars`} aria-pressed={value === star} onClick={() => onRate(star)}
          className="flex h-9 w-6 items-center justify-center transition active:scale-125"
        >
          <Star className={cn('size-[18px] transition-colors', star <= value ? 'fill-gold-400 text-gold-400' : 'text-edge')} />
        </button>
      ))}
    </div>
  );
}
