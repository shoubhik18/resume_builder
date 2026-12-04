'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { JobRecommendations } from '../_components/JobRecommendations';

export default function RecommendationsWithIdPage() {
  const params = useParams();
  const resumeId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : undefined;

  return (
    <DashboardShell>
      <JobRecommendations resumeId={resumeId} />
    </DashboardShell>
  );
}
