'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { JobRecommendations } from './_components/JobRecommendations';
import { useApp } from '@/context/AppContext';

export default function RecommendationsPage() {
  const { activeResumeId } = useApp();
  return (
    <DashboardShell>
      <JobRecommendations resumeId={activeResumeId || undefined} />
    </DashboardShell>
  );
}
