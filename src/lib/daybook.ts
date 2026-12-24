import { downloadCsv } from './csv';
import { dayStart, formatDate, formatDay, formatWeekday } from './dates';
import { money, num } from './format';
import { t } from './i18n';
import { BOTTOM, createPdf, MARGIN, WIDTH } from './pdf';
import { drawAccounts } from './report-pdf';
import type { Daybook, DaybookKind, DaybookLine, MonthReport } from './types';

export type DaybookView = 'all' | DaybookKind;
type Column = DaybookKind | 'spent';
type Totals = Record<Column, number>;
interface Day { day: string; lines: DaybookLine[]; totals: Totals }

export const KIND_LABEL: Record<Column, string> = {
  get Meal() { return t`Bazaar`; },
  get Joint() { return t`Shared`; },
  get Single() { return t`Personal`; },
  get spent() { return t`Total cost`; },
  get Deposit() { return t`Deposits`; },
  get Meals() { return t`Meals`; },
};
const ALL: Column[] = ['Meal', 'Joint', 'Single', 'spent', 'Deposit', 'Meals'];
export const columnsOf = (view: DaybookView) => (view === 'all' ? ALL : [view]);

const totalsOf = (lines: DaybookLine[]) => {
  const totals: Totals = { Meal: 0, Joint: 0, Single: 0, spent: 0, Deposit: 0, Meals: 0 };
  for (const { kind, amount } of lines) {
    totals[kind] += amount;
    if (kind !== 'Deposit' && kind !== 'Meals') totals.spent += amount;
  }
  return totals;
};

export function daysOf(lines: DaybookLine[], view: DaybookView) {
  const chosen = view === 'all' ? lines : lines.filter((line) => line.kind === view);
  const groups = new Map<string, DaybookLine[]>();
  for (const line of chosen) {
    const group = groups.get(line.day);
    if (group) group.push(line);
    else groups.set(line.day, [line]);
  }
  const days: Day[] = [...groups].map(([day, own]) => ({ day, lines: own, totals: totalsOf(own) }));
  return { days, totals: totalsOf(chosen) };
}

export const valueOf = (column: Column, amount: number) => (column === 'Meals' ? num(amount, 1) : money(amount, 2));
/** In the full table the meals are only counted. Their own view names everyone. */
export const itemsOf = (day: Day, view: DaybookView) => (view === 'all' ? day.lines.filter((line) => line.kind !== 'Meals') : day.lines);
export function describe(line: DaybookLine) {
  const people = line.people.map((name) => t(name)).join(', ');
  if (line.text) return people ? `${line.text} (${people})` : line.text;
  return line.kind === 'Deposit' ? t`Deposit: ${people}` : people;
}

const titleOf = (monthName: string, view: DaybookView) => (view === 'all' ? t`Daily accounts, ${monthName}` : `${KIND_LABEL[view]}, ${monthName}`);
const fileOf = (messName: string, monthName: string, view: DaybookView) => `${messName} - ${titleOf(monthName, view)}`;
const round = (value: number) => Math.round(value * 100) / 100;

export function daybookCsv({ monthName, lines }: Daybook, view: DaybookView, messName: string) {
  const columns = columnsOf(view);
  const { days, totals } = daysOf(lines, view);
  downloadCsv(fileOf(messName, monthName, view), [
    [t`Date`, t`Details`, ...columns.map((column) => KIND_LABEL[column])],
    ...days.map((day) => [
      day.day, itemsOf(day, view).map((line) => `${describe(line)}: ${valueOf(line.kind, line.amount)}`).join('\n'),
      ...columns.map((column) => round(day.totals[column])),
    ]),
    [t`Total`, '', ...columns.map((column) => round(totals[column]))],
  ]);
}

const DOT: Record<DaybookKind, string> = { Meal: '#16805f', Joint: '#d18b12', Single: '#3a72c4', Deposit: '#64756e', Meals: '#16805f' };
const SIZE = 3.1;
const LINE = 4.7;
const PAD = 2.2;
const DATE = 20;

/** The table as it is shown. With everything in view, the members' accounts and balances follow. */
export async function daybookPdf({ monthName, lines }: Daybook, view: DaybookView, messName: string, report: MonthReport) {
  const columns = columnsOf(view);
  const { days, totals } = daysOf(lines, view);
  const page = await createPdf();
  const { text, box } = page;
  const right = WIDTH - MARGIN;
  const cell = view === 'all' ? 17 : 32;
  const edges = columns.map((_, index) => right - 2 - (columns.length - 1 - index) * cell);
  const left = MARGIN + DATE;
  const end = right - columns.length * cell - 3;

  const row = (top: number, values: Totals, color: string, weight: number) =>
    columns.forEach((column, index) => text(
      values[column] ? valueOf(column, values[column]) : '–', edges[index], top, SIZE, column === 'spent' && weight < 600 ? '#0a553f' : color, column === 'spent' ? 600 : weight, 'right', cell - 2,
    ));
  const header = () => {
    box(MARGIN, page.y, right - MARGIN, 8, '#0e6b4f');
    text(t`Date`, MARGIN + 3, page.y + 5.3, 3.2, '#ffffff', 600);
    text(t`Details`, left, page.y + 5.3, 3.2, '#ffffff', 600);
    columns.forEach((column, index) => text(KIND_LABEL[column], edges[index], page.y + 5.3, 3.2, '#ffffff', 600, 'right', cell - 2));
    page.y += 8;
  };
  const turn = () => {
    page.next();
    header();
  };

  page.title(messName, titleOf(monthName, view));
  if (days.length) text(`${formatDate(dayStart(days[0].day))} – ${formatDate(dayStart(days[days.length - 1].day))}`, right, 21, 3.4, '#cde9dc', 400, 'right');
  page.summary(columns.map((column) => [KIND_LABEL[column], valueOf(column, totals[column])]));
  header();

  days.forEach((day, index) => {
    const rows = itemsOf(day, view).flatMap((line) => {
      const amount = valueOf(line.kind, line.amount);
      return page.wrap(describe(line), SIZE, end - left - 5 - page.width(amount, SIZE)).map((part, at) => ({ part, first: at === 0, amount, kind: line.kind }));
    });
    let from = 0;
    do {
      // A long day goes on over the next page, but never starts with only a line or two at the bottom.
      const wanted = Math.max(rows.length - from, 2);
      const room = Math.floor((BOTTOM - page.y - PAD * 2) / LINE);
      if (room < Math.min(wanted, 4)) {
        turn();
        continue;
      }
      const shown = Math.min(wanted, room);
      const height = shown * LINE + PAD * 2;
      const top = page.y + PAD + 3.4;
      if (index % 2) box(MARGIN, page.y, right - MARGIN, height, '#f3f8f6');
      text(formatDay(dayStart(day.day)), MARGIN + 3, top, 3.4, '#12211c', 600);
      text(formatWeekday(dayStart(day.day)), MARGIN + 3, top + LINE, 2.9, '#64756e');
      rows.slice(from, from + shown).forEach(({ part, first, amount, kind }, at) => {
        const y = top + at * LINE;
        if (first) {
          box(left, y - 1.7, 1.5, 1.5, DOT[kind], 0.75);
          text(amount, end, y, SIZE, '#64756e', 400, 'right');
        }
        text(part, left + 3, y, SIZE, '#40524b');
      });
      if (from === 0) row(top, day.totals, '#40524b', 400);
      page.y += height;
      box(MARGIN, page.y - 0.1, right - MARGIN, 0.2, '#e2e8e5');
      from += shown;
    } while (from < rows.length);
  });

  if (page.y + 10 > BOTTOM) turn();
  box(MARGIN, page.y, right - MARGIN, 9, '#0a2c23');
  text(t`Total`, MARGIN + 3, page.y + 5.9, 3.5, '#ffffff', 600);
  row(page.y + 5.9, totals, '#ffffff', 600);
  page.y += 9;

  if (view === 'all') {
    // The heading, the summary and the first few members stay together.
    const height = 47 + Math.min(report.members.length + 1, 12) * 9;
    if (page.y + 12 + height > BOTTOM) page.next();
    else page.y += 14;
    text(t`Members' accounts`, MARGIN, page.y + 2, 5, '#12211c', 600);
    page.y += 7;
    drawAccounts(page, report);
  }
  page.save(fileOf(messName, monthName, view));
}
