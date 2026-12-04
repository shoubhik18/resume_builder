'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { ResumesList } from './_components/ResumesList';

export default function ResumesPage() {
  return (
    <DashboardShell>
      <ResumesList />
    </DashboardShell>
  );
}
