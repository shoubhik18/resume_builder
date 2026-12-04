'use client';

import React, { useMemo } from 'react';
import type { EducationSection } from '@/types/linkedin-create';

interface Props {
  education?: EducationSection;
}

export function LinkedInCreateEducationPanel({ education }: Props) {
  const entries = useMemo(() => {
    const list = education?.education ?? [];
    return list.filter(
      (edu, idx, arr) =>
        arr.findIndex(
          (item) =>
            (item.degree || '').trim().toLowerCase() === (edu.degree || '').trim().toLowerCase() &&
            (item.institution || '').trim().toLowerCase() === (edu.institution || '').trim().toLowerCase()
        ) === idx
    );
  }, [education?.education]);

  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Educational Credentials</h4>
      {entries.length > 0 ? (
        entries.map((edu, idx) => (
          <div
            key={idx}
            className="p-4 bg-white border border-slate-200 rounded-xl text-xs space-y-1.5 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-slate-900 tracking-tight">{edu.degree}</span>
              <span className="text-slate-500 font-mono text-[11px]">{edu.dates || 'Year N/A'}</span>
            </div>
            {edu.institution && <p className="text-slate-600 font-medium">{edu.institution}</p>}
            {edu.improvedDescription && (
              <p className="text-slate-500 pt-1 leading-relaxed">{edu.improvedDescription}</p>
            )}
          </div>
        ))
      ) : (
        <p className="text-xs text-slate-400 italic bg-white p-4 rounded-xl border border-slate-200">
          No education entries found.
        </p>
      )}
    </div>
  );
}