import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';

export const metadata: Metadata = { title: 'নতুন অ্যাকাউন্ট' };

export default function RegisterPage() {
  return <AuthForm initial="register" />;
}
