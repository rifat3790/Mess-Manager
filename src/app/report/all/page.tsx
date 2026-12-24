'use client';

import { Archive, ChevronDown, Printer } from 'lucide-react';
import { AccountsTable } from '@/components/AccountsTable';
import { StatStrip } from '@/components/StatStrip';
import { Badge, Button, Card, Empty, LoadError, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { MONTHS_KEPT } from '@/lib/config';
import { useData } from '@/lib/data';
import { num, money } from '@/lib/format';
import { t } from '@/lib/i18n';

export default function AllMonthsPage() {
  const me = useMe();
  const { data, error, mutate } = useData('reports');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  return (
    <>
      <PageHeader title={t`All months`} hint={t`The last ${num(MONTHS_KEPT)} months are kept`}>
        {data.length > 0 && <Button variant="secondary" icon={Printer} className="print:hidden" onClick={() => window.print()}>{t`Print`}</Button>}
      </PageHeader>
      {data.length === 0 && <Card><Empty icon={Archive} title={t`No months yet`} /></Card>}
      <div className="space-y-4">
        {data.map(({ stats, members, former }, index) => (
          <Card key={stats.monthId} order={index} className="overflow-hidden">
            <details open={index === 0} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 transition-colors hover:bg-sunken sm:px-5 [&::-webkit-details-marker]:hidden">
                <h2 className="text-lg">{stats.monthName}</h2>
                {stats.isActive && <Badge tone="brand">{t`Active`}</Badge>}
                <span className="ml-auto text-[15px] text-muted max-sm:group-open:hidden">{t`Meal rate`}{' '}<b className="font-semibold text-ink">{money(stats.mealRate, 2)}</b></span>
                <ChevronDown className="size-5 max-sm:group-open:ml-auto text-muted transition-transform duration-200 group-open:rotate-180 print:hidden" aria-hidden />
              </summary>
              <div className="border-t border-line"><StatStrip stats={stats} /></div>
              <div className="border-t border-line sm:border-t-0"><AccountsTable members={members} former={former} highlight={me._id} /></div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
