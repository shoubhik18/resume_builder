'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';

export interface AssistantResumeOption {
  id: string;
  title: string;
  role?: string;
}

export function resumeOptionLabel(resume: AssistantResumeOption): string {
  const title = resume.title.trim() || 'Untitled resume';
  return resume.role?.trim() ? `${title} (${resume.role.trim()})` : title;
}

export function AssistantResumeSelect({
  resumes,
  value,
  onChange,
  id = 'assistant-resume',
}: {
  resumes: AssistantResumeOption[];
  value: string;
  onChange: (resumeId: string) => void;
  id?: string;
}) {
  if (resumes.length === 0) return null;
  return (
    <label htmlFor={id} className="relative block min-w-0">
      <span className="sr-only">Resume to edit</span>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (next && next !== value) onChange(next);
        }}
        className="w-full appearance-none truncate rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-7 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
      >
        {resumes.map((resume) => (
          <option key={resume.id} value={resume.id}>
            {resumeOptionLabel(resume)}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />
    </label>
  );
}
