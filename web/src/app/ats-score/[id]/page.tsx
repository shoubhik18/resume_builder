'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { AtsScoreDashboard } from '../_components/AtsScoreDashboard';

export default function AtsScoreWithIdPage() {
  const params = useParams();
  const resumeId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : undefined;

  return (
    <DashboardShell>
      <AtsScoreDashboard resumeId={resumeId} />
    </DashboardShell>
  );
}

