import { formatDate } from './dates';
import { num } from './format';
import { t } from './i18n';

/* jsPDF cannot join Bangla letters correctly, but the browser can. Each A4 page is
   therefore drawn on a canvas and placed in the PDF as an image. Sizes are in mm. */
export const WIDTH = 210;
export const HEIGHT = 297;
export const MARGIN = 14;
/** Below this only the footer is written. */
export const BOTTOM = HEIGHT - 17;
const SCALE = 8;

/** A PDF in the colours of the app. `y` is where the next thing goes. */
export async function createPdf() {
  const logo = new Image();
  logo.src = '/icon.svg';
  const [{ jsPDF }] = await Promise.all([import('jspdf'), document.fonts.ready, logo.decode().catch(() => {})]);
  const family = getComputedStyle(document.body).fontFamily;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let canvas!: HTMLCanvasElement;
  let ctx!: CanvasRenderingContext2D;
  let pages = 0;

  const font = (size: number, weight: number) => (ctx.font = `${weight} ${size}px ${family}`);
  const open = () => {
    canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    ctx = canvas.getContext('2d')!;
    ctx.scale(SCALE, SCALE);
    page.box(0, 0, WIDTH, HEIGHT, '#ffffff');
    page.y = 16;
  };
  const finish = () => {
    pages += 1;
    page.text(t`Mess Manager, ${formatDate(new Date())}`, MARGIN, HEIGHT - 10, 3, '#64756e');
    page.text(t`Page ${num(pages)}`, WIDTH - MARGIN, HEIGHT - 10, 3, '#64756e', 400, 'right');
    if (pages > 1) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, WIDTH, HEIGHT);
  };

  const page = {
    y: 0,
    text(value: string, x: number, top: number, size: number, color = '#12211c', weight = 400, align: CanvasTextAlign = 'left', max?: number) {
      font(size, weight);
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(value, x, top, max);
    },
    box(x: number, top: number, width: number, height: number, color: string, radius = 0) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, top, width, height, radius);
      ctx.fill();
    },
    width(value: string, size: number, weight = 400) {
      font(size, weight);
      return ctx.measureText(value).width;
    },
    /** Breaks a text into lines. A word that is too long alone is cut. */
    wrap(value: string, size: number, max: number) {
      const lines: string[] = [];
      let line = '';
      for (const word of value.split(/\s+/)) {
        if (line && page.width(`${line} ${word}`, size) > max) {
          lines.push(line);
          line = '';
        }
        line = line ? `${line} ${word}` : word;
        while (page.width(line, size) > max && line.length > 1) {
          let fits = line.length - 1;
          while (fits > 1 && page.width(line.slice(0, fits), size) > max) fits -= 1;
          lines.push(line.slice(0, fits));
          line = line.slice(fits);
        }
      }
      return line ? [...lines, line] : lines;
    },
    title(name: string, subtitle: string) {
      page.box(0, 0, WIDTH, 30, '#0a2c23');
      if (logo.naturalWidth) ctx.drawImage(logo, MARGIN, 8, 14, 14);
      page.text(name, MARGIN + 19, 14.5, 6.6, '#ffffff', 600, 'left', WIDTH - MARGIN * 2 - 19);
      page.text(subtitle, MARGIN + 19, 21, 4, '#cde9dc', 400, 'left', WIDTH - MARGIN * 2 - 19);
      page.y = 36;
    },
    summary(items: [label: string, value: string][]) {
      page.box(MARGIN, page.y, WIDTH - MARGIN * 2, 17, '#f3f6f5', 2.5);
      const step = (WIDTH - MARGIN * 2 - 4) / items.length;
      items.forEach(([label, value], index) => {
        const x = MARGIN + 4 + index * step;
        page.text(label, x, page.y + 6, 3.2, '#64756e', 400, 'left', step - 2);
        page.text(value, x, page.y + 12.5, 4.8, '#12211c', 600, 'left', step - 2);
      });
      page.y += 22;
    },
    next() {
      finish();
      open();
    },
    save(name: string) {
      finish();
      pdf.save(`${name}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
    },
  };
  open();
  return page;
}
