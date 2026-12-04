'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { AdminUserDetailView } from './_components/AdminUserDetailView';

export default function AdminUserDetailPage() {
  const params = useParams();
  const userId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  return (
    <DashboardShell>
      <AdminUserDetailView userId={userId} />
    </DashboardShell>
  );
}
