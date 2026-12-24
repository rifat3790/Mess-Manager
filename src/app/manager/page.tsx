import { redirect } from 'next/navigation';

/** The manager is changed on the members page. */
export default function OldPage() {
  redirect('/members');
}
