/**
 * A mess runs on Dhaka time, but the server may run in UTC. Every calendar day
 * is therefore a "YYYY-MM-DD" string in Dhaka, converted here and nowhere else.
 */
const TZ = 'Asia/Dhaka';
const DAY_MS = 86_400_000;
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

export type DateInput = string | number | Date;

export const dayKey = (date: DateInput = new Date()) => ymd.format(new Date(date));
export const isDayKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
export const dayStart = (key: string) => new Date(`${key}T00:00:00+06:00`);
export const dayRange = (key: string) => ({ $gte: dayStart(key), $lt: new Date(dayStart(key).getTime() + DAY_MS) });
export const addDays = (key: string, days: number) => dayKey(dayStart(key).getTime() + days * DAY_MS);

const fmt = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('bn-BD', { timeZone: TZ, ...options });
  return (date: DateInput) => {
    const value = new Date(date);
    return Number.isNaN(value.getTime()) ? '—' : formatter.format(value);
  };
};

export const formatDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const formatDay = fmt({ day: 'numeric', month: 'short' });
export const formatLongDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatTime = fmt({ hour: 'numeric', minute: '2-digit' });

export function formatAgo(date: DateInput) {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60_000);
  const bn = (n: number) => n.toLocaleString('bn-BD');
  if (minutes < 1) return 'এইমাত্র';
  if (minutes < 60) return `${bn(minutes)} মিনিট আগে`;
  if (minutes < 1440) return `${bn(Math.floor(minutes / 60))} ঘণ্টা আগে`;
  if (minutes < 10_080) return `${bn(Math.floor(minutes / 1440))} দিন আগে`;
  return formatDate(date);
}
