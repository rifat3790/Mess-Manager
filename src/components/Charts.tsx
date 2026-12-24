'use client';

import { type PointerEvent, type ReactNode, useState } from 'react';
import { ChartNoAxesColumn, Table2 } from 'lucide-react';
import { Card, CardHeader, Count, IconButton } from '@/components/ui';
import { num } from '@/lib/format';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export interface Series { label: string; color: string }
export interface Point { key: string; label: string; title?: string; values: number[] }
type Format = (value: number) => string;

export const COLORS = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)'];

/** Round steps for the scale: 1, 2 or 5 times a power of ten. */
function scale(max: number) {
  if (max <= 0) return { top: 1, ticks: [0] };
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const top = Math.ceil(max / step) * step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step) };
}
const compact = (value: number) => (value >= 10_000 ? `${num(value / 1000, 1)}K` : num(value, 1));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {series.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5"><Swatch color={item.color} />{item.label}</li>
      ))}
    </ul>
  );
}
const Swatch = ({ color }: { color: string }) => <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden />;

/** A card with a chart that can also be read as a table. */
export function ChartCard({ title, hint, order, series, points, format, children, className, action }: {
  title: string; hint?: ReactNode; order?: number; series: Series[]; points: Point[]; format: Format; children: ReactNode; className?: string; action?: ReactNode;
}) {
  const [table, setTable] = useState(false);
  return (
    <Card order={order} className={cn('flex flex-col', className)}>
      <CardHeader title={title} hint={hint}>
        <div className="flex items-center gap-1">
          {action}
          <IconButton icon={table ? ChartNoAxesColumn : Table2} label={table ? t`Show chart` : t`Show table`} onClick={() => setTable(!table)} />
        </div>
      </CardHeader>
      <div className="flex-1 px-4 pb-4 sm:px-5">
        {table ? (
          <div className="max-h-64 animate-fade overflow-auto">
            <table className="w-full text-right text-[15px]">
              <thead className="sticky top-0 bg-surface text-sm text-muted">
                <tr><th className="py-1.5 text-left font-medium" />{series.map((item) => <th key={item.label} className="py-1.5 pl-4 font-medium">{item.label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {points.map((point) => (
                  <tr key={point.key}><td className="py-1.5 text-left">{point.title ?? point.label}</td>{point.values.map((value, index) => <td key={index} className="pl-4 text-ink tabular-nums">{format(value)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <Legend series={series} />
            {children}
          </>
        )}
      </div>
    </Card>
  );
}

function Tip({ point, series, format, at }: { point: Point; series: Series[]; format: Format; at: number }) {
  return (
    <div
      role="status" style={{ left: `${at * 100}%`, transform: `translateX(${-at * 100}%)` }}
      className="pointer-events-none absolute -top-1 z-10 rounded-control border border-line bg-surface px-3 py-2 text-sm whitespace-nowrap shadow-float"
    >
      <p className="mb-0.5 font-medium text-ink">{point.title ?? point.label}</p>
      {series.map((item, index) => (
        <p key={item.label} className="flex items-center gap-2">
          <Swatch color={item.color} /><span>{item.label}</span><b className="ml-auto pl-3 font-semibold text-ink tabular-nums">{format(point.values[index])}</b>
        </p>
      ))}
    </div>
  );
}

/** Grid, scale, day labels and the pointer. Bars and lines share it. */
function Plot({ points, series, format, height, top, ticks, children }: {
  points: Point[]; series: Series[]; format: Format; height: number | string; top: number; ticks: number[]; children: (active: number | null) => ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setActive(Math.min(points.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * points.length))));
  };
  // As many labels as fit without touching. Phones show every second one of them.
  const every = Math.max(1, Math.ceil(points.length / 7));
  const labelAt = (index: number) => (points.length - 1 - index) / every;
  return (
    <div className="mt-6 flex gap-2.5">
      <div className="relative w-9 shrink-0 text-right text-xs text-muted tabular-nums" style={{ height }} aria-hidden>
        {ticks.map((tick) => <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>{compact(tick)}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative touch-pan-y" style={{ height }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)}>
          {ticks.map((tick) => <span key={tick} className="absolute inset-x-0 h-px bg-line" style={{ bottom: `${(tick / top) * 100}%` }} aria-hidden />)}
          {children(active)}
          {active !== null && points[active] && <Tip point={points[active]} series={series} format={format} at={(active + 0.5) / points.length} />}
        </div>
        <div className="mt-1.5 flex text-xs text-muted" aria-hidden>
          {points.map((point, index) => (
            <span key={point.key} className="relative h-4 min-w-0 flex-1">
              {Number.isInteger(labelAt(index)) && <span className={cn('absolute left-1/2 -translate-x-1/2 whitespace-nowrap', labelAt(index) % 2 === 1 && 'max-sm:hidden')}>{point.label}</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BarChart({ points, series, format, height = 176 }: { points: Point[]; series: Series[]; format: Format; height?: number | string }) {
  const { top, ticks } = scale(Math.max(0, ...points.map((point) => sum(point.values))));
  return (
    <Plot {...{ points, series, format, height, top, ticks }}>
      {(active) => (
        <div className="absolute inset-0 flex">
          {points.map((point, index) => (
            <div key={point.key} className={cn('flex min-w-0 flex-1 items-end justify-center transition-opacity duration-150', active !== null && active !== index && 'opacity-45')}>
              <div className="grow-y flex w-[68%] max-w-6 flex-col-reverse gap-[2px]" style={{ height: `${(sum(point.values) / top) * 100}%`, animationDelay: `${index * 14}ms` }}>
                {point.values.map((value, part) => value > 0 && (
                  <span key={part} className="w-full last:rounded-t" style={{ flexGrow: value, flexBasis: 0, background: series[part].color }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Plot>
  );
}

export function LineChart({ points, series, format, height = 176 }: { points: Point[]; series: Series[]; format: Format; height?: number | string }) {
  const { top, ticks } = scale(Math.max(0, ...points.flatMap((point) => point.values)));
  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const y = (value: number) => 100 - (value / top) * 100;
  return (
    <Plot {...{ points, series, format, height, top, ticks }}>
      {(active) => (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {series.map((item, part) => {
              const line = points.map((point, index) => `${index ? 'L' : 'M'}${x(index)} ${y(point.values[part])}`).join('');
              return (
                <g key={item.label}>
                  {series.length === 1 && <path d={`${line}L${x(points.length - 1)} 100L${x(0)} 100Z`} fill={item.color} opacity="0.1" className="animate-fade" />}
                  <path d={line} pathLength={1} fill="none" stroke={item.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
          {active !== null && points[active] && (
            <>
              <span className="absolute inset-y-0 w-px bg-edge" style={{ left: `${x(active)}%` }} aria-hidden />
              {series.map((item, part) => (
                <span key={item.label} aria-hidden className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface" style={{ left: `${x(active)}%`, top: `${y(points[active].values[part])}%`, background: item.color }} />
              ))}
            </>
          )}
        </>
      )}
    </Plot>
  );
}

/** Names with bars, longest first. */
export function RankBars({ rows, format }: { rows: { key: string; label: string; value: number; note?: string }[]; format: Format }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="space-y-3">
      {rows.map((row, index) => (
        <li key={row.key}>
          <p className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate text-ink">{row.label}{row.note && <span className="ml-2 text-sm text-muted">{row.note}</span>}</span>
            <span className="shrink-0 font-semibold text-ink tabular-nums">{format(row.value)}</span>
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-track">
            <div className="grow-x h-full rounded-full bg-chart-1" style={{ width: `${Math.max(0, row.value / top) * 100}%`, animationDelay: `${index * 60}ms` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const RADIUS = 42;
const LENGTH = 2 * Math.PI * RADIUS;

export function Donut({ parts, format, label }: { parts: { label: string; value: number }[]; format: Format; label: string }) {
  const total = sum(parts.map((part) => part.value));
  const rows = parts.map((part, index) => ({
    ...part,
    color: COLORS[index],
    share: total > 0 ? part.value / total : 0,
    before: total > 0 ? sum(parts.slice(0, index).map((item) => item.value)) / total : 0,
  }));
  return (
    <div className="flex flex-1 flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--color-track)" strokeWidth="11" />
          {rows.map((part) => (
            <circle
              key={part.label} cx="50" cy="50" r={RADIUS} fill="none" stroke={part.color} strokeWidth="11"
              strokeDasharray={`${Math.max(0, part.share * LENGTH - (part.share < 1 ? 1.5 : 0))} ${LENGTH}`}
              strokeDashoffset={-part.before * LENGTH} opacity={part.share > 0 ? 1 : 0}
              className="transition-[stroke-dasharray,stroke-dashoffset] duration-700 ease-out-soft"
            />
          ))}
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm text-muted">{label}</span>
          <span className="text-lg leading-tight font-semibold text-ink"><Count value={total} format={format} /></span>
        </p>
      </div>
      <dl className="min-w-44 flex-1 space-y-2.5">
        {rows.map((part) => (
          <div key={part.label} className="flex items-center gap-2.5">
            <Swatch color={part.color} />
            <dt className="flex-1">{part.label} <span className="text-sm text-muted">{num(part.share * 100)}%</span></dt>
            <dd className="font-semibold text-ink tabular-nums">{format(part.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
