'use client';

import { type FormEvent, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { savePlatform } from '@/app/actions/adminActions';
import { Button, Card, Field, IconButton, Input, LoadError, PageHeader, PageSkeleton, Switch, Textarea } from '@/components/ui';
import { useAct, useData } from '@/lib/data';
import { money, parseNumber } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { PlatformSettings } from '@/lib/types';

export default function PlatformPage() {
  const { data, error, mutate } = useData('adminSettings');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  return <PlatformForm saved={data} />;
}

function PlatformForm({ saved }: { saved: PlatformSettings }) {
  const { act, busy } = useAct();
  const [form, setForm] = useState({
    paymentNumber: saved.paymentNumber, announcement: saved.announcement, signupsOpen: saved.signupsOpen, trialDays: String(saved.trialDays),
    plans: saved.plans.map((plan) => ({ months: String(plan.months), price: String(plan.price) })),
  });
  const setPlan = (at: number, change: Partial<{ months: string; price: string }>) =>
    setForm({ ...form, plans: form.plans.map((plan, index) => (index === at ? { ...plan, ...change } : plan)) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void act('save', () => savePlatform({
      ...form, trialDays: parseNumber(form.trialDays), plans: form.plans.map((plan) => ({ months: parseNumber(plan.months), price: parseNumber(plan.price) })),
    }), t`Settings saved`);
  };

  return (
    <form onSubmit={submit}>
      <PageHeader title={t`Website settings`} hint={t`Used everywhere within a few seconds`}><Button type="submit" busy={busy === 'save'}>{t`Save`}</Button></PageHeader>
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2">
        <Card order={0} className="p-4 sm:p-6">
          <h2 className="mb-1 text-base">{t`Subscription plans`}</h2>
          <p className="mb-4 text-[15px] text-muted">{t`Messes choose one of these when they pay.`}</p>
          <div className="space-y-2">
            {form.plans.map((plan, index) => {
              const each = parseNumber(plan.price) / parseNumber(plan.months);
              return (
                <div key={index} className="flex animate-enter items-center gap-2">
                  <Input required inputMode="numeric" value={plan.months} aria-label={t`Months`} onChange={(event) => setPlan(index, { months: event.target.value })} className="w-20 text-center" />
                  <span className="shrink-0 text-[15px]">{t`months`}</span>
                  <Input required inputMode="numeric" value={plan.price} aria-label={t`Price`} onChange={(event) => setPlan(index, { price: event.target.value })} className="min-w-0 flex-1" />
                  <span className="hidden w-28 text-sm text-muted sm:block">{Number.isFinite(each) && t`${money(each)} a month`}</span>
                  <IconButton icon={Trash2} label={t`Delete`} danger disabled={form.plans.length === 1} onClick={() => setForm({ ...form, plans: form.plans.filter((_, at) => at !== index) })} />
                </div>
              );
            })}
          </div>
          <Button variant="ghost" size="sm" icon={Plus} className="mt-3" disabled={form.plans.length >= 12} onClick={() => setForm({ ...form, plans: [...form.plans, { months: '', price: '' }] })}>{t`Add a plan`}</Button>
          <div className="mt-5 border-t border-line pt-5">
            <Field label={t`Payment number`} hint={t`bKash, Nagad and Rocket payments come here.`}><Input required inputMode="tel" value={form.paymentNumber} onChange={(event) => setForm({ ...form, paymentNumber: event.target.value })} /></Field>
          </div>
        </Card>
        <Card order={1} className="space-y-5 p-4 sm:p-6">
          <h2 className="text-base">{t`Website`}</h2>
          <Switch label={t`New accounts allowed`} hint={t`Turn off to stop new people from signing up`} checked={form.signupsOpen} onChange={(signupsOpen) => setForm({ ...form, signupsOpen })} />
          <Field label={t`Free days for a new mess`} hint={t`0 means no free trial.`}><Input required inputMode="numeric" value={form.trialDays} onChange={(event) => setForm({ ...form, trialDays: event.target.value })} /></Field>
          <Field label={t`Announcement`} hint={t`Shown at the top of every page. Leave it empty to hide it.`}><Textarea maxLength={300} value={form.announcement} onChange={(event) => setForm({ ...form, announcement: event.target.value })} /></Field>
        </Card>
      </div>
    </form>
  );
}
