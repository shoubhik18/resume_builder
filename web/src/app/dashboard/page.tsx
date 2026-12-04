'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { HomeDashboard } from './_components/HomeDashboard';

export default function DashboardPage() {
  return (
    <DashboardShell>
      <HomeDashboard />
    </DashboardShell>
  );
}
