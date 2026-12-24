'use client';

import dynamic from 'next/dynamic';
import { Denied, PageSkeleton } from '@/components/ui';
import { useMe } from '@/context/AuthContext';

const loading = PageSkeleton;
const SECTIONS = {
  analytics: dynamic(() => import('@/components/admin/Analytics'), { loading }),
  payments: dynamic(() => import('@/components/admin/Payments'), { loading }),
  subscriptions: dynamic(() => import('@/components/admin/Subscriptions'), { loading }),
  support: dynamic(() => import('@/components/admin/Support'), { loading }),
  messes: dynamic(() => import('@/components/admin/Messes'), { loading }),
  users: dynamic(() => import('@/components/admin/Users'), { loading }),
  broadcast: dynamic(() => import('@/components/admin/Broadcast'), { loading }),
  settings: dynamic(() => import('@/components/admin/PlatformForm'), { loading }),
  activity: dynamic(() => import('@/components/admin/ActivityLog'), { loading }),
  system: dynamic(() => import('@/components/admin/System'), { loading }),
};

export function Section({ name }: { name: string }) {
  const me = useMe();
  if (me.role !== 'Super Admin') return <Denied />;
  const Page = SECTIONS[name as keyof typeof SECTIONS];
  return <Page />;
}
