'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';
import { SettingsPage as SettingsView } from './_components/SettingsPage';

export default function SettingsPage() {
  return (
    <DashboardShell>
      <SettingsView />
    </DashboardShell>
  );
}
