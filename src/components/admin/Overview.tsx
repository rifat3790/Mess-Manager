'use client';

import Link from 'next/link';
import { ArrowRight, CalendarClock, CircleCheck, type LucideIcon, MoonStar, ReceiptText, UserRoundX } from 'lucide-react';
import { BarChart, ChartCard, COLORS } from '@/components/Charts';
import { Avatar, Card, CardHeader, Count, Empty, LoadError, PageHeader, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useData } from '@/lib/data';
import { dayStart, formatAgo, formatDate, formatDay, formatLongDay } from '@/lib/dates';
import { money, num } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import { daysLeft, SOON_DAYS, subscriptionState } from '@/lib/subscription';
import type { AdminData, AdminMess } from '@/lib/types';
import { count, daysSince, Kpis } from './shared';

const isActive = (mess: AdminMess) => daysLeft(mess.subscriptionExpiresAt) > 0;

export default function Overview() {
  const me = useMe();
  const { data, error, mutate } = useData('admin', 20_000);
  const { data: insights } = useData('adminInsights', 60_000);
  const { data: logs } = useData('adminLogs');
  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const month = insights?.months.at(-1);
  const series = [{ label: t`Meals`, color: COLORS[0] }];
  const points = (insights?.days ?? []).map((day) => ({ key: day.day, label: formatDay(dayStart(day.day)), title: formatLongDay(dayStart(day.day)), values: [day.meals] }));

  return (
    <>
      <PageHeader title={t`Hello, ${me.name}`} hint={formatLongDay(new Date())} />
      <div className="space-y-4">
        <div className="grid gap-4 *:min-w-0 xl:grid-cols-[1fr_1.6fr]">
          <Card order={0} className="relative flex flex-col justify-between gap-6 overflow-hidden border-brand-900 bg-brand-900 p-5 text-white sm:p-6">
            <div className="aurora" aria-hidden />
            <div className="relative">
              <p className="text-white/75">{t`Subscription income`}</p>
              <p className="text-4xl font-semibold tabular-nums sm:text-5xl"><Count value={insights?.totals.revenue ?? 0} format={money} /></p>
            </div>
            <p className="relative text-[15px] text-white/85">{t`${money(month?.revenue ?? 0)} this month from ${num(month?.payments ?? 0)} payments`}</p>
          </Card>
          <Kpis
            className="md:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4"
            items={[
              { label: t`Messes`, value: data.messes.length, format: count, note: t`${num(month?.messes ?? 0)} new this month` },
              { label: t`Subscribed`, value: data.messes.filter(isActive).length, format: count, note: t`of ${num(data.messes.length)} messes` },
              { label: t`Users`, value: data.users.length, format: count, note: t`${num(month?.users ?? 0)} new this month` },
              { label: t`Messages`, value: insights?.totals.messages ?? 0, format: count, note: t`in the chats` },
            ]}
          />
        </div>
        <div className="grid gap-4 *:min-w-0 xl:grid-cols-[1.6fr_1fr]">
          <ChartCard order={3} title={t`Meals in all messes`} hint={t`Last 30 days`} series={series} points={points} format={(value) => num(value, 1)}>
            {points.length > 0 && <BarChart series={series} points={points} format={(value) => num(value, 1)} height={220} />}
          </ChartCard>
          <Attention data={data} />
        </div>
        <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-2">
          <Card order={5}>
            <CardHeader title={t`Newest users`}><More href="/admin/users" /></CardHeader>
            <ul className="divide-y divide-line">
              {data.users.slice(0, 6).map((user) => (
                <li key={user._id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <Avatar name={user.name} photo={user.photoURL} className="size-9" />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{user.name}</p><p className="truncate text-sm text-muted">{user.messName ?? t`No mess`}</p></div>
                  <span className="shrink-0 text-sm text-muted">{formatAgo(user.createdAt)}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card order={6}>
            <CardHeader title={t`Latest admin actions`}><More href="/admin/activity" /></CardHeader>
            {logs?.length === 0 && <Empty icon={CircleCheck} title={t`Nothing here yet`} />}
            <ul className="divide-y divide-line">
              {logs?.slice(0, 6).map((row) => (
                <li key={row._id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                  <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{translate(row.action)}</p><p className="truncate text-sm text-muted">{row.detail || row.actorName}</p></div>
                  <span className="shrink-0 text-sm text-muted">{formatAgo(row.createdAt)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

const More = ({ href }: { href: string }) => <Link href={href} className="py-2 text-[15px] font-medium text-brand-700 hover:underline">{t`See all`}</Link>;

/** What the admin should look at today. */
function Attention({ data }: { data: AdminData }) {
  const pending = data.requests.filter((request) => request.status === 'Pending');
  const soon = data.messes.filter((mess) => subscriptionState(mess.subscriptionExpiresAt) === 'ending');
  const quiet = data.messes.filter((mess) => isActive(mess) && (!mess.lastMeal || daysSince(mess.lastMeal) > SOON_DAYS));
  const alone = data.users.filter((user) => user.role === 'Pending' && !user.messName);
  const names = (rows: { name: string }[]) => rows.slice(0, 3).map((row) => row.name).join(', ');
  const rows: { icon: LucideIcon; href: string; title: string; note: string; show: boolean }[] = [
    { icon: ReceiptText, href: '/admin/payments', title: t`${num(pending.length)} payments to check`, note: pending[0] ? t`Newest: ${money(pending[0].amount)}, ${formatAgo(pending[0].createdAt)}` : '', show: pending.length > 0 },
    { icon: CalendarClock, href: '/admin/subscriptions', title: t`${num(soon.length)} subscriptions ending within a week`, note: soon.length === 1 ? `${soon[0].name}, ${formatDate(soon[0].subscriptionExpiresAt!)}` : names(soon), show: soon.length > 0 },
    { icon: MoonStar, href: '/admin/messes', title: t`${num(quiet.length)} messes without meals for a week`, note: names(quiet), show: quiet.length > 0 },
    { icon: UserRoundX, href: '/admin/users', title: t`${num(alone.length)} users without a mess`, note: names(alone), show: alone.length > 0 },
  ].filter((row) => row.show);
  return (
    <Card order={4}>
      <CardHeader title={t`Needs your attention`} />
      {rows.length === 0 && <Empty icon={CircleCheck} title={t`All clear`}>{t`No payments are waiting and every mess is active.`}</Empty>}
      <ul className="divide-y divide-line">
        {rows.map(({ icon: Icon, href, title, note }) => (
          <li key={title}>
            <Link href={href} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunken sm:px-5">
              <Icon className="size-5 shrink-0 text-gold-700" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block font-medium text-ink">{title}</span><span className="block truncate text-sm text-muted">{note}</span></span>
              <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
