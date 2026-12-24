'use client';

import { useEffect, useState } from 'react';
import { ShoppingBasket, UtensilsCrossed, Wallet } from 'lucide-react';
import { Count } from '@/components/ui';
import { money, num } from '@/lib/format';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Each step changes the sums, and the meal rate below is really worked out from them. */
const STEPS = [
  { kind: 'meal', value: 9 },
  { kind: 'bazaar', value: 1240 },
  { kind: 'deposit', value: 2000 },
  { kind: 'meal', value: 8 },
  { kind: 'bazaar', value: 660 },
] as const;
const START = { meals: 236, spent: 11_640, deposits: 15_500 };
const WEEK = [21, 26, 19, 28, 24, 30];
const STEP_MS = 3400;

const news = (step: number) => {
  const { kind, value } = STEPS[step % STEPS.length];
  if (kind === 'meal') return { icon: UtensilsCrossed, title: t`Meals added`, text: t`${num(value)} meals for today`, color: 'bg-brand-500' };
  if (kind === 'bazaar') return { icon: ShoppingBasket, title: t`New expense`, text: `${t`Bazaar`}, ${money(value)}`, color: 'bg-[#b87308]' };
  return { icon: Wallet, title: t`Money deposited`, text: money(value), color: 'bg-info-500' };
};

export function LedgerDemo() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(min-width: 64rem)').matches) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && setStep((now) => (now + 1) % (STEPS.length * 3)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  const sum = (kind: string) => upTo(step).reduce((total, item) => (item.kind === kind ? total + item.value : total), 0);
  const today = sum('meal');
  const meals = START.meals + today;
  const spent = START.spent + sum('bazaar');
  const left = START.deposits + sum('deposit') - spent;
  const bars = [...WEEK, 8 + (today % 26)];
  const { icon: Icon, title, text, color } = news(step);

  return (
    <div className="relative mt-10 hidden max-w-[29rem] pb-14 lg:block 2xl:max-w-[36rem] [@media(max-height:680px)]:lg:hidden" aria-hidden>
      <div className="rise rounded-2xl border border-white/12 bg-white/[0.07] p-6 shadow-float backdrop-blur-md [--i:3]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-white/60">{t`Meal rate`}</p>
            <p className="text-5xl font-semibold tracking-tight text-gold-400 tabular-nums"><Count value={spent / meals} format={(value) => money(value, 2)} /></p>
          </div>
          <div className="flex h-20 items-end gap-1.5">
            {bars.map((value, index) => (
              <span key={index} style={{ height: `${(value / 34) * 100}%` }} className={cn('w-3 rounded-t-[4px] transition-[height] duration-700 ease-out-soft', index === bars.length - 1 ? 'bg-gold-400' : 'bg-white/20')} />
            ))}
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4">
          {[
            { label: t`Total meals`, value: meals, format: (value: number) => num(value) },
            { label: t`Bazaar`, value: spent, format: money },
            { label: t`In hand`, value: left, format: money },
          ].map((item) => (
            <div key={item.label} className="px-4 first:pl-0">
              <dt className="truncate text-sm text-white/55">{item.label}</dt>
              <dd className="text-xl font-semibold tabular-nums"><Count value={item.value} format={(value) => item.format(Math.round(value))} /></dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="float absolute -right-4 bottom-0 w-64 xl:-right-14 2xl:-right-20">
        <div key={step} className="flex animate-pop items-center gap-3 rounded-2xl bg-white p-3.5 text-[#12211c] shadow-float">
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl text-white', color)}><Icon className="size-5" /></span>
          <span className="min-w-0"><span className="block truncate font-semibold">{title}</span><span className="block truncate text-sm text-[#64756e]">{text}</span></span>
        </div>
      </div>
    </div>
  );
}

/** Everything that has happened up to and including this step. */
const upTo = (step: number) => Array.from({ length: step + 1 }, (_, index) => STEPS[index % STEPS.length]);
