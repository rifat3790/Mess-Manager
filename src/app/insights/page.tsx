'use client';

import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { BarChart, ChartCard, COLORS, LineChart, RankBars } from '@/components/Charts';
import { MealCalendar } from '@/components/MealCalendar';
import { SettleCard } from '@/components/SettleCard';
import { StatStrip } from '@/components/StatStrip';
import { Card, CardHeader, Empty, LoadError, PageHeader, PageSkeleton, Segments } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useData } from '@/lib/data';
import { dayStart, formatDay, formatLongDay } from '@/lib/dates';
import { money, num, SLOTS } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DayStat, MemberStat, MonthStats } from '@/lib/types';

const meals = (value: number) => num(value, 1);

export default function InsightsPage() {
  const me = useMe();
  const { data, error, mutate } = useData('insights', 60_000);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const { report, days, months } = data;
  if (!report) return <Card><Empty icon={ChartColumn} title={t`There is no active month`}>{t`The accounts will appear here when a new month starts.`}</Empty></Card>;

  const byDay = (values: (day: DayStat) => number[]) =>
    days.map((day) => ({ key: day.day, label: formatDay(dayStart(day.day)), title: formatLongDay(dayStart(day.day)), values: values(day) }));
  const slots = SLOTS.map((slot, index) => ({ label: slot.label, color: COLORS[index] }));
  const slotDays = byDay((day) => [day.breakfast, day.lunch, day.dinner]);

  const upTo = (day: DayStat, field: 'deposited' | 'spent') => days.reduce((sum, row) => (row.day <= day.day ? sum + row[field] : sum), 0);
  const flow = [{ label: t`Deposits`, color: COLORS[2] }, { label: t`Expenses`, color: COLORS[1] }];
  const flowDays = byDay((day) => [upTo(day, 'deposited'), upTo(day, 'spent')]);

  return (
    <>
      <PageHeader title={t`Analytics`} hint={report.stats.monthName} />
      <div className="space-y-4">
        <Card order={0} className="overflow-hidden"><StatStrip stats={report.stats} /></Card>
        <Highlights days={days} months={months} />
        <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
          <ChartCard order={2} title={t`Money in and out`} hint={t`Added up over the month`} series={flow} points={flowDays} format={money}>
            <LineChart series={flow} points={flowDays} format={money} height={208} />
          </ChartCard>
          <ChartCard order={3} title={t`Meals each day`} series={slots} points={slotDays} format={meals}>
            <BarChart series={slots} points={slotDays} format={meals} height={208} />
          </ChartCard>
        </div>
        <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-3">
          <Compare members={report.members} />
          <Card order={5}>
            <CardHeader title={t`Largest expenses`} hint={t`Same names are added together`} />
            <div className="px-4 pb-5 sm:px-5">
              {data.topExpenses.length === 0 ? <p className="text-muted">{t`No expenses yet`}</p> : (
                <RankBars format={money} rows={data.topExpenses.map((row) => ({ key: row.label, label: row.label, value: row.total, note: row.count > 1 ? t`${num(row.count)} times` : undefined }))} />
              )}
            </div>
          </Card>
          <MealCalendar days={days} order={6} />
        </div>
        <div className="grid items-start gap-4 *:min-w-0 xl:grid-cols-[1.6fr_1fr]">
          <Months months={months} />
          <SettleCard report={report} meId={me._id} order={8} />
        </div>
      </div>
    </>
  );
}

function Highlights({ days, months }: { days: DayStat[]; months: MonthStats[] }) {
  const best = (value: (day: DayStat) => number) => days.reduce<DayStat | null>((top, day) => (value(day) > (top ? value(top) : 0) ? day : top), null);
  const costly = best((day) => day.spent);
  const busy = best((day) => day.meals);
  const now = months.find((month) => month.isActive);
  const before = months.filter((month) => !month.isActive && month.mealRate > 0).at(-1);
  const change = now && before && now.mealRate > 0 ? ((now.mealRate - before.mealRate) / before.mealRate) * 100 : null;
  const facts = [
    costly && { label: t`Most expensive day`, value: money(costly.spent), note: formatDay(dayStart(costly.day)) },
    busy && { label: t`Day with most meals`, value: num(busy.meals, 1), note: formatDay(dayStart(busy.day)) },
    change !== null && {
      label: t`Meal rate against ${before!.monthName}`, value: Math.abs(change) < 0.05 ? '0%' : `${change > 0 ? '+' : '−'}${num(Math.abs(change), 1)}%`,
      note: Math.abs(change) < 0.05 ? t`Food costs the same` : change > 0 ? t`Food costs more this month` : t`Food costs less this month`,
    },
  ].filter((fact) => fact !== null && fact !== false && fact !== undefined) as { label: string; value: string; note: string }[];
  if (!facts.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {facts.map((fact, index) => (
        <Card key={fact.label} order={index + 1} className="lift p-4 sm:p-5">
          <p className="text-[15px] text-muted">{fact.label}</p>
          <p className="text-2xl font-semibold text-ink tabular-nums">{fact.value}</p>
          <p className="text-[15px]">{fact.note}</p>
        </Card>
      ))}
    </div>
  );
}

type Measure = 'totalMeal' | 'totalCost' | 'deposit';

function Compare({ members }: { members: MemberStat[] }) {
  const [measure, setMeasure] = useState<Measure>('totalMeal');
  const rows = [...members].sort((a, b) => b[measure] - a[measure]).map((member) => ({ key: member._id, label: member.name, value: member[measure] }));
  return (
    <Card order={4}>
      <CardHeader title={t`Compare members`} />
      <div className="px-4 pb-5 sm:px-5">
        <Segments className="mb-4" label={t`What to show`} value={measure} onChange={setMeasure} options={[{ value: 'totalMeal', label: t`Meals` }, { value: 'totalCost', label: t`Cost` }, { value: 'deposit', label: t`Deposits` }]} />
        <RankBars key={measure} rows={rows} format={measure === 'totalMeal' ? meals : (value) => money(value)} />
      </div>
    </Card>
  );
}

function Months({ months }: { months: MonthStats[] }) {
  return (
    <Card order={7} className="overflow-hidden">
      <CardHeader title={t`Month by month`} />
      <div className="overflow-x-auto">
        <table className="w-full text-right whitespace-nowrap">
          <thead className="border-y border-line bg-sunken text-sm text-muted">
            <tr>{[t`Month`, t`Meal rate`, t`Meals`, t`Deposits`, t`Expenses`].map((label, index) => <th key={label} className={index ? 'px-4 py-2 font-medium' : 'px-4 py-2 text-left font-medium sm:pl-5'}>{label}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {months.map((month) => (
              <tr key={month.monthId}>
                <td className="px-4 py-3 text-left font-medium text-ink sm:pl-5">{month.monthName}</td>
                <td className="px-4 font-semibold text-ink">{money(month.mealRate, 2)}</td><td className="px-4">{num(month.totalMeals, 1)}</td><td className="px-4">{money(month.totalDeposit)}</td><td className="px-4">{money(month.totalExpense)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
