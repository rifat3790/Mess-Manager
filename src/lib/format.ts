import type { Me, Permission, Slot } from './types';
import { getLanguage, t } from './i18n';

const formatters = new Map<string, Intl.NumberFormat>();

export function num(value: number, digits = 0) {
  const locale = getLanguage() === 'bn' ? 'bn-BD' : 'en-IN';
  const key = `${locale}${digits}`;
  let formatter = formatters.get(key);
  if (!formatter) formatters.set(key, (formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: digits })));
  return formatter.format(value);
}

export const money = (value: number, digits = 0) => {
  const rounded = Number(value.toFixed(digits));
  return t`${rounded < 0 ? '−' : ''}৳${num(Math.abs(rounded), digits)}`;
};

export const signedMoney = (value: number) => `${Math.round(value) > 0 ? '+' : ''}${money(value)}`;

export function bytes(value: number) {
  const units = ['B', 'KB', 'MB', 'GB'];
  const step = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), 3) : 0;
  return `${num(value / 1024 ** step, 1)} ${units[step]}`;
}

export const SLOTS: { key: Slot; label: string }[] = [
  { key: 'breakfast', get label() { return t`Breakfast`; } },
  { key: 'lunch', get label() { return t`Lunch`; } },
  { key: 'dinner', get label() { return t`Dinner`; } },
];

export const ROLE_LABEL = {
  get 'Super Admin'() { return t`Super admin`; },
  get Manager() { return t`Manager`; },
  get Member() { return t`Member`; },
  get Pending() { return t`Waiting`; },
} as const;

export const EXPENSE_LABEL = { get Meal() { return t`Bazaar`; }, get Joint() { return t`Shared`; }, get Single() { return t`Personal`; } } as const;
export const EXPENSE_TONE = { Meal: 'brand', Joint: 'gold', Single: 'info' } as const;

export const isManager = (me: Me) => me.role === 'Manager' || me.role === 'Super Admin';
export const can = (me: Me, permission: Permission) => isManager(me) || me.permissions[permission];

/** Turns typed text into a number. Accepts Bangla digits too. */
export const parseNumber = (value: string) => {
  const latin = value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
  return latin.trim() === '' ? NaN : Number(latin);
};
