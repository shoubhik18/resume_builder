'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { ReviewWizard } from './_components/ReviewWizard';

export default function ResumeReviewPage() {
  const params = useParams();
  const resumeId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  return (
    <DashboardShell>
      <ReviewWizard resumeId={resumeId} />
    </DashboardShell>
  );
}
