import 'server-only';
import type { Result } from '@/lib/types';
import { type Actor, AppError, getActor } from './session';

/** Runs a mutation for the verified user and turns errors into a safe result. */
export async function run<T extends object = object>(work: (actor: Actor) => Promise<T | void>): Promise<Result<T>> {
  try {
    const data = await work(await getActor());
    return { success: true, ...(data ? plain(data) : {}) } as Result<T>;
  } catch (error) {
    if (error instanceof AppError) return { success: false, error: error.message };
    console.error(error);
    return { success: false, error: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।' };
  }
}

export const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/* Server action arguments come from the network, so check each one before it reaches a query. */

export function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new AppError('ভুল অনুরোধ।');
  return value;
}

export function text(value: unknown, label: string, max: number): string {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) throw new AppError(`${label} লিখুন।`);
  if (result.length > max) throw new AppError(`${label} সর্বোচ্চ ${max.toLocaleString('bn-BD')} অক্ষর হতে পারবে।`);
  return result;
}

export function number(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new AppError(`${label} সঠিক নয়।`);
  }
  return Math.round(value * 100) / 100;
}

export function oneOf<T extends string>(value: unknown, options: readonly T[]): T {
  if (!options.includes(value as T)) throw new AppError('ভুল অনুরোধ।');
  return value as T;
}
