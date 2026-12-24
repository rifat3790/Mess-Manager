'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet } from 'lucide-react';
import { Button, Card, CardHeader, Empty, LoadError, Segments, Skeleton } from '@/components/ui';
import { useAct, useData } from '@/lib/data';
import { columnsOf, daybookCsv, daybookPdf, type DaybookView, daysOf, describe, itemsOf, KIND_LABEL, valueOf } from '@/lib/daybook';
import { dayKey, dayStart, formatDay, formatWeekday } from '@/lib/dates';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DaybookKind, MonthReport } from '@/lib/types';
import { cn } from '@/lib/utils';

const VIEWS: DaybookView[] = ['all', 'Meal', 'Joint', 'Single', 'Deposit', 'Meals'];
const DOT: Record<DaybookKind, string> = { Meal: 'bg-chart-1', Joint: 'bg-chart-2', Single: 'bg-chart-3', Deposit: 'bg-muted', Meals: 'bg-chart-1' };
/** The running month day by day: what was spent on what. */
export function DaybookCard({ messName, report }: { messName: string; report: MonthReport }) {
  const { data, error, mutate } = useData('daybook', 30_000);
  const { act, busy } = useAct();
  const [view, setView] = useState<DaybookView>('all');
  const { days, totals } = useMemo(() => daysOf(data?.lines ?? [], view), [data, view]);
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <Skeleton className="h-96 rounded-card" />;

  const columns = columnsOf(view);
  const everything = view === 'all';
  const today = dayKey();
  const pdf = () =>
    act('daybook', async () => {
      await daybookPdf(data, view, messName, report);
      return { success: true };
    });
  const strong = (column: string) => !everything || column === 'spent';

  return (
    <Card order={0} className="overflow-hidden">
      <CardHeader title={t`Daily accounts`} hint={t`What was spent on which day, and on what`}>
        <div className="grid grid-cols-2 gap-2 max-sm:w-full sm:flex print:hidden">
          <Button size="sm" variant="secondary" icon={FileSpreadsheet} disabled={!days.length} onClick={() => daybookCsv(data, view, messName)}>{t`Excel file`}</Button>
          <Button size="sm" icon={Download} busy={busy === 'daybook'} disabled={!days.length} onClick={pdf}>{t`Download PDF`}</Button>
        </div>
      </CardHeader>
      <div className="px-4 pt-1 pb-3 sm:px-5 print:hidden">
        <Segments className="max-sm:grid max-sm:grid-cols-3" label={t`What to show`} value={view} onChange={setView} options={VIEWS.map((value) => ({ value, label: value === 'all' ? t`All` : KIND_LABEL[value] }))} />
      </div>
      {!days.length ? (
        <Empty icon={CalendarDays} title={t`No entries yet`} />
      ) : (
        <div key={view} className="animate-fade">
          <PhoneTable days={days} totals={totals} view={view} />
          <div className="hidden overflow-x-auto md:block print:block">
            <table className="w-full text-right tabular-nums">
              <thead>
                <tr className="bg-brand-900 text-white">
                  <th scope="col" className="py-2.5 pr-3 pl-5 text-left font-medium">{t`Date`}</th>
                  <th scope="col" className="w-2/5 px-3 py-2.5 text-left font-medium">{t`Details`}</th>
                  {columns.map((column) => <th key={column} scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap last:pr-5">{KIND_LABEL[column]}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {days.map((day) => (
                  <tr key={day.day} className={cn('align-top transition-colors', day.day === today ? 'bg-brand-50/60' : 'hover:bg-sunken')}>
                    <th scope="row" className="py-2.5 pr-3 pl-5 text-left whitespace-nowrap">
                      <span className="block font-semibold text-ink">{formatDay(dayStart(day.day))}</span>
                      <span className="block text-sm font-normal text-muted">{day.day === today ? t`Today` : formatWeekday(dayStart(day.day))}</span>
                    </th>
                    <td className="px-3 py-2.5 text-left">
                      <ul className="space-y-1">
                        {itemsOf(day, view).map((line, index) => (
                          <li key={index} className="flex items-baseline gap-2">
                            <span className={cn('size-2 shrink-0 rounded-full', DOT[line.kind])} title={KIND_LABEL[line.kind]} />
                            <span className="min-w-0 flex-1 wrap-anywhere text-body">{describe(line)}</span>
                            <span className="shrink-0 text-muted">{valueOf(line.kind, line.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    {columns.map((column) => (
                      <td key={column} className={cn('px-3 py-2.5 whitespace-nowrap last:pr-5', strong(column) ? 'font-semibold text-brand-700' : 'text-body')}>
                        {day.totals[column] ? valueOf(column, day.totals[column]) : <span className="font-normal text-muted">–</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand-600 bg-brand-50 font-semibold text-ink">
                  <th scope="row" className="py-3 pr-3 pl-5 text-left">{t`Total`}</th>
                  <td />
                  {columns.map((column) => <td key={column} className="px-3 py-3 whitespace-nowrap last:pr-5">{valueOf(column, totals[column])}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

/** Seven columns do not fit on a phone. There every expense gets its own line, with its category below it. */
function PhoneTable({ days, totals, view }: ReturnType<typeof daysOf> & { view: DaybookView }) {
  const everything = view === 'all';
  const today = dayKey();
  const main = everything ? 'spent' : view;
  return (
    <div role="table" aria-label={t`Daily accounts`} className="tabular-nums md:hidden print:hidden">
      <div role="row" className="flex bg-brand-900 px-4 py-2 text-[15px] font-medium text-white">
        <span role="columnheader" className="w-16 shrink-0">{t`Date`}</span>
        <span role="columnheader" className="flex-1 pl-3">{t`Details`}</span>
        <span role="columnheader">{view === 'Meals' ? t`Meals` : t`Taka`}</span>
      </div>
      <div role="rowgroup" className="divide-y divide-line">
        {days.map((day) => {
          const items = itemsOf(day, view);
          const meals = everything && day.totals.Meals > 0 && t`${num(day.totals.Meals, 1)} meals`;
          const several = items.filter((line) => !everything || line.kind !== 'Deposit').length > 1;
          return (
            <div key={day.day} role="row" className={cn('flex px-4 py-2.5', day.day === today && 'bg-brand-50/60')}>
              <div role="rowheader" className="w-16 shrink-0 border-r border-line">
                <span className="block leading-6 font-semibold whitespace-nowrap text-ink">{formatDay(dayStart(day.day))}</span>
                <span className="block text-sm leading-5 text-muted">{day.day === today ? t`Today` : formatWeekday(dayStart(day.day))}</span>
              </div>
              <div role="cell" className={cn('min-w-0 flex-1 pl-3', !items.length && 'self-center')}>
                <ul className="space-y-2">
                  {items.map((line, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="min-w-0 flex-1">
                        <span className="block leading-6 wrap-anywhere text-ink">{everything && line.kind === 'Deposit' ? line.people.map((name) => t(name)).join(', ') : describe(line)}</span>
                        {everything && (
                          <span className="flex items-center gap-1.5 text-sm leading-5 text-muted">
                            <span className={cn('size-2 rounded-full', DOT[line.kind])} aria-hidden />{KIND_LABEL[line.kind]}
                          </span>
                        )}
                      </span>
                      <span className={cn('shrink-0 leading-6', everything && line.kind === 'Deposit' ? 'text-muted' : 'font-semibold text-ink')}>
                        {everything && line.kind === 'Deposit' && '+'}{valueOf(line.kind, line.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
                {(meals || several) && (
                  <p className={cn('flex justify-between gap-3 text-sm text-muted', items.length > 0 && 'mt-2')}>
                    <span>{meals}</span>
                    {several && <span>{t`Total`} <b className="font-semibold text-brand-700">{valueOf(main, day.totals[main])}</b></span>}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div role="row" className="border-t-2 border-brand-600 bg-brand-50 px-4 py-3">
        <p className="flex items-baseline justify-between gap-3 font-semibold text-ink">
          <span>{everything ? t`Total cost` : t`Total`}</span>
          <span className="text-xl">{valueOf(main, totals[main])}</span>
        </p>
        {everything && (
          <dl className="mt-2 space-y-1 border-t border-line pt-2">
            {columnsOf(view).filter((column) => column !== 'spent').map((column) => (
              <div key={column} className="flex justify-between gap-3 text-[15px]"><dt className="text-muted">{KIND_LABEL[column]}</dt><dd className="font-medium text-ink">{valueOf(column, totals[column])}</dd></div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
