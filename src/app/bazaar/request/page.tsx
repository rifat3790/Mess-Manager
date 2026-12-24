import { redirect } from 'next/navigation';

/** Dates are requested on the bazaar page. */
export default function OldPage() {
  redirect('/bazaar');
}
