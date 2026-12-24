import { redirect } from 'next/navigation';

/** The admin panel is the super admin's home page. */
export default function OldPage() {
  redirect('/');
}
