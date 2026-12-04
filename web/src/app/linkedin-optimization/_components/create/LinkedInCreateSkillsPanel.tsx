'use client';

import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import type { LinkedInCreateOptimization } from '@/types/linkedin-create';
import { deduplicateSkills, flattenVerifiedSkills } from '@/lib/linkedin/create-section-utils';

interface Props {
  optimization: LinkedInCreateOptimization;
}

export function LinkedInCreateSkillsPanel({ optimization }: Props) {
  const allVerifiedSkills = useMemo(
    () => flattenVerifiedSkills(optimization.skills?.verifiedSkills),
    [optimization.skills?.verifiedSkills]
  );

  const suggested = deduplicateSkills(optimization.skills?.suggestedSkillsToConsider);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
          Verified Skills Filtered for Recruiter Algorithms
        </h4>
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="flex flex-wrap gap-2">
            {allVerifiedSkills.map((s, sIdx) => (
              <span
                key={sIdx}
                className="px-2.5 py-1 text-xs bg-slate-50 text-slate-800 border border-slate-200 rounded-md font-medium"
              >
                {s}
              </span>
            ))}
            {allVerifiedSkills.length === 0 && (
              <p className="text-xs text-slate-500">No verified skills detected.</p>
            )}
          </div>
        </div>
      </div>

      {suggested.length > 0 && (
        <div className="p-4 bg-sky-50/60 border border-sky-200/80 rounded-xl space-y-2">
          <span className="text-xs font-bold text-sky-900 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#0284C7] shrink-0" />
            High-Priority Market Competencies to Consider
          </span>
          <p className="text-xs text-sky-800">
            Top search filters for candidates targeting {optimization.targetRole || 'your role'}:
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {suggested.map((skill, idx) => (
              <span
                key={idx}
                className="px-2.5 py-0.5 text-xs bg-white text-sky-800 border border-sky-200 rounded-full font-medium shadow-2xs"
              >
                + {skill}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}