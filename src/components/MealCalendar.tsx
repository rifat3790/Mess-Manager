'use client';

import { Card, CardHeader } from '@/components/ui';
import { dayStart, formatLongDay, formatWeekday } from '@/lib/dates';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import type { DayStat } from '@/lib/types';

const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** The user's own meals, one square a day. A stronger colour means more meals. */
export function MealCalendar({ days, order }: { days: DayStat[]; order?: number }) {
  const total = days.reduce((sum, day) => sum + day.mine, 0);
  const most = Math.max(1, ...days.map((day) => day.mine));
  return (
    <Card order={order}>
      <CardHeader title={t`My meal calendar`} hint={t`${num(total, 1)} meals on ${num(days.filter((day) => day.mine > 0).length)} days`} />
      <div className="grid grid-cols-7 gap-1.5 px-4 pb-4 text-center sm:px-5">
        {Array.from({ length: 7 }, (_, index) => <span key={index} className="text-xs text-muted">{formatWeekday(new Date(Date.UTC(2026, 1, 1 + index, 6)))}</span>)}
        {days.length > 0 && Array.from({ length: weekday(days[0].day) }, (_, index) => <span key={`gap${index}`} />)}
        {days.map((day) => {
          const strength = day.mine > 0 ? 25 + (day.mine / most) * 75 : 0;
          return (
            <div
              key={day.day} title={`${formatLongDay(dayStart(day.day))}: ${num(day.mine, 1)}`}
              style={strength ? { background: `color-mix(in oklab, var(--color-chart-1) ${strength}%, var(--color-surface))` } : undefined}
              className={`flex h-12 flex-col items-center justify-center rounded-[8px] leading-tight ${strength > 60 ? 'text-white' : 'text-ink'} ${strength ? '' : 'bg-sunken'}`}
            >
              <span className="text-xs opacity-75">{num(Number(day.day.slice(8)))}</span>
              <span className="text-sm font-semibold">{day.mine > 0 ? num(day.mine, 1) : ''}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
