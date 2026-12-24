'use client';

import { ClipboardList, Download, Printer } from 'lucide-react';
import { AccountsTable } from '@/components/AccountsTable';
import { StatStrip } from '@/components/StatStrip';
import { Button, Card, CardHeader, Empty, LoadError, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';

export default function CurrentMonthPage() {
  const me = useMe();
  const { data, error, mutate } = useData('home', 30_000);
  const { act, busy } = useAct();
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const { report } = data;
  if (!report) return <Card><Empty icon={ClipboardList} title="কোনো চলমান মাস নেই">নতুন মাস শুরু হলে এখানে হিসাব দেখা যাবে।</Empty></Card>;

  const download = () =>
    act('pdf', async () => {
      const { downloadReport } = await import('@/lib/report-pdf');
      await downloadReport(report, me.mess!.name);
      return { success: true };
    });

  return (
    <>
      <PageHeader title={`${report.stats.monthName} মাসের হিসাব`} hint={me.mess?.name}>
        <div className="flex gap-2 print:hidden">
          <Button variant="secondary" icon={Printer} onClick={() => window.print()}>প্রিন্ট</Button>
          <Button icon={Download} busy={busy === 'pdf'} onClick={download}>PDF ডাউনলোড</Button>
        </div>
      </PageHeader>
      <div className="space-y-4">
        <Card order={0} className="overflow-hidden"><StatStrip stats={report.stats} /></Card>
        <Card order={1} className="overflow-hidden">
          <CardHeader title="সদস্যদের হিসাব" />
          <AccountsTable members={report.members} highlight={me._id} />
        </Card>
      </div>
    </>
  );
}
