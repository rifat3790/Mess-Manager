
import { num } from './format';
import { getLanguage, type Language, t } from './i18n';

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
  const made: Partial<Record<Language, Intl.DateTimeFormat>> = {};
  return (date: DateInput) => {
    const value = new Date(date);
    return Number.isNaN(value.getTime()) ? '—' : (made[getLanguage()] ??= new Intl.DateTimeFormat(getLanguage() === 'bn' ? 'bn-BD' : 'en-GB', { timeZone: TZ, ...options })).format(value);
  };
};

export const formatDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const formatDay = fmt({ day: 'numeric', month: 'short' });
export const formatLongDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const formatTime = fmt({ hour: 'numeric', minute: '2-digit' });

export function formatAgo(date: DateInput) {
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60_000);
  if (minutes < 1) return t`Just now`;
  if (minutes < 60) return t`${num(minutes)} min ago`;
  if (minutes < 1440) return t`${num(Math.floor(minutes / 60))} h ago`;
  if (minutes < 10_080) return t`${num(Math.floor(minutes / 1440))} days ago`;
  return formatDate(date);
}

const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Whether this HH:MM has passed today in Dhaka. An empty time never passes. */
export const isPast = (time: string) => time !== '' && clock.format() >= time;
export const formatClock = (time: string) => formatTime(`${dayKey()}T${time}:00+06:00`);
export const formatWeekday = fmt({ weekday: 'short' });
export const formatMonth = fmt({ month: 'short', year: '2-digit' });
