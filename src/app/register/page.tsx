import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';
import { t } from '@/lib/i18n';

export const metadata: Metadata = { get title() { return t`Create an account`; } };

export default function RegisterPage() {
  return <AuthForm initial="register" />;
}
