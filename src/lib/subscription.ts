import { dayStart, isDayKey } from './dates';

/*
 * The only place where subscription time is worked out. The server saves what `changeEnd` returns,
 * and the admin panel shows the same result before it is saved.
 *
 * A month is a calendar month in Dhaka: 25 December plus one month is 25 January, and 31 January
 * plus one month is the last day of February. Time is added after the current end, never lost.
 */
const DAY_MS = 86_400_000;
const DHAKA_MS = 6 * 3_600_000;

/** From this many days on, people are reminded to renew. */
export const SOON_DAYS = 7;
export const MAX_MONTHS = 24;
export const MAX_DAYS = 3650;

export type SubscriptionChange =
  | { type: 'months'; months: number }
  /** A negative number takes days away. */
  | { type: 'days'; days: number }
  /** Valid through the whole of this day, as YYYY-MM-DD. */
  | { type: 'until'; day: string }
  | { type: 'end' };
type Moment = Date | string | null | undefined;

const ms = (value: Moment) => (value ? new Date(value).getTime() : 0);

export function addMonths(from: Date, months: number) {
  const local = new Date(from.getTime() + DHAKA_MS);
  const day = local.getUTCDate();
  local.setUTCDate(1);
  local.setUTCMonth(local.getUTCMonth() + months);
  const last = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  local.setUTCDate(Math.min(day, last));
  return new Date(local.getTime() - DHAKA_MS);
}

/** A day that has begun counts as a day, so the last day shows 1 and an ended subscription 0. */
export const daysLeft = (end: Moment, now = Date.now()) => Math.max(0, Math.ceil((ms(end) - now) / DAY_MS));

export type SubscriptionState = 'active' | 'ending' | 'ended' | 'none';
export function subscriptionState(end: Moment, now = Date.now()): SubscriptionState {
  if (!end) return 'none';
  const days = daysLeft(end, now);
  return days === 0 ? 'ended' : days <= SOON_DAYS ? 'ending' : 'active';
}

/** The new end, or null when the change makes no sense for this subscription. */
export function changeEnd(current: Moment, change: SubscriptionChange, now = Date.now()): Date | null {
  const active = ms(current) > now;
  const start = active ? ms(current) : now;
  const whole = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
  let end: number;
  if (change.type === 'months') {
    if (!whole(change.months, 1, MAX_MONTHS)) return null;
    end = addMonths(new Date(start), change.months).getTime();
  } else if (change.type === 'days') {
    if (!whole(change.days, -MAX_DAYS, MAX_DAYS) || change.days === 0 || (change.days < 0 && !active)) return null;
    end = Math.max(now, start + change.days * DAY_MS);
  } else if (change.type === 'until') {
    if (!isDayKey(change.day)) return null;
    end = dayStart(change.day).getTime() + DAY_MS - 1;
    if (end <= now) return null;
  } else {
    if (!active) return null;
    end = now;
  }
  return end > now + MAX_DAYS * DAY_MS ? null : new Date(end);
}
