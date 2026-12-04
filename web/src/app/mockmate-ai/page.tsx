'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { MockMateAI } from './_components/MockMateAI';

export default function MockMateAIPage() {
  return (
    <DashboardShell>
      <MockMateAI />
    </DashboardShell>
  );
}

