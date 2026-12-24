import { num, money, signedMoney } from './format';
import { BOTTOM, createPdf, MARGIN, WIDTH } from './pdf';
import type { MemberStat, MonthReport } from './types';
import { t } from '@/lib/i18n';

const ROW = 9;

const COLUMNS: { label: string; right: number; value: (member: MemberStat) => string }[] = [
  { get label() { return t`Meals`; }, right: 76, value: (m) => num(m.totalMeal, 1) },
  { get label() { return t`Meal cost`; }, right: 97, value: (m) => money(m.mealCost) },
  { get label() { return t`Shared`; }, right: 115, value: (m) => money(m.jointCost) },
  { get label() { return t`Personal`; }, right: 135, value: (m) => money(m.singleCost) },
  { get label() { return t`Total cost`; }, right: 156, value: (m) => money(m.totalCost) },
  { get label() { return t`Deposits`; }, right: 175, value: (m) => money(m.deposit) },
  { get label() { return t`Balance`; }, right: 194, value: (m) => signedMoney(m.balance) },
];

type Page = Awaited<ReturnType<typeof createPdf>>;

/** Meal rate, money in hand, and what everyone ate, paid and is owed. */
export function drawAccounts(page: Page, { stats, members: present, former }: MonthReport) {
  const members = former ? [...present, { ...former, name: t`Former members` }] : present;
  const { text, box } = page;
  const header = () => {
    box(MARGIN, page.y, WIDTH - MARGIN * 2, 8, '#0e6b4f');
    text(t`Member`, MARGIN + 3, page.y + 5.3, 3.3, '#ffffff', 600);
    for (const column of COLUMNS) text(column.label, column.right, page.y + 5.3, 3.3, '#ffffff', 600, 'right');
    page.y += 8;
  };

  page.summary([
    [t`Meal rate`, money(stats.mealRate, 2)],
    [t`Total meals`, num(stats.totalMeals, 1)],
    [t`Total deposit`, money(stats.totalDeposit)],
    [t`Total cost`, money(stats.totalExpense)],
    [t`In hand`, money(stats.balance)],
  ]);
  header();

  members.forEach((member, index) => {
    if (page.y + ROW > BOTTOM) {
      page.next();
      header();
    }
    const { y } = page;
    if (index % 2) box(MARGIN, y, WIDTH - MARGIN * 2, ROW, '#f3f8f6');
    text(member.name, MARGIN + 3, y + 5.9, 3.7, '#12211c', 500, 'left', 46);
    for (const column of COLUMNS) {
      const last = column === COLUMNS[COLUMNS.length - 1];
      const color = !last ? '#40524b' : Math.round(member.balance) < 0 ? '#a52c20' : '#0a553f';
      text(column.value(member), column.right, y + 5.9, 3.5, color, last ? 600 : 400, 'right');
    }
    page.y += ROW;
    box(MARGIN, page.y - 0.1, WIDTH - MARGIN * 2, 0.2, '#e2e8e5');
  });

  if (page.y + ROW > BOTTOM) {
    page.next();
    header();
  }
  const sum = (key: 'totalMeal' | 'mealCost' | 'jointCost' | 'singleCost' | 'totalCost' | 'deposit' | 'balance') => members.reduce((total, member) => total + member[key], 0);
  box(MARGIN, page.y, WIDTH - MARGIN * 2, ROW, '#0a2c23');
  text(t`Total`, MARGIN + 3, page.y + 5.9, 3.5, '#ffffff', 600);
  const totals = [num(sum('totalMeal'), 1), money(sum('mealCost')), money(sum('jointCost')), money(sum('singleCost')), money(sum('totalCost')), money(sum('deposit')), signedMoney(sum('balance'))];
  COLUMNS.forEach((column, index) => text(totals[index], column.right, page.y + 5.9, 3.5, '#ffffff', 600, 'right'));
  page.y += ROW + 5;
  text(t`+ gets money back, − still has to pay.`, MARGIN, page.y, 3.2, '#64756e');
}

export async function downloadReport(report: MonthReport, messName: string) {
  const page = await createPdf();
  page.title(messName, t`Accounts for ${report.stats.monthName}`);
  drawAccounts(page, report);
  page.save(`${messName} - ${report.stats.monthName}`);
}
