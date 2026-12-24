'use client';

import { Archive, ChevronDown, Printer } from 'lucide-react';
import { AccountsTable } from '@/components/AccountsTable';
import { StatStrip } from '@/components/StatStrip';
import { Badge, Button, Card, Empty, LoadError, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { MONTHS_KEPT } from '@/lib/config';
import { useData } from '@/lib/data';
import { bn, money } from '@/lib/format';

export default function AllMonthsPage() {
  const me = useMe();
  const { data, error, mutate } = useData('reports');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  return (
    <>
      <PageHeader title="সব মাসের হিসাব" hint={`সর্বশেষ ${bn(MONTHS_KEPT)} মাসের হিসাব রাখা হয়`}>
        {data.length > 0 && <Button variant="secondary" icon={Printer} className="print:hidden" onClick={() => window.print()}>প্রিন্ট</Button>}
      </PageHeader>
      {data.length === 0 && <Card><Empty icon={Archive} title="এখনো কোনো মাস নেই" /></Card>}
      <div className="space-y-4">
        {data.map(({ stats, members }, index) => (
          <Card key={stats.monthId} order={index} className="overflow-hidden">
            <details open={index === 0} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 transition-colors hover:bg-sunken sm:px-5 [&::-webkit-details-marker]:hidden">
                <h2 className="text-lg">{stats.monthName}</h2>
                {stats.isActive && <Badge tone="brand">চলমান</Badge>}
                <span className="ml-auto text-[15px] text-muted max-sm:group-open:hidden">মিল রেট <b className="font-semibold text-ink">{money(stats.mealRate, 2)}</b></span>
                <ChevronDown className="size-5 max-sm:group-open:ml-auto text-muted transition-transform duration-200 group-open:rotate-180 print:hidden" aria-hidden />
              </summary>
              <div className="border-t border-line"><StatStrip stats={stats} /></div>
              <div className="border-t border-line sm:border-t-0"><AccountsTable members={members} highlight={me._id} /></div>
            </details>
          </Card>
        ))}
      </div>
    </>
  );
}
