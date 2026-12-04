'use client';

import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { DashboardShell } from '@/components/layout';
import { useApp } from '@/context';
import { apiListResumes } from '@/services/api';
import { resumeOptionLabel, type AssistantResumeOption } from './_components/AssistantResumeSelect';

export default function AiAssistantPage() {
  const { navigateTo } = useApp();
  const [resumes, setResumes] = useState<AssistantResumeOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiListResumes()
      .then(({ resumes: rows }) => {
        if (cancelled) return;
        setResumes(rows.map((row) => ({
          id: row.id,
          title: row.title || 'Untitled resume',
          role: row.personal?.jobTitle || '',
        })));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardShell>
      <div className="mx-auto max-w-lg p-8">
        <h1 className="text-lg font-bold text-slate-900">Choose a resume</h1>
        <p className="mt-2 text-sm text-slate-600">
          The assistant edits the resume you select. You can switch to another resume from inside the chat.
        </p>
        {loading ? (
          <p className="mt-6 text-sm text-slate-500">Loading your resumes...</p>
        ) : resumes.length === 0 ? (
          <button
            type="button"
            onClick={() => navigateTo('resumes')}
            className="mt-6 rounded-lg bg-[#0284C7] px-4 py-2 text-sm font-semibold text-white"
          >
            All resumes
          </button>
        ) : (
          <ul className="mt-6 space-y-2">
            {resumes.map((resume) => (
              <li key={resume.id}>
                <button
                  type="button"
                  onClick={() => navigateTo('ai-assistant', { resumeId: resume.id })}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-sky-300 hover:bg-sky-50"
                >
                  <FileText size={16} className="shrink-0 text-sky-600" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">{resumeOptionLabel(resume)}</span>
                    <span className="block text-[11px] text-slate-500">Open this resume in the assistant</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardShell>
  );
}
