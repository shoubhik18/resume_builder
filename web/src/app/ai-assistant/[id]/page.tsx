'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { DashboardShell } from '@/components/layout';
import { AiAssistantStudio } from '../_components/AiAssistantStudio';

export default function AiAssistantWithIdPage() {
  const params = useParams();
  const resumeId = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  return (
    <DashboardShell>
      {resumeId ? <AiAssistantStudio resumeId={resumeId} /> : <p className="p-8 text-sm text-slate-600">Choose a resume before opening the assistant.</p>}
    </DashboardShell>
  );
}
