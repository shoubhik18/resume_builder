'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { DashboardPanel } from '../_components/DashboardPanel';

export default function MockMateDashboardPage() {
  return (
    <DashboardShell>
      <DashboardPanel />
    </DashboardShell>
  );
}
