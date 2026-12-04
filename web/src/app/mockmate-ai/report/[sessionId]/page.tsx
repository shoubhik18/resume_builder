'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { ReportPanel } from '../../_components/ReportPanel';

export default function MockMateReportPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <DashboardShell>
      <ReportPanel sessionId={sessionId ?? ''} />
    </DashboardShell>
  );
}
