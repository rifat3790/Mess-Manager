'use client';

import { useState } from 'react';
import { BarChart, ChartCard, COLORS, Donut, LineChart, RankBars } from '@/components/Charts';
import { Card, CardHeader, LoadError, PageHeader, PageSkeleton, Segments } from '@/components/ui';
import { useData } from '@/lib/data';
import { dayStart, formatDay, formatLongDay, formatMonth } from '@/lib/dates';
import { money, num } from '@/lib/format';
import { daysLeft } from '@/lib/subscription';
import { t } from '@/lib/i18n';
import type { AdminMonth } from '@/lib/types';
import { count, Kpis, monthsText } from './shared';

type Measure = 'meals' | 'messages' | 'spent';

export default function Analytics() {
  const { data, error, mutate } = useData('adminInsights', 60_000);
  const { data: base } = useData('admin');
  const [measure, setMeasure] = useState<Measure>('meals');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const byMonth = (values: (row: AdminMonth) => number[]) =>
    data.months.map((row) => ({ key: row.month, label: formatMonth(dayStart(`${row.month}-15`)), values: values(row) }));
  const growth = [{ label: t`New users`, color: COLORS[0] }, { label: t`New messes`, color: COLORS[1] }];
  const growthPoints = byMonth((row) => [row.users, row.messes]);
  const income = [{ label: t`Income`, color: COLORS[0] }];
  const incomePoints = byMonth((row) => [row.revenue]);
  const measures = {
    meals: { label: t`Meals`, color: COLORS[0], format: (value: number) => num(value, 1) },
    messages: { label: t`Messages`, color: COLORS[2], format: count },
    spent: { label: t`Expenses`, color: COLORS[1], format: (value: number) => money(value) },
  };
  const daily = measures[measure];
  const dailyPoints = data.days.map((row) => ({ key: row.day, label: formatDay(dayStart(row.day)), title: formatLongDay(dayStart(row.day)), values: [row[measure]] }));
  const paying = base ? base.messes.filter((mess) => daysLeft(mess.subscriptionExpiresAt) > 0).length : 0;
  // Three methods and the rest, so every part keeps its own colour.
  const methods = data.methods.length > 4
    ? [...data.methods.slice(0, 3), { label: t`Other`, total: data.methods.slice(3).reduce((sum, row) => sum + row.total, 0) }]
    : data.methods;
  const { totals } = data;

  return (
    <>
      <PageHeader title={t`Analytics`} hint={t`All messes together`} />
      <div className="space-y-4">
        <Kpis
          className="sm:grid-cols-3 2xl:grid-cols-6"
          items={[
            { label: t`Subscription income`, value: totals.revenue, format: money },
            { label: t`Subscribed messes`, value: base?.messes.length ? (paying / base.messes.length) * 100 : 0, format: (value) => `${num(value)}%` },
            { label: t`Meals`, value: totals.meals, format: (value) => num(value, 1) },
            { label: t`Deposits`, value: totals.deposits, format: money },
            { label: t`Expenses`, value: totals.expenses, format: money },
            { label: t`Devices with notifications`, value: totals.devices, format: count },
          ]}
        />
        <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
          <ChartCard order={2} title={t`Growth`} hint={t`Last 12 months`} series={growth} points={growthPoints} format={count}>
            <LineChart series={growth} points={growthPoints} format={count} height={220} />
          </ChartCard>
          <ChartCard order={3} title={t`Income by month`} hint={t`Approved payments`} series={income} points={incomePoints} format={money}>
            <BarChart series={income} points={incomePoints} format={money} height={220} />
          </ChartCard>
        </div>
        <ChartCard
          order={4} title={t`Day by day`} hint={t`Last 30 days`} series={[daily]} points={dailyPoints} format={daily.format}
          action={<Segments label={t`What to show`} value={measure} onChange={setMeasure} options={[{ value: 'meals', label: t`Meals` }, { value: 'messages', label: t`Messages` }, { value: 'spent', label: t`Expenses` }]} />}
        >
          <BarChart key={measure} series={[daily]} points={dailyPoints} format={daily.format} height={220} />
        </ChartCard>
        <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-3">
          <Card order={5}>
            <CardHeader title={t`Busiest messes`} hint={t`Meals in the last 30 days`} />
            <div className="px-4 pb-5 sm:px-5">
              {data.topMesses.length ? <RankBars rows={data.topMesses.map((mess) => ({ key: mess._id, label: mess.name, value: mess.meals }))} format={(value) => num(value, 1)} /> : <Nothing />}
            </div>
          </Card>
          <Card order={6}>
            <CardHeader title={t`Payment methods`} />
            <div className="px-4 pb-5 sm:px-5">{methods.length ? <Donut label={t`Total`} format={money} parts={methods.map((row) => ({ label: row.label, value: row.total }))} /> : <Nothing />}</div>
          </Card>
          <Card order={7}>
            <CardHeader title={t`Plans sold`} />
            <div className="px-4 pb-5 sm:px-5">
              {data.plans.length ? <RankBars rows={data.plans.map((plan) => ({ key: String(plan.months), label: monthsText(plan.months), value: plan.count, note: money(plan.total) }))} format={count} /> : <Nothing />}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

const Nothing = () => <p className="text-muted">{t`Nothing here yet`}</p>;
