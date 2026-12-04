'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { AdminDashboard } from './_components/AdminDashboard';

export default function AdminPage() {
  return (
    <DashboardShell>
      <AdminDashboard />
    </DashboardShell>
  );
}
