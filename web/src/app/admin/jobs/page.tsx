'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { AdminJobsList } from './_components/AdminJobsList';

export default function AdminJobsPage() {
  return (
    <DashboardShell>
      <AdminJobsList />
    </DashboardShell>
  );
}