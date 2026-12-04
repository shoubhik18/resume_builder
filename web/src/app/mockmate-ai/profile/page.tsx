'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { ProfilePanel } from '../_components/ProfilePanel';

export default function MockMateProfilePage() {
  return (
    <DashboardShell>
      <ProfilePanel />
    </DashboardShell>
  );
}
