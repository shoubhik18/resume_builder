'use client';

import React from 'react';
import { Check, Copy, HelpCircle } from 'lucide-react';
import type { ExperienceSection } from '@/types/linkedin-create';
import { copyTextWithFeedback } from '@/lib/linkedin/create-section-utils';

interface Props {
  experience?: ExperienceSection;
  copiedId: string | null;
  setCopiedId: (id: string | null) => void;
}

export function LinkedInCreateExperiencePanel({ experience, copiedId, setCopiedId }: Props) {
  const roles = experience?.roles ?? [];

  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
        Achievement-Oriented Experience (Action Verb + Metric + Impact)
      </h4>
      {roles.length > 0 ? (
        roles.map((role, idx) => (
          <div
            key={idx}
            className="p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <span className="font-bold text-sm sm:text-base text-slate-900 tracking-tight">
                  {role.role}
                </span>
                {role.company && (
                  <span className="text-xs text-slate-500 ml-2">@ {role.company}</span>
                )}
              </div>
              {role.dates && (
                <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                  {role.dates}
                </span>
              )}
            </div>

            <div className="space-y-2 pt-1">
              {role.improvedBullets?.map((b, bIdx) => {
                const bulletId = `bullet-${idx}-${bIdx}`;
                const isCopied = copiedId === bulletId;
                const text = b.improved || '';

                return (
                  <div
                    key={bIdx}
                    className="text-xs bg-slate-50/60 p-3 rounded-lg border border-slate-200 leading-relaxed text-slate-800 flex items-start justify-between gap-3 hover:border-slate-300 transition-colors"
                  >
                    <div>
                      {b.actionVerb && (
                        <span className="font-bold text-[#0284C7] mr-1.5 font-mono">[{b.actionVerb}]</span>
                      )}
                      <span>{text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyTextWithFeedback(text, bulletId, setCopiedId)}
                      className="text-slate-400 hover:text-[#0284C7] p-1 shrink-0 transition-colors cursor-pointer"
                      title="Copy bullet point"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {(role.missingMetricQuestions?.length ?? 0) > 0 && (
              <div className="mt-2 p-3 bg-amber-50/70 border border-amber-200/80 rounded-lg text-xs text-amber-950 space-y-1">
                <span className="font-semibold flex items-center gap-1.5 text-amber-900 text-xs">
                  <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Metric Opportunities to Add
                </span>
                <ul className="list-disc list-inside space-y-0.5 pl-1 text-amber-900">
                  {role.missingMetricQuestions!.map((q, qIdx) => (
                    <li key={qIdx}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))
      ) : (
        <p className="text-xs text-slate-400 italic bg-white p-4 rounded-xl border border-slate-200">
          No work experience entries detected on this resume.
        </p>
      )}
    </div>
  );
}