import { redirect } from 'next/navigation';

/** A mess is deleted from its settings. */
export default function OldPage() {
  redirect('/settings');
}
