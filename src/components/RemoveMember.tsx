'use client';

import Link from 'next/link';
import { CalendarRange, CircleAlert, CircleCheck, HandCoins, UserMinus } from 'lucide-react';
import { removeMember, settleMember } from '@/app/actions/memberActions';
import { Button, Modal, Notice, Skeleton } from '@/components/ui';
import { useAct, useData } from '@/lib/data';
import { money, num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { Member } from '@/lib/types';
import { cn } from '@/lib/utils';

const round = (value = 0) => Math.round(value * 100) / 100;

/** Shows what is not zero yet and how to get it there. Only then can the member be removed. */
export function RemoveMember({ member, onClose }: { member: Member | null; onClose: () => void }) {
  return (
    <Modal open={!!member} onClose={onClose} title={member ? t`Remove ${member.name}?` : ''}>
      {member && <Steps key={member._id} member={member} onClose={onClose} />}
    </Modal>
  );
}

function Steps({ member: { _id, name }, onClose }: { member: Member; onClose: () => void }) {
  const { data } = useData('home');
  const { act, busy } = useAct();
  if (!data) return <Skeleton className="h-56" />;

  const stat = data.report?.members.find((row) => row._id === _id);
  const [meals, personal, shared, deposit] = [stat?.totalMeal, stat?.singleCost, stat?.jointCost, stat?.deposit].map(round);
  const entries = meals !== 0 || personal !== 0 || shared !== 0;
  const rows = [
    { label: t`Meals`, value: meals, text: num(meals, 2) },
    { label: t`Personal`, value: personal, text: money(personal, 2) },
    { label: t`Shared`, value: shared, text: money(shared, 2) },
    { label: entries ? t`Deposits` : t`Balance`, value: deposit, text: money(deposit, 2) },
  ];
  const amount = money(Math.abs(deposit), 2);
  const remove = async () => {
    if (await act('remove', () => removeMember(_id), t`Member removed`)) onClose();
  };

  return (
    <div className="grid gap-4">
      <p>{t`Everything in the active month must be zero first. That way nobody else's account changes.`}</p>
      <ul className="divide-y divide-line rounded-card border border-line">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-3 px-4 py-2.5">
            {row.value === 0
              ? <CircleCheck className="size-5 shrink-0 text-brand-600" aria-label={t`Zero`} />
              : <CircleAlert className="size-5 shrink-0 text-danger-500" aria-label={t`Not zero`} />}
            <span className="flex-1 text-ink">{row.label}</span>
            <span className={cn('font-semibold tabular-nums', row.value === 0 ? 'text-muted' : 'text-danger-700')}>{row.text}</span>
          </li>
        ))}
      </ul>
      {entries ? (
        <>
          <Notice tone="gold" icon={CalendarRange} title={t`Start a new month first`}>
            {t`${name} has meals or costs in this month. Start a new month and bring the balances forward. Then only the balance is left, and you can settle it here.`}
          </Notice>
          <Link href="/month/manage" className="inline-flex h-11 items-center justify-center gap-2 rounded-control bg-brand-600 px-4 text-[15px] font-medium text-white transition hover:bg-brand-hover">
            <CalendarRange className="size-4" aria-hidden />{t`Go to months`}
          </Link>
          <p className="text-sm text-muted">{t`Was an entry added by mistake? Delete it in the ledger.`}</p>
        </>
      ) : deposit !== 0 ? (
        <>
          <Notice tone="gold" icon={HandCoins} title={deposit > 0 ? t`The mess has ${amount} of ${name}'s money` : t`${name} still has to pay ${amount}`}>
            {deposit > 0 ? t`Give the money back, then press the button. It is written into the accounts and the balance becomes zero.` : t`Take the money, then press the button. It is written into the accounts and the balance becomes zero.`}
          </Notice>
          <Button icon={HandCoins} busy={busy === 'settle'} onClick={() => act('settle', () => settleMember(_id), t`The balance is now zero`)}>
            {deposit > 0 ? t`I gave back ${amount}` : t`I received ${amount}`}
          </Button>
        </>
      ) : (
        <>
          <Notice tone="brand" icon={CircleCheck} title={t`Everything is zero`}>{t`${name} can be removed now. Past months keep their totals, but not the name.`}</Notice>
          <Button variant="danger" icon={UserMinus} busy={busy === 'remove'} onClick={remove}>{t`Remove member`}</Button>
        </>
      )}
    </div>
  );
}
