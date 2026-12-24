import { Section } from '@/components/admin/Section';

export const dynamicParams = false;
export const generateStaticParams = () =>
  ['analytics', 'payments', 'subscriptions', 'support', 'messes', 'users', 'broadcast', 'settings', 'activity', 'system'].map((section) => ({ section }));

export default async function AdminPage({ params }: PageProps<'/admin/[section]'>) {
  return <Section name={(await params).section} />;
}
