import { formatDate } from './dates';
import { num, money, signedMoney } from './format';
import type { MemberStat, MonthReport } from './types';
import { t } from '@/lib/i18n';

/* jsPDF cannot join Bangla letters correctly, but the browser can. Each A4 page is
   therefore drawn on a canvas and placed in the PDF as an image. Sizes are in mm. */
const WIDTH = 210;
const HEIGHT = 297;
const MARGIN = 14;
const SCALE = 8;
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

export async function downloadReport({ stats, members }: MonthReport, messName: string) {
  const [{ jsPDF }] = await Promise.all([import('jspdf'), document.fonts.ready]);
  const family = getComputedStyle(document.body).fontFamily;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });

  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let y = 0;
  let pages = 0;

  const text = (value: string, x: number, top: number, size: number, color = '#12211c', weight = 400, align: CanvasTextAlign = 'left', max?: number) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, top, max);
  };
  const box = (x: number, top: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, top, width, height);
  };
  const newPage = () => {
    canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    ctx = canvas.getContext('2d')!;
    ctx.scale(SCALE, SCALE);
    box(0, 0, WIDTH, HEIGHT, '#ffffff');
    y = 20;
  };
  const finishPage = () => {
    text(t`Mess Manager, ${formatDate(new Date())}`, MARGIN, HEIGHT - 10, 3, '#64756e');
    if (pages > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, WIDTH, HEIGHT);
    pages += 1;
  };
  const header = () => {
    box(MARGIN, y, WIDTH - MARGIN * 2, 8, '#0a2c23');
    text(t`Member`, MARGIN + 3, y + 5.4, 3.3, '#ffffff', 600);
    for (const column of COLUMNS) text(column.label, column.right, y + 5.4, 3.3, '#ffffff', 600, 'right');
    y += 8;
  };

  newPage();
  text(messName, MARGIN, y, 7.5, '#12211c', 600, 'left', WIDTH - MARGIN * 2);
  text(t`Accounts for ${stats.monthName}`, MARGIN, y + 7, 4.2, '#64756e');
  y += 14;
  const summary = [
    [t`Meal rate`, money(stats.mealRate, 2)],
    [t`Total meals`, num(stats.totalMeals, 1)],
    [t`Total deposit`, money(stats.totalDeposit)],
    [t`Total cost`, money(stats.totalExpense)],
    [t`In hand`, money(stats.balance)],
  ];
  box(MARGIN, y, WIDTH - MARGIN * 2, 17, '#f3f6f5');
  summary.forEach(([label, value], index) => {
    const x = MARGIN + 4 + index * 36;
    text(label, x, y + 6, 3.2, '#64756e');
    text(value, x, y + 12.5, 5, '#12211c', 600);
  });
  y += 25;
  header();

  members.forEach((member, index) => {
    if (y + ROW > HEIGHT - 18) {
      finishPage();
      newPage();
      header();
    }
    if (index % 2) box(MARGIN, y, WIDTH - MARGIN * 2, ROW, '#f6f8f7');
    text(member.name, MARGIN + 3, y + 5.9, 3.7, '#12211c', 500, 'left', 46);
    for (const column of COLUMNS) {
      const last = column === COLUMNS[COLUMNS.length - 1];
      const color = !last ? '#40524b' : Math.round(member.balance) < 0 ? '#a52c20' : '#0a553f';
      text(column.value(member), column.right, y + 5.9, 3.5, color, last ? 600 : 400, 'right');
    }
    y += ROW;
  });
  finishPage();
  pdf.save(`${messName} - ${stats.monthName}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
}
