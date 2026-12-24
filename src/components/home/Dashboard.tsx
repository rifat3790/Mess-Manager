'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, Crown, Megaphone, TriangleAlert } from 'lucide-react';
import { acknowledgeNotice } from '@/app/actions/boardActions';
import { AccountsTable } from '@/components/AccountsTable';
import { StatStrip } from '@/components/StatStrip';
import { Button, Card, CardHeader, Empty, LoadError, Notice, PageHeader, PageSkeleton, Progress, SearchInput } from '@/components/ui';
import { useMe } from '@/context/AuthContext';
import { useAct, useData } from '@/lib/data';
import { dayKey, dayStart, formatLongDay } from '@/lib/dates';
import { bn, can, isManager } from '@/lib/format';
import type { Home } from '@/lib/types';
import { BazaarCard } from './BazaarCard';
import { Calculator, Contacts, Standings } from './Extras';
import { MealPlanner, MealRequests } from './MealPlanner';
import { MenuCard } from './MenuCard';
import { BalanceCard, CostBreakdown } from './MyAccount';

const DAY_MS = 86_400_000;
const linkButton = 'inline-flex h-9 items-center rounded-control bg-surface px-3 text-sm font-medium text-ink shadow-sm transition hover:bg-sunken active:scale-[0.97]';

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: 'numeric', hourCycle: 'h23' }).format());
  if (hour < 5 || hour >= 20) return 'শুভ রাত্রি';
  if (hour < 12) return 'শুভ সকাল';
  if (hour < 17) return 'শুভ অপরাহ্ন';
  return 'শুভ সন্ধ্যা';
}

export function Dashboard() {
  const me = useMe();
  const { data, error, mutate } = useData('home', 30_000);
  const { act, busy } = useAct();

  if (!data) return error ? <LoadError message={error.message} onRetry={() => mutate()} /> : <PageSkeleton />;

  const { report } = data;
  const mine = report?.members.find((member) => member._id === me._id);
  const daysIn = report ? Math.max(1, Math.floor((dayStart(dayKey()).getTime() - dayStart(dayKey(report.stats.startDate)).getTime()) / DAY_MS) + 1) : 1;
  const notice = data.notices.find((item) => !item.acknowledgedBy.some((person) => person._id === me._id));

  return (
    <>
      <PageHeader title={`${greeting()}, ${me.name}`} hint={formatLongDay(new Date())} />

      <div className="space-y-4">
        {!me.mess?.subscribed && (
          <Notice tone="gold" icon={Crown} title="সাবস্ক্রিপশন সচল নেই" action={<Link href="/subscription" className={linkButton}>প্ল্যান দেখুন</Link>}>
            হিসাব দেখা যাবে, কিন্তু নতুন কিছু যোগ বা বদল করা যাবে না।
          </Notice>
        )}
        {mine && Math.round(mine.balance) < 0 && (
          <Notice tone="danger" icon={TriangleAlert} title="আপনার ব্যালেন্স মাইনাসে">
            মেসের বাজার চালু রাখতে দ্রুত টাকা জমা দিন।
          </Notice>
        )}
        {notice && (
          <Notice
            tone="info" icon={Megaphone} title={notice.title}
            action={<Button size="sm" variant="secondary" busy={busy === 'read'} onClick={() => act('read', () => acknowledgeNotice(notice._id))}>পড়েছি</Button>}
          >
            <p className="line-clamp-2 whitespace-pre-line">{notice.content}</p>
          </Notice>
        )}

        {!report ? (
          <Card>
            <Empty icon={CalendarPlus} title="কোনো চলমান মাস নেই">
              {isManager(me) ? (
                <Link href="/month/manage" className="font-medium text-brand-700 hover:underline">নতুন মাস শুরু করুন</Link>
              ) : (
                'ম্যানেজার নতুন মাস শুরু করলে এখানে হিসাব দেখা যাবে।'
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

function Active({ data, report, daysIn }: { data: Home; report: NonNullable<Home['report']>; daysIn: number }) {
  const me = useMe();
  const [search, setSearch] = useState('');
  const { stats, members } = report;
  const mine = members.find((member) => member._id === me._id);
  const spent = stats.totalDeposit > 0 ? (stats.totalExpense / stats.totalDeposit) * 100 : stats.totalExpense > 0 ? 100 : 0;
  const shown = members.filter((member) => member.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      {mine && (
        <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1.2fr_1fr]">
          <BalanceCard mine={mine} stats={stats} daysIn={daysIn} />
          <CostBreakdown mine={mine} stats={stats} />
        </div>
      )}

      <MealRequests requests={data.mealRequests} />

      <div className="grid gap-4 *:min-w-0 md:grid-cols-2">
        <MealPlanner meals={data.myMeals} direct={can(me, 'canManageMeals')} />
        <MenuCard info={data.menu} canEdit={can(me, 'canManageMeals')} />
      </div>

      <Card order={5}>
        <CardHeader title="পুরো মেসের হিসাব" hint={stats.monthName}>
          <div className="w-full sm:w-64">
            <p className="mb-1 text-sm text-muted">জমার {bn(spent)}% খরচ হয়েছে</p>
            <Progress value={spent} tone={spent > 90 ? 'danger' : spent > 70 ? 'gold' : 'brand'} />
          </div>
        </CardHeader>
        <div className="mt-1 border-t border-line"><StatStrip stats={stats} /></div>
      </Card>

      <div className="grid items-start gap-4 *:min-w-0 md:grid-cols-2">
        <div className="space-y-4">
          <BazaarCard schedules={data.schedules} checklist={data.checklist} meId={me._id} canManage={can(me, 'canManageBazaar')} />
          <Contacts contacts={data.contacts} canEdit={can(me, 'canManageDeposits')} />
        </div>
        <div className="space-y-4">
          {mine && <Calculator mine={mine} stats={stats} daysLeft={Math.max(0, 30 - daysIn)} />}
          <Standings members={members} />
        </div>
      </div>

      <Card order={9} className="overflow-hidden">
        <CardHeader title={`সবার হিসাব (${bn(members.length)})`}>
          <SearchInput placeholder="সদস্য খুঁজুন" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-60" />
        </CardHeader>
        <AccountsTable members={shown} highlight={me._id} />
      </Card>
    </>
  );
}
