import type { Me, Permission, Slot } from './types';

export const bn = (value: number, digits = 0) =>
  value.toLocaleString('bn-BD', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export const money = (value: number, digits = 0) => {
  const rounded = Number(value.toFixed(digits));
  return `${rounded < 0 ? '−' : ''}৳${bn(Math.abs(rounded), digits)}`;
};

export const signedMoney = (value: number) => `${Math.round(value) > 0 ? '+' : ''}${money(value)}`;

export function bytes(value: number) {
  const units = ['B', 'KB', 'MB', 'GB'];
  const step = value > 0 ? Math.min(Math.floor(Math.log(value) / Math.log(1024)), 3) : 0;
  return `${bn(value / 1024 ** step, 1)} ${units[step]}`;
}

export const SLOTS: { key: Slot; label: string }[] = [
  { key: 'breakfast', label: 'সকাল' },
  { key: 'lunch', label: 'দুপুর' },
  { key: 'dinner', label: 'রাত' },
];

export const ROLE_LABEL = {
  'Super Admin': 'সুপার অ্যাডমিন',
  Manager: 'ম্যানেজার',
  Member: 'সদস্য',
  Pending: 'অপেক্ষমাণ',
} as const;

export const EXPENSE_LABEL = { Meal: 'বাজার', Joint: 'যৌথ', Single: 'ব্যক্তিগত' } as const;
export const EXPENSE_TONE = { Meal: 'brand', Joint: 'gold', Single: 'info' } as const;

export const isManager = (me: Me) => me.role === 'Manager' || me.role === 'Super Admin';
export const can = (me: Me, permission: Permission) => isManager(me) || me.permissions[permission];

/** Turns typed text into a number. Accepts Bangla digits too. */
export const parseNumber = (value: string) => {
  const latin = value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
  return latin.trim() === '' ? NaN : Number(latin);
};
