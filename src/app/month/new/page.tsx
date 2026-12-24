import { redirect } from 'next/navigation';

/** New months are started on the months page. */
export default function OldPage() {
  redirect('/month/manage');
}
