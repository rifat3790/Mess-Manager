'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Crown, Megaphone, ShoppingBasket, TriangleAlert, UtensilsCrossed, Vote, Wallet, WalletCards } from 'lucide-react';
import { acknowledgeNotice } from '@/app/actions/boardActions';
import { AccountsTable } from '@/components/AccountsTable';
import { BarChart, ChartCard, COLORS } from '@/components/Charts';
import { MealCalendar } from '@/components/MealCalendar';
import { MemberCards } from '@/components/MemberCards';
import { SettleCard } from '@/components/SettleCard';
import { StatStrip } from '@/components/StatStrip';
import { Button, Card, CardHeader, Empty, LoadError, Notice, PageHeader, PageSkeleton, Progress, SearchInput, Segments } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { instant, useAct, useData } from '@/lib/data';
import { dayKey, dayStart, formatDate, formatDay, formatLongDay } from '@/lib/dates';
import { can, isManager, money, num } from '@/lib/format';
import { daysLeft, subscriptionState } from '@/lib/subscription';
import type { Home } from '@/lib/types';
import { Activity, OpenPolls } from './Activity';
import { BazaarCard } from './BazaarCard';
import { Calculator, Contacts } from './Extras';
import { MealPlanner, MealRequests } from './MealPlanner';
import { MenuCard } from './MenuCard';
import { BalanceCard, CostBreakdown } from './MyAccount';
import { t } from '@/lib/i18n';

const DAY_MS = 86_400_000;
const linkButton = 'inline-flex h-9 items-center rounded-control bg-surface px-3 text-sm font-medium text-ink shadow-sm transition hover:bg-sunken active:scale-[0.97]';

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: 'numeric', hourCycle: 'h23' }).format());
  if (hour < 5 || hour >= 20) return t`Good night`;
  if (hour < 12) return t`Good morning`;
  if (hour < 17) return t`Good afternoon`;
  return t`Good evening`;
}

export function Dashboard() {
  const me = useMe();
  const { data, error, mutate } = useData('home', 30_000);
  const { act, busy } = useAct();

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const { report } = data;
  const mine = report?.members.find((member) => member._id === me._id);
  const daysIn = report ? Math.max(1, Math.floor((dayStart(dayKey()).getTime() - dayStart(dayKey(report.stats.startDate)).getTime()) / DAY_MS) + 1) : 1;
  const ending = subscriptionState(me.mess?.subscriptionExpiresAt) === 'ending';
  const notice = data.notices.find((item) => !item.acknowledgedBy.some((person) => person._id === me._id));

  return (
    <>
      <PageHeader title={`${greeting()}, ${me.name}`} hint={formatLongDay(new Date())}>{me.mess?.subscribed && report && <QuickActions />}</PageHeader>

      <div className="space-y-4">
        {!me.mess?.subscribed && (
          <Notice tone="gold" icon={Crown} title={t`No active subscription`} action={<Link href="/subscription" className={linkButton}>{t`See plans`}</Link>}>
            {t`You can see the accounts, but not add or change anything.`}
          </Notice>
        )}
        {me.mess?.subscribed && ending && (
          <Notice tone="gold" icon={Crown} title={t`Subscription ends in ${num(daysLeft(me.mess.subscriptionExpiresAt))} days`} action={<Link href="/subscription" className={linkButton}>{t`Renew`}</Link>}>
            {t`Valid until ${formatDate(me.mess.subscriptionExpiresAt!)}. New days are added on top.`}
          </Notice>
        )}
        {mine && Math.round(mine.balance) < 0 && (
          <Notice tone="danger" icon={TriangleAlert} title={t`Your balance is negative`}>
            {t`Deposit soon to keep the mess running.`}
          </Notice>
        )}
        {notice && (
          <Notice
            tone="info" icon={Megaphone} title={notice.title}
            action={<Button size="sm" variant="secondary" busy={busy === 'read'} onClick={() => act('read', () => acknowledgeNotice(notice._id), undefined, instant('home', (home) => ({ ...home, notices: home.notices.map((item) => (item._id === notice._id ? { ...item, acknowledgedBy: [...item.acknowledgedBy, me] } : item)) })))}>{t`Mark as read`}</Button>}
          >
            <p className="line-clamp-2 whitespace-pre-line">{notice.content}</p>
          </Notice>
        )}

        {!report ? (
          <Card>
            <Empty icon={CalendarPlus} title={t`There is no active month`}>
              {isManager(me) ? (
                <Link href="/month/manage" className="font-medium text-brand-700 hover:underline">{t`Start a new month`}</Link>
              ) : (
                t`The accounts will appear here when the manager starts a month.`
              )}
            </Empty>
          </Card>
        ) : (
          <Active data={data} report={report} daysIn={daysIn} />
        )}
      </div>
    </>
  );
}

function QuickActions() {
  const me = useMe();
  const actions = [
    { show: can(me, 'canManageMeals'), href: '/meal', label: t`Add meals`, icon: UtensilsCrossed },
    { show: can(me, 'canManageExpenses'), href: '/expense', label: t`Add expense`, icon: WalletCards },
    { show: can(me, 'canManageDeposits'), href: '/deposit', label: t`Add deposit`, icon: Wallet },
    { show: me.role === 'Member', href: '/bazaar', label: t`Ask for a date`, icon: ShoppingBasket },
    { show: true, href: '/polls', label: t`Start a poll`, icon: Vote },
  ].filter((action) => action.show);
  return (
    <div className="no-scrollbar -mx-4 flex max-w-[100vw] gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {actions.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="lift flex h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-surface px-4 text-[15px] font-medium text-ink">
          <Icon className="size-4 text-brand-700" aria-hidden /> {label}
        </Link>
      ))}
    </div>
  );
}

function Active({ data, report, daysIn }: { data: Home; report: NonNullable<Home['report']>; daysIn: number }) {
  const me = useMe();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const { stats, members } = report;
  const mine = members.find((member) => member._id === me._id);
  const spent = stats.totalDeposit > 0 ? (stats.totalExpense / stats.totalDeposit) * 100 : stats.totalExpense > 0 ? 100 : 0;
  const shown = members.filter((member) => member.name.toLowerCase().includes(search.trim().toLowerCase()));
  const history = isManager(me) || me.mess?.visibleTabs.history !== false;
  const points = data.days.map((day) => ({ key: day.day, label: formatDay(dayStart(day.day)), title: formatLongDay(dayStart(day.day)), values: [day.spent] }));

  return (
    <>
      <div className="grid gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr]">
        {mine && (
          <>
            <div className="grid md:col-span-2 xl:col-span-1"><BalanceCard mine={mine} stats={stats} daysIn={daysIn} /></div>
            <CostBreakdown mine={mine} stats={stats} />
          </>
        )}
        <MealPlanner meals={data.myMeals} direct={can(me, 'canManageMeals')} cutoff={me.mess?.mealCutoff ?? ''} />
      </div>

      <MealRequests requests={data.mealRequests} />

      <div className="grid gap-4 *:min-w-0 xl:grid-cols-[2.2fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card order={3}>
            <CardHeader title={t`The whole mess`} hint={stats.monthName}>
              <div className="w-full sm:w-64">
                <p className="mb-1 text-sm text-muted">{t`${num(spent)}% of deposits spent`}</p>
                <Progress value={spent} tone={spent > 90 ? 'danger' : spent > 70 ? 'gold' : 'brand'} />
              </div>
            </CardHeader>
            <div className="mt-1 border-t border-line"><StatStrip stats={stats} /></div>
          </Card>
          <ChartCard
            order={4} className="flex-1" title={t`Spending day by day`} hint={t`${money(stats.totalExpense / daysIn)} a day on average`}
            series={[{ label: t`Spent`, color: COLORS[0] }]} points={points} format={money}
            action={history && <Link href="/insights" className="py-2 text-[15px] font-medium text-brand-700 hover:underline">{t`Full analysis`}</Link>}
          >
            <BarChart series={[{ label: t`Spent`, color: COLORS[0] }]} points={points} format={money} height="clamp(12rem, 17vw, 19.5rem)" />
          </ChartCard>
        </div>
        <div className="grid content-start gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-1">
          <MenuCard info={data.menu} canEdit={can(me, 'canManageMeals')} />
          <MealCalendar days={data.days} order={5} />
        </div>
      </div>

      <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-4">
          <OpenPolls count={data.openPolls} />
          <BazaarCard schedules={data.schedules} checklist={data.checklist} meId={me._id} canManage={can(me, 'canManageBazaar')} />
          <Contacts contacts={data.contacts} canEdit={can(me, 'canManageDeposits')} />
        </div>
        <Activity entries={data.activity} ledger={isManager(me) || me.mess?.visibleTabs.ledger !== false} />
        <div className="grid gap-4 *:min-w-0 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
          {mine && <Calculator mine={mine} stats={stats} daysLeft={Math.max(0, 30 - daysIn)} />}
          <SettleCard report={report} meId={me._id} order={7} />
        </div>
      </div>

      <section className="pt-2">
        <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl">{t`Everyone's account (${num(members.length)})`}</h2>
          <div className="flex w-full gap-2 sm:w-auto">
            <SearchInput placeholder={t`Search members`} value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 sm:w-60" />
            <Segments label={t`View`} value={view} onChange={setView} options={[{ value: 'cards', label: t`Cards` }, { value: 'table', label: t`Table` }]} />
          </div>
        </header>
        {view === 'cards' ? <MemberCards members={shown} highlight={me._id} /> : <Card className="animate-enter overflow-hidden pt-1"><AccountsTable members={shown} highlight={me._id} /></Card>}
      </section>
    </>
  );
}
