'use client';

import { type FormEvent, useState } from 'react';
import { BadgeCheck, CircleAlert, CircleX, Copy, Hourglass } from 'lucide-react';
import toast from 'react-hot-toast';
import { requestSubscription } from '@/app/actions/subscriptionActions';
import { SupportThread } from '@/components/SupportThread';
import { Button, Card, CardHeader, Field, Input, LoadError, Notice, PageHeader, PageSkeleton, Segments } from '@/components/ui';
import { PAYMENT_METHODS, PAYMENT_NUMBER, PLANS } from '@/lib/config';
import { useAct, useData } from '@/lib/data';
import { formatDate } from '@/lib/dates';
import { bn, money } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function SubscriptionPage() {
  const { data, error, mutate } = useData('subscription', 20_000);
  const { act, busy } = useAct();
  const [months, setMonths] = useState<number>(3);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>('bKash');
  const [phone, setPhone] = useState('');
  const [trxId, setTrxId] = useState('');

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const { request } = data;
  const pending = request?.status === 'Pending';
  const plan = PLANS.find((item) => item.months === months)!;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('pay', () => requestSubscription({ months, method, phone, trxId }), 'পেমেন্ট যাচাইয়ের জন্য পাঠানো হয়েছে')) {
      setPhone('');
      setTrxId('');
    }
  };
  const copy = () => navigator.clipboard.writeText(PAYMENT_NUMBER).then(() => toast.success('নম্বর কপি হয়েছে'), () => toast.error('কপি করা যায়নি'));

  return (
    <>
      <PageHeader title="সাবস্ক্রিপশন" hint="পুরো মেসের জন্য একটিই লাগে" />
      <div className="space-y-4">
        {data.active ? (
          <Notice tone="brand" icon={BadgeCheck} title={`সচল আছে, আর ${bn(data.daysLeft)} দিন`}>মেয়াদ {formatDate(data.expiresAt!)} পর্যন্ত। এখন রিনিউ করলে বাকি দিনের সাথে যোগ হবে।</Notice>
        ) : (
          <Notice tone="gold" icon={CircleAlert} title={data.expired ? 'মেয়াদ শেষ' : 'এখনো নেওয়া হয়নি'}>হিসাব দেখা যাবে। মিল, জমা, খরচ আর নোটিশ যোগ বা বদল করতে সাবস্ক্রিপশন লাগবে।</Notice>
        )}
        {pending && (
          <Notice tone="info" icon={Hourglass} title="পেমেন্ট যাচাই হচ্ছে">{bn(request.months)} মাস, {money(request.amount)}, {request.paymentMethod}, TrxID {request.trxId}</Notice>
        )}
        {request?.status === 'Rejected' && (
          <Notice tone="danger" icon={CircleX} title="আগের পেমেন্ট গ্রহণ হয়নি">TrxID {request.trxId}। কারণ: {request.adminNote}</Notice>
        )}

        <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1.3fr_1fr]">
          {!pending && (
            <Card order={0} className="p-4 sm:p-6">
              <form onSubmit={submit} className="grid gap-6">
                <fieldset>
                  <legend className="mb-3 font-medium text-ink">১. কত মাসের জন্য</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {PLANS.map((item) => (
                      <label key={item.months} className={cn('cursor-pointer rounded-control border p-3 transition duration-150 has-focus-visible:outline-2 has-focus-visible:outline-brand-500 active:scale-[0.97]', item.months === months ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-line hover:border-brand-300')}>
                        <input type="radio" name="plan" className="sr-only" checked={item.months === months} onChange={() => setMonths(item.months)} />
                        <span className="block text-[15px]">{bn(item.months)} মাস</span>
                        <span className="block text-xl font-semibold text-ink">{money(item.price)}</span>
                        <span className="block text-sm text-muted">মাসে {money(item.price / item.months, 1)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <p className="mb-3 font-medium text-ink">২. {money(plan.price)} Send Money করুন</p>
                  <Segments label="পেমেন্ট মাধ্যম" value={method} onChange={setMethod} options={PAYMENT_METHODS.map((value) => ({ value, label: value }))} />
                  <button type="button" onClick={copy} className="mt-3 flex w-full items-center justify-between rounded-control border border-dashed border-brand-300 bg-brand-50 px-4 py-3 text-left transition hover:bg-brand-100 active:scale-[0.99]">
                    <span><span className="block text-sm text-brand-700">{method} পার্সোনাল নম্বর</span><span className="text-xl font-semibold tracking-wide text-ink">{PAYMENT_NUMBER}</span></span>
                    <span className="flex items-center gap-1.5 font-medium text-brand-700"><Copy className="size-4" aria-hidden /> কপি</span>
                  </button>
                </div>
                <div className="grid gap-4">
                  <p className="-mb-1 font-medium text-ink">৩. পেমেন্টের তথ্য দিন</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="যে নম্বর থেকে পাঠিয়েছেন"><Input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="01XXXXXXXXX" /></Field>
                    <Field label="ট্রানজেকশন আইডি (TrxID)"><Input required maxLength={30} autoComplete="off" autoCapitalize="characters" value={trxId} onChange={(event) => setTrxId(event.target.value.toUpperCase())} /></Field>
                  </div>
                  <Button type="submit" busy={busy === 'pay'}>যাচাইয়ের জন্য পাঠান</Button>
                </div>
              </form>
            </Card>
          )}
          {request && (
            <Card order={1} className="px-0 pb-4">
              <CardHeader title="সাপোর্টের সাথে কথা" hint={`TrxID ${request.trxId}`} />
              <div className="px-4 sm:px-5"><SupportThread request={request} asAdmin={false} /></div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
