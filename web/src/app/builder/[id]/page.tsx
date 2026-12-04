'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { ResumeBuilder } from '../_components/ResumeBuilder';

export default function BuilderWithIdPage() {
  const params = useParams();
  const resumeId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  return (
    <DashboardShell>
      <ResumeBuilder resumeId={resumeId} />
    </DashboardShell>
  );
}
