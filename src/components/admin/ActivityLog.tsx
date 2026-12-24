'use client';

import { useState } from 'react';
import { History } from 'lucide-react';
import { Card, Empty, LoadError, PageHeader, PageSkeleton, SearchInput } from '@/components/ui';
import { useData } from '@/lib/data';
import { formatDate, formatTime } from '@/lib/dates';
import { t, translate } from '@/lib/i18n';
import { has } from './shared';

export default function ActivityLog() {
  const { data, error, mutate } = useData('adminLogs', 30_000);
  const [search, setSearch] = useState('');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;
  const shown = data.filter((row) => has(search, row.actorName, row.action, translate(row.action), row.detail));
  const days = new Map<string, typeof shown>();
  for (const row of shown) {
    const day = formatDate(row.createdAt);
    days.set(day, [...(days.get(day) ?? []), row]);
  }
  return (
    <>
      <PageHeader title={t`Activity log`} hint={t`What the admins did. Kept for one year.`}>
        <SearchInput placeholder={t`Search`} value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" />
      </PageHeader>
      {shown.length === 0 && <Card><Empty icon={History} title={t`Nothing here yet`} /></Card>}
      <div className="space-y-4">
        {[...days].map(([day, rows], index) => (
          <Card key={day} order={Math.min(index, 8)}>
            <h2 className="px-4 pt-4 pb-1 text-base sm:px-5">{day}</h2>
            <ul className="divide-y divide-line">
              {rows.map((row) => (
                <li key={row._id} className="flex flex-wrap items-baseline gap-x-4 px-4 py-3 sm:px-5">
                  <span className="w-20 shrink-0 text-sm text-muted tabular-nums">{formatTime(row.createdAt)}</span>
                  <span className="min-w-0 flex-1 basis-48"><b className="font-medium text-ink">{translate(row.action)}</b>{row.detail && <span className="break-words"> {row.detail}</span>}</span>
                  <span className="text-sm text-muted">{row.actorName}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
