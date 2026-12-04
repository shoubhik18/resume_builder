'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { ResumeBuilder } from './_components/ResumeBuilder';
import { useApp } from '@/context/AppContext';

export default function BuilderPage() {
  const { activeResumeId } = useApp();
  return (
    <DashboardShell>
      {activeResumeId ? <ResumeBuilder resumeId={activeResumeId} /> : <p className="p-8 text-sm text-slate-600">Choose a resume before opening the builder.</p>}
    </DashboardShell>
  );
}
