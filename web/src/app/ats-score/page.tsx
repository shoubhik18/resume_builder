'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { AtsScoreDashboard } from './_components/AtsScoreDashboard';
import { useApp } from '@/context/AppContext';

export default function AtsScorePage() {
  const { activeResumeId } = useApp();
  return (
    <DashboardShell>
      <AtsScoreDashboard resumeId={activeResumeId || undefined} />
    </DashboardShell>
  );
}

