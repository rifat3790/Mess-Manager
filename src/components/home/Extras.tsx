'use client';

import { type FormEvent, useState } from 'react';
import { Coins, type LucideIcon, PencilLine, Phone, PiggyBank, Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import { deleteContact, saveContact } from '@/app/actions/boardActions';
import { Balance } from '@/components/AccountsTable';
import { Button, Card, CardHeader, Confirm, type Confirmation, Empty, Field, IconButton, Input, Modal } from '@/components/ui';
import { useAct } from '@/lib/data';
import { bn, money, parseNumber } from '@/lib/format';
import type { Contact, MemberStat, MonthStats } from '@/lib/types';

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
      <CardHeader title="মাস শেষে কত থাকবে" hint={`মাসের ${bn(daysLeft)} দিন বাকি ধরে`} />
      <div className="grid grid-cols-3 gap-3 px-4 sm:px-5">
        <Field label="দিনে মিল"><Input inputMode="decimal" value={perDay} onChange={(event) => setPerDay(event.target.value)} /></Field>
        <Field label="মিল রেট"><Input inputMode="decimal" value={rate} placeholder={stats.mealRate.toFixed(1)} onChange={(event) => setRate(event.target.value)} /></Field>
        <Field label="বাড়তি খরচ"><Input inputMode="decimal" value={extra} placeholder="0" onChange={(event) => setExtra(event.target.value)} /></Field>
      </div>
      <dl className="mt-4 grid grid-cols-2 border-t border-line">
        <div className="px-4 py-3 sm:px-5"><dt className="text-sm text-muted">সম্ভাব্য খরচ</dt><dd className="text-lg font-semibold text-ink">{money(cost)}</dd></div>
        <div className="border-l border-line px-4 py-3 sm:px-5">
          <dt className="text-sm text-muted">{balance < 0 ? 'আরও জমা লাগবে' : 'হাতে থাকবে'}</dt>
          <dd><Balance value={balance} className="text-lg" /></dd>
        </div>
      </dl>
    </Card>
  );
}

export function Standings({ members }: { members: MemberStat[] }) {
  const top = (key: 'totalMeal' | 'deposit' | 'balance') => {
    const best = members.reduce<MemberStat | null>((winner, member) => (member[key] > (winner?.[key] ?? 0) ? member : winner), null);
    return best && { name: best.name, value: best[key] };
  };
  const rows: { icon: LucideIcon; label: string; best: { name: string; value: number } | null; format: (value: number) => string }[] = [
    { icon: UtensilsCrossed, label: 'সবচেয়ে বেশি মিল', best: top('totalMeal'), format: (value) => bn(value, 1) },
    { icon: PiggyBank, label: 'সবচেয়ে বেশি জমা', best: top('deposit'), format: (value) => money(value) },
    { icon: Coins, label: 'সবচেয়ে বেশি ব্যালেন্স', best: top('balance'), format: (value) => money(value) },
  ];
  const owing = members.filter((member) => Math.round(member.balance) < 0);
  return (
    <Card order={7}>
      <CardHeader title="এই মাসে এগিয়ে" />
      <ul className="divide-y divide-line">
        {rows.map(({ icon: Icon, label, best, format }) => (
          <li key={label} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
            <Icon className="size-[18px] shrink-0 text-gold-700" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">{label}</p>
              <p className="truncate font-medium text-ink">{best?.name ?? 'এখনো কেউ না'}</p>
            </div>
            {best && <span className="font-semibold text-ink tabular-nums">{format(best.value)}</span>}
          </li>
        ))}
      </ul>
      {owing.length > 0 && (
        <p className="border-t border-line px-4 py-3 text-[15px] sm:px-5">
          <span className="text-danger-700">বাকি আছে:</span> {owing.map((member) => member.name).join(', ')}
        </p>
      )}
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
    if (draft && (await act('contact', () => saveContact(draft), 'নম্বর সেভ হয়েছে'))) setDraft(null);
  };

  return (
    <Card order={8}>
      <CardHeader title="জরুরি নম্বর">
        {canEdit && <IconButton icon={Plus} label="নম্বর যোগ করুন" onClick={() => setDraft(BLANK)} />}
      </CardHeader>
      {contacts.length === 0 && <Empty icon={Phone} title="কোনো নম্বর নেই">{canEdit && 'বাবুর্চি, বাড়িওয়ালা বা গ্যাসের নম্বর এখানে রাখুন।'}</Empty>}
      <ul className="divide-y divide-line">
        {contacts.map((contact) => (
          <li key={contact._id} className="flex items-center gap-1 px-4 py-2 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink">{contact.name}</p>
              <p className="truncate text-sm text-muted">{contact.designation}, {contact.phone}</p>
            </div>
            {canEdit && (
              <>
                <IconButton icon={PencilLine} label={`${contact.name} বদলান`} onClick={() => setDraft(contact)} />
                <IconButton
                  icon={Trash2} label={`${contact.name} মুছুন`} danger
                  onClick={() => setConfirm({
                    title: 'নম্বরটি মুছবেন?', message: `${contact.name} (${contact.phone}) তালিকা থেকে মুছে যাবে।`, action: 'মুছে ফেলুন',
                    run: () => act('delete', () => deleteContact(contact._id), 'নম্বর মুছে গেছে'),
                  })}
                />
              </>
            )}
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} aria-label={`${contact.name}-কে কল করুন`} className="flex size-10 items-center justify-center rounded-control bg-brand-50 text-brand-700 transition hover:bg-brand-100 active:scale-95">
              <Phone className="size-[18px]" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?._id ? 'নম্বর বদলান' : 'নতুন নম্বর'}>
        {draft && (
          <form onSubmit={submit} className="grid gap-4">
            <Field label="পদবি"><Input required maxLength={60} value={draft.designation} placeholder="যেমন: বাবুর্চি" onChange={(event) => setDraft({ ...draft, designation: event.target.value })} /></Field>
            <Field label="নাম"><Input required maxLength={60} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
            <Field label="ফোন নম্বর"><Input required type="tel" maxLength={20} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></Field>
            <Button type="submit" busy={busy === 'contact'}>নম্বর সেভ করুন</Button>
          </form>
        )}
      </Modal>
      <Confirm value={confirm} onClose={() => setConfirm(null)} />
    </Card>
  );
}
