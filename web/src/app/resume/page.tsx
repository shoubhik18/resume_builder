'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { ResumeUpload } from './_components/ResumeUpload';

export default function ResumeUploadPage() {
  return (
    <DashboardShell>
      <ResumeUpload />
    </DashboardShell>
  );
}
