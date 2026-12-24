'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, CalendarClock, CircleAlert, CircleX, Copy, Headset, Hourglass } from 'lucide-react';
import { requestSubscription } from '@/app/actions/subscriptionActions';
import { Button, Card, CardHeader, Field, Input, LoadError, Notice, PageHeader, PageSkeleton, Segments } from '@/components/ui';
import { PAYMENT_METHODS } from '@/lib/config';
import { useAct, useData } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { num, money } from '@/lib/format';
import { changeEnd, daysLeft, subscriptionState } from '@/lib/subscription';
import { copyText } from '@/lib/clipboard';
import { SubscriptionHistory } from '@/components/SubscriptionHistory';
import { cn } from '@/lib/utils';
import { t, translate } from '@/lib/i18n';

export default function SubscriptionPage() {
  const { data, error, mutate } = useData('subscription', 20_000);
  const { act, busy } = useAct();
  const [months, setMonths] = useState<number>(3);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>('bKash');
  const [phone, setPhone] = useState('');
  const [trxId, setTrxId] = useState('');

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const { request, plans, paymentNumber } = data;
  const left = daysLeft(data.expiresAt);
  const state = subscriptionState(data.expiresAt);
  const pending = request?.status === 'Pending';
  const plan = plans.find((item) => item.months === months) ?? plans[0];
  const renewed = changeEnd(data.expiresAt, { type: 'months', months: plan.months });
  const length = (count: number) => (count === 1 ? t`1 month` : t`${num(count)} months`);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('pay', () => requestSubscription({ months: plan.months, method, phone, trxId }), t`Payment sent for checking`)) {
      setPhone('');
      setTrxId('');
    }
  };
  const copy = () => copyText(paymentNumber, t`Number copied`);

  return (
    <>
      <PageHeader title={t`Subscription`} hint={t`One subscription covers the whole mess`} />
      <div className="space-y-4">
        {left > 0 ? (
          <Notice tone={state === 'ending' ? 'gold' : 'brand'} icon={state === 'ending' ? CalendarClock : BadgeCheck} title={t`Active, ${num(left)} days left`}>{t`Valid until ${formatDate(data.expiresAt!)}. If you renew now, the new days are added on top.`}</Notice>
        ) : (
          <Notice tone="gold" icon={CircleAlert} title={state === 'ended' ? t`Subscription ended` : t`No subscription yet`}>{t`You can still see the accounts. Adding or changing meals, deposits, expenses and notices needs a subscription.`}</Notice>
        )}
        {pending && (
          <Notice tone="info" icon={Hourglass} title={t`Payment is being checked`}>{length(request.months)}, {money(request.amount)}, {request.paymentMethod}, TrxID {request.trxId}</Notice>
        )}
        {request?.status === 'Rejected' && (
          <Notice tone="danger" icon={CircleX} title={t`The last payment was not accepted`}>TrxID {request.trxId}. {t`Reason: ${translate(request.adminNote ?? '')}`}</Notice>
        )}

        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.3fr_1fr]">
          {!pending && (
            <Card order={0} className="p-4 sm:p-6">
              <form onSubmit={submit} className="grid gap-6">
                <fieldset>
                  <legend className="mb-3 font-medium text-ink">{t`1. Choose how long`}</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {plans.map((item) => (
                      <label key={item.months} className={cn('cursor-pointer rounded-control border p-3 transition duration-150 has-focus-visible:outline-2 has-focus-visible:outline-brand-500 active:scale-[0.97]', item === plan ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line hover:border-brand-300')}>
                        <input type="radio" name="plan" className="sr-only" checked={item === plan} onChange={() => setMonths(item.months)} />
                        <span className="block text-[15px]">{length(item.months)}</span>
                        <span className="block text-xl font-semibold text-ink">{money(item.price)}</span>
                        <span className="block text-sm text-muted">{t`${money(item.price / item.months, 1)} a month`}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <p className="mb-3 font-medium text-ink">{t`2. Pay ${money(plan.price)} using Send Money`}</p>
                  <Segments label={t`Payment method`} value={method} onChange={setMethod} options={PAYMENT_METHODS.map((value) => ({ value, label: value }))} />
                  <button type="button" onClick={copy} className="mt-3 flex w-full items-center justify-between rounded-control border border-dashed border-brand-300 bg-brand-50 px-4 py-3 text-left transition hover:bg-brand-100 active:scale-[0.99]">
                    <span><span className="block text-sm text-brand-700">{t`${method} personal number`}</span><span className="text-xl font-semibold tracking-wide text-ink">{paymentNumber}</span></span>
                    <span className="flex items-center gap-1.5 font-medium text-brand-700"><Copy className="size-4" aria-hidden />{' '}{t`Copy`}</span>
                  </button>
                </div>
                <div className="grid gap-4">
                  <p className="-mb-1 font-medium text-ink">{t`3. Enter the payment details`}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t`Number you paid from`}><Input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01XXXXXXXXX" /></Field>
                    <Field label={t`Transaction ID (TrxID)`}><Input required maxLength={30} autoComplete="off" autoCapitalize="characters" value={trxId} onChange={(event) => setTrxId(event.target.value.toUpperCase())} /></Field>
                  </div>
                  {renewed && <p className="text-[15px]">{t`After approval your mess is covered until ${formatDate(renewed)}.`}</p>}
                  <Button type="submit" busy={busy === 'pay'}>{t`Send for checking`}</Button>
                </div>
              </form>
            </Card>
          )}
          <div className="grid gap-4 *:min-w-0">
          {request && (
            <Card order={1} className="pb-5">
              <CardHeader title={t`Talk to support`} hint={`TrxID ${request.trxId}`} />
              <div className="px-4 sm:px-5">
                <p>{t`Ask about this payment or anything else. Only you and support can read your messages.`}</p>
                <Link href="/support" className="mt-4 inline-flex h-11 items-center gap-2 rounded-control bg-brand-600 px-4 font-medium text-white transition hover:bg-brand-hover active:scale-[0.98]"><Headset className="size-[18px]" aria-hidden />{t`Write to support`}</Link>
              </div>
            </Card>
          )}
          {data.history.length > 0 && (
            <Card order={2}>
              <CardHeader title={t`History`} hint={t`Payments and changes of the end date`} />
              <SubscriptionHistory rows={data.history} className="px-4 pb-2 sm:px-5" />
            </Card>
          )}
          </div>
        </div>
      </div>
    </>
  );
}
