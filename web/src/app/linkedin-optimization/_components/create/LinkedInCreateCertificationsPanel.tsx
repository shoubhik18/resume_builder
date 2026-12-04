'use client';

import React from 'react';
import { Award } from 'lucide-react';
import type { CertificationsSection } from '@/types/linkedin-create';

interface Props {
  certifications?: CertificationsSection;
}

export function LinkedInCreateCertificationsPanel({ certifications }: Props) {
  const earned = certifications?.earnedCertifications ?? [];
  const suggested = certifications?.suggestedFutureCertifications ?? [];

  return (
    <div className="space-y-4">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
        Verified & Recommended Certifications
      </h4>
      {earned.length > 0 ? (
        <div className="space-y-2.5">
          {earned.map((c, idx) => (
            <div
              key={idx}
              className="p-3.5 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs shadow-2xs"
            >
              <div>
                <span className="font-semibold text-sm text-slate-900 tracking-tight">{c.name}</span>
                {c.issuer && <p className="text-slate-500 mt-0.5">Issued by {c.issuer}</p>}
              </div>
              <span className="text-slate-500 font-mono text-[11px]">{c.date || 'Year N/A'}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-slate-400 italic bg-white p-4 rounded-xl border border-slate-200">
          No earned certifications listed in this optimization.
        </p>
      )}

      {suggested.length > 0 && (
        <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-xl space-y-2 text-xs">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5 text-xs uppercase tracking-wider">
            <Award className="w-4 h-4 text-[#0284C7] shrink-0" />
            Suggested Credentials for Future Learning
          </span>
          <div className="space-y-2">
            {suggested.map((s, idx) => (
              <div key={idx} className="bg-white p-3 rounded-lg border border-slate-200 shadow-2xs">
                <span className="font-semibold text-[#0284C7] text-xs">{s.name}</span>
                {s.reason && <p className="text-slate-500 text-xs mt-0.5">{s.reason}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}