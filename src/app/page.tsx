'use client';

import dynamic from 'next/dynamic';
import { Dashboard } from '@/components/home/Dashboard';
import { PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';

const AdminConsole = dynamic(() => import('@/components/admin/AdminConsole'), { loading: PageSkeleton });

export default function HomePage() {
  return useMe().role === 'Super Admin' ? <AdminConsole /> : <Dashboard />;
}
