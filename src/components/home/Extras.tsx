'use client';

import { type FormEvent, useState } from 'react';
import { PencilLine, Phone, Plus, Trash2 } from 'lucide-react';
import { deleteContact, saveContact } from '@/app/actions/boardActions';
import { Balance } from '@/components/AccountsTable';
import { Button, Card, CardHeader, Confirm, type Confirmation, Empty, Field, IconButton, Input, Modal } from '@/components/ui';
import { useAct } from '@/lib/data';
import { num, money, parseNumber } from '@/lib/format';
import type { Contact, MemberStat, MonthStats } from '@/lib/types';
import { t } from '@/lib/i18n';

/** Works out the balance at the end of the month from meals still to come. */
export function Calculator({ mine, stats, daysLeft }: { mine: MemberStat; stats: MonthStats; daysLeft: number }) {
  const [perDay, setPerDay] = useState('2');
  const [rate, setRate] = useState('');
  const [extra, setExtra] = useState('');
  const value = (text: string, fallback: number) => {
    const parsed = parseNumber(text);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  const mealRate = value(rate, stats.mealRate);
  const meals = mine.totalMeal + value(perDay, 0) * daysLeft;
  const cost = meals * mealRate + mine.jointCost + mine.singleCost + value(extra, 0);
  const balance = mine.deposit - cost;

  return (
    <Card order={6}>
      <CardHeader title={t`Balance at month end`} hint={t`Assuming ${num(daysLeft)} days left in the month`} />
      <div className="grid grid-cols-3 gap-3 px-4 sm:px-5">
        <Field label={t`Meals per day`}><Input inputMode="decimal" value={perDay} onChange={(event) => setPerDay(event.target.value)} /></Field>
        <Field label={t`Meal rate`}><Input inputMode="decimal" value={rate} placeholder={stats.mealRate.toFixed(1)} onChange={(event) => setRate(event.target.value)} /></Field>
        <Field label={t`Extra cost`}><Input inputMode="decimal" value={extra} placeholder="0" onChange={(event) => setExtra(event.target.value)} /></Field>
      </div>
      <dl className="mt-4 grid grid-cols-2 border-t border-line">
        <div className="px-4 py-3 sm:px-5"><dt className="text-sm text-muted">{t`Expected cost`}</dt><dd className="text-lg font-semibold text-ink">{money(cost)}</dd></div>
        <div className="border-l border-line px-4 py-3 sm:px-5">
          <dt className="text-sm text-muted">{balance < 0 ? t`Deposit needed` : t`Left over`}</dt>
          <dd><Balance value={balance} className="text-lg" /></dd>
        </div>
      </dl>
    </Card>
  );
}

const BLANK = { designation: '', name: '', phone: '' };

export function Contacts({ contacts, canEdit }: { contacts: Contact[]; canEdit: boolean }) {
  const [draft, setDraft] = useState<(typeof BLANK & { _id?: string }) | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const { act, busy } = useAct();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft && (await act('contact', () => saveContact(draft), t`Number saved`))) setDraft(null);
  };

  return (
    <Card order={8}>
      <CardHeader title={t`Important numbers`}>
        {canEdit && <IconButton icon={Plus} label={t`Add a number`} onClick={() => setDraft(BLANK)} />}
      </CardHeader>
      {contacts.length === 0 && <Empty icon={Phone} title={t`No numbers yet`}>{canEdit && t`Keep the numbers of the cook, landlord or gas supplier here.`}</Empty>}
      <ul className="divide-y divide-line">
        {contacts.map((contact) => (
          <li key={contact._id} className="flex items-center gap-1 px-4 py-2 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{contact.name}</p>
              <p className="truncate text-sm text-muted">{contact.designation}, {contact.phone}</p>
            </div>
            {canEdit && (
              <>
                <IconButton icon={PencilLine} label={t`Edit ${contact.name}`} onClick={() => setDraft(contact)} />
                <IconButton
                  icon={Trash2} label={t`Delete ${contact.name}`} danger
                  onClick={() => setConfirm({
                    title: t`Delete this number?`, message: t`${contact.name} (${contact.phone}) will be removed from the list.`, action: t`Delete it`,
                    run: () => act('delete', () => deleteContact(contact._id), t`Number deleted`),
                  })}
                />
              </>
            )}
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} aria-label={t`Call ${contact.name}`} className="flex size-10 items-center justify-center rounded-control bg-brand-50 text-brand-700 transition hover:bg-brand-100 active:scale-95">
              <Phone className="size-[18px]" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?._id ? t`Edit number` : t`New number`}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label={t`Role or title`}><Input required maxLength={60} value={draft.designation} placeholder={t`For example: Cook`} onChange={(event) => setDraft({ ...draft, designation: event.target.value })} /></Field>
            <Field label={t`Name`}><Input required maxLength={60} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
            <Field label={t`Phone number`}><Input required type="tel" maxLength={20} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'contact'}>{t`Save number`}</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </Card>
  );
}
