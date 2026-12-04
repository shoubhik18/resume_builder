'use client';

import React from 'react';
import { DashboardShell } from '@/components/layout';

/** LinkedIn sub-routes share DashboardShell; submodule nav lives in the sidebar (like Resume). */
export default function LinkedInOptimizationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell>
      <div className="w-full min-h-0 flex-1">{children}</div>
    </DashboardShell>
  );
}