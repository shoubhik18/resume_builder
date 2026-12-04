'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';
import { DashboardShell } from '@/components/layout';

/** Shown when NEXT_PUBLIC_MOCKMATE_ENABLED is off. */
export const MockMateDisabled: React.FC = () => (
  <DashboardShell>
    <div className="max-w-lg mx-auto mt-16 p-8 rounded-2xl border border-slate-200 bg-white shadow-sm text-center space-y-3">
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-sky-50 text-sky-600">
        <Sparkles size={24} />
      </div>
      <h1 className="text-lg font-bold text-slate-900">MockMate is not available</h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        Interview practice is disabled in this environment. Your resumes, builder, and ATS tools are unchanged.
      </p>
    </div>
  </DashboardShell>
);