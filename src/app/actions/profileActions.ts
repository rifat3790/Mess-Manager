'use server';

import type { Language } from '@/lib/i18n';
import type { Theme } from '@/lib/types';
import User from '@/models/User';
import { oneOf, run, text } from '@/server/run';

export async function updateName(name: string) {
  return run(async (actor) => {
    await User.updateOne({ _id: actor.id }, { name: text(name, 'Name', 60) });
  });
}

/** Saved with the account, so that a new phone or computer starts with the same choices. */
export async function savePreferences(input: { language?: Language; theme?: Theme }) {
  return run(async (actor) => {
    await User.updateOne(
      { _id: actor.id },
      {
        ...(input?.language ? { language: oneOf(input.language, ['en', 'bn'] as const) } : {}),
        ...(input?.theme ? { theme: oneOf(input.theme, ['light', 'dark', 'system'] as const) } : {}),
      },
    );
  }, null);
}
