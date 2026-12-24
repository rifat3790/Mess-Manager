import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { get title() { return t`Log in`; } };

export default function LoginPage() {
  return <AuthForm initial="login" />;
}
