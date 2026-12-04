'use client';

import React from 'react';
import { Check, Copy } from 'lucide-react';
import type { ProjectsSection } from '@/types/linkedin-create';
import { copyTextWithFeedback } from '@/lib/linkedin/create-section-utils';

interface Props {
  projects?: ProjectsSection;
  copiedId: string | null;
  setCopiedId: (id: string | null) => void;
}

export function LinkedInCreateProjectsPanel({ projects, copiedId, setCopiedId }: Props) {
  const items = projects?.projects ?? [];

  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
        Flagship Projects (Problem-Solution-Impact)
      </h4>
      {items.length > 0 ? (
        items.map((proj, idx) => {
          const projId = `project-${idx}`;
          const isCopied = copiedId === projId;
          const copyBlob = [
            proj.name,
            proj.problem ? `Problem: ${proj.problem}` : '',
            proj.solution ? `Solution: ${proj.solution}` : '',
            proj.contribution ? `Contribution: ${proj.contribution}` : '',
          ]
            .filter(Boolean)
            .join('\n');

          return (
            <div
              key={idx}
              className="p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-2.5 text-xs shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-sm text-slate-900 tracking-tight">{proj.name}</span>
                <button
                  type="button"
                  onClick={() => copyTextWithFeedback(copyBlob, projId, setCopiedId)}
                  className={`inline-flex items-center text-xs h-7 px-2 rounded-lg font-semibold cursor-pointer ${
                    isCopied
                      ? 'bg-[#0284C7] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {isCopied ? (
                    <Check className="w-3 h-3 mr-1" />
                  ) : (
                    <Copy className="w-3 h-3 mr-1" />
                  )}
                  {isCopied ? 'Copied' : 'Copy'}
                </button>
              </div>
              {proj.problem && (
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Problem:</span> {proj.problem}
                </p>
              )}
              {proj.solution && (
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Solution:</span> {proj.solution}
                </p>
              )}
              {proj.contribution && (
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Contribution:</span> {proj.contribution}
                </p>
              )}
              {(proj.technologies?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {proj.technologies!.map((t, tIdx) => (
                    <span
                      key={tIdx}
                      className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-mono"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })
      ) : (
        <p className="text-xs text-slate-400 italic bg-white p-4 rounded-xl border border-slate-200">
          No project entries found.
        </p>
      )}
    </div>
  );
}