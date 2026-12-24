'use client';

import { ClipboardList, Download, FileSpreadsheet, Printer, Share2 } from 'lucide-react';
import { AccountsTable } from '@/components/AccountsTable';
import { DaybookCard } from '@/components/DaybookCard';
import { SettleCard } from '@/components/SettleCard';
import { StatStrip } from '@/components/StatStrip';
import { Button, Card, CardHeader, Empty, LoadError, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { downloadCsv } from '@/lib/csv';
import { useAct, useData } from '@/lib/data';
import { money, num, signedMoney } from '@/lib/format';
import { t } from '@/lib/i18n';
import { share } from '@/lib/share';

export default function CurrentMonthPage() {
  const me = useMe();
  const { data, error, mutate } = useData('home', 30_000);
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const { report } = data;
  if (!report) return <Card><Empty icon={ClipboardList} title={t`There is no active month`}>{t`The accounts will appear here when a new month starts.`}</Empty></Card>;

  const download = () =>
    act('pdf', async () => {
      const { downloadReport } = await import('@/lib/report-pdf');
      await downloadReport(report, me.mess!.name);
      return { success: true };
    });

  const { stats, members, former } = report;
  const rows = former ? [...members, { ...former, name: t`Former members` }] : members;
  const send = () =>
    share([
      `*${me.mess!.name}: ${stats.monthName}*`,
      `${t`Meal rate`}: ${money(stats.mealRate, 2)}`,
      `${t`Total meals`}: ${num(stats.totalMeals, 1)}`,
      `${t`Total cost`}: ${money(stats.totalExpense)}`,
      '',
      ...rows.map((member) => `${member.name}: ${t`${num(member.totalMeal, 1)} meals`}, ${signedMoney(member.balance)}`),
    ].join('\n'));
  const excel = () =>
    downloadCsv(`${me.mess!.name}-${stats.monthName}`, [
      [t`Member`, t`Meals`, t`Meal cost`, t`Shared`, t`Personal`, t`Total cost`, t`Deposits`, t`Balance`],
      ...rows.map((m) => [m.name, m.totalMeal, ...[m.mealCost, m.jointCost, m.singleCost, m.totalCost, m.deposit, m.balance].map((value) => Math.round(value * 100) / 100)]),
    ]);

  return (
    <>
      <PageHeader title={t`Accounts for ${report.stats.monthName}`} hint={me.mess?.name}>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="secondary" icon={Share2} onClick={send}>{t`Share`}</Button>
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>{t`Print`}</Button>
        </div>
      </PageHeader>
      <div className="space-y-4">
        <DaybookCard messName={me.mess!.name} report={report} />
        <Card order={1} className="overflow-hidden"><StatStrip stats={report.stats} /></Card>
        <Card order={2} className="overflow-hidden">
          <CardHeader title={t`Members' accounts`}>
            <div className="flex gap-2 print:hidden">
              <Button size="sm" variant="secondary" icon={FileSpreadsheet} onClick={excel}>{t`Excel file`}</Button>
              <Button size="sm" icon={Download} busy={busy === 'pdf'} onClick={download}>{t`Download PDF`}</Button>
            </div>
          </CardHeader>
          <AccountsTable members={members} former={former} highlight={me._id} />
        </Card>
        <div className="xl:max-w-3xl"><SettleCard report={report} meId={me._id} order={3} /></div>
      </div>
    </>
  );
}
