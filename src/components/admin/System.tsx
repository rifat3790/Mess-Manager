'use client';

import { RefreshCw } from 'lucide-react';
import { RankBars } from '@/components/Charts';
import { Badge, Button, Card, CardHeader, LoadError, PageHeader, PageSkeleton, Progress } from '@/components/ui';
import { useData } from '@/lib/data';
import { bytes, num } from '@/lib/format';
import { t } from '@/lib/i18n';
import { Kpis } from './shared';

/** The size of a free MongoDB Atlas cluster. */
const LIMIT = 512 * 1024 * 1024;

/** Collection names in words. Others keep their own name. */
const NAMES: Record<string, () => string> = {
  users: () => t`Users`, messes: () => t`Messes`, months: () => t`Months`, meals: () => t`Meals`, deposits: () => t`Deposits`, expenses: () => t`Expenses`,
  notices: () => t`Notices`, polls: () => t`Polls`, chatmessages: () => t`Messages`, notifications: () => t`Notifications`, menus: () => t`Menu`,
  subscriptionrequests: () => t`Payments`, bazaarschedules: () => t`Bazaar dates`, adminlogs: () => t`Activity log`, contacts: () => t`Important numbers`,
  mealrequests: () => t`Meal requests`, checklists: () => t`Shopping list`, pushdevices: () => t`Devices with notifications`,
};

export default function System() {
  const { data, error, mutate, isValidating } = useData('adminSystem', 30_000);
  const { data: insights } = useData('adminInsights');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const used = data.storageSize + data.indexSize;
  const share = (used / LIMIT) * 100;
  const speed = data.latency < 150 ? { tone: 'brand', label: t`Fast` } as const : data.latency < 500 ? { tone: 'gold', label: t`Normal` } as const : { tone: 'danger', label: t`Slow` } as const;
  return (
    <>
      <PageHeader title={t`System`} hint={t`Database and server`}><Button variant="secondary" icon={RefreshCw} busy={isValidating} onClick={() => mutate()}>{t`Check again`}</Button></PageHeader>
      <Kpis
        className="mb-4 lg:grid-cols-4"
        items={[
          { label: t`Database answers in`, value: data.latency, format: (value) => t`${num(value)} ms` },
          { label: t`Server running for`, value: data.uptime / 3600, format: (value) => t`${num(value, 1)} hours` },
          { label: t`Records`, value: data.collections.reduce((sum, row) => sum + row.count, 0), format: (value) => num(value) },
          { label: t`Devices with notifications`, value: insights?.totals.devices ?? 0, format: (value) => num(value) },
        ]}
      />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_1.6fr]">
        <Card order={4} className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-base">{t`Database space`}</h2><Badge tone={speed.tone}>{speed.label}</Badge></div>
          <p className="mb-1 flex justify-between"><span>{t`Used of ${bytes(LIMIT)}`}</span><b className="font-semibold text-ink">{bytes(used)} ({num(share, 1)}%)</b></p>
          <Progress value={share} tone={share > 85 ? 'danger' : 'brand'} />
          <dl className="mt-4 divide-y divide-line">
            {[[t`Data`, data.dataSize], [t`Stored on disk`, data.storageSize], [t`Indexes`, data.indexSize]].map(([label, value]) => (
              <div key={label} className="flex justify-between py-2"><dt>{label}</dt><dd className="font-semibold text-ink">{bytes(Number(value))}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-sm text-muted">{t`The limit is that of a free MongoDB plan.`}</p>
        </Card>
        <Card order={5}>
          <CardHeader title={t`What takes the space`} />
          <div className="px-4 pb-5 sm:px-5"><RankBars rows={data.collections.map((row) => ({ key: row.name, label: NAMES[row.name]?.() ?? row.name, value: row.size, note: t`${num(row.count)} records` }))} format={bytes} /></div>
        </Card>
      </div>
    </>
  );
}
