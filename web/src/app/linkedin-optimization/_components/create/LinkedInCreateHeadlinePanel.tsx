'use client';

import React from 'react';
import { Check, Copy } from 'lucide-react';
import type { HeadlineSection } from '@/types/linkedin-create';
import { copyTextWithFeedback } from '@/lib/linkedin/create-section-utils';

interface Props {
  headline?: HeadlineSection;
  copiedId: string | null;
  setCopiedId: (id: string | null) => void;
}

export function LinkedInCreateHeadlinePanel({ headline, copiedId, setCopiedId }: Props) {
  const variants = headline?.variants ?? [];

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
          Recruiter SEO Headline Variants
        </h4>
        <span className="text-[11px] text-slate-500 font-mono">LinkedIn limit: 220 chars</span>
      </div>

      <div className="space-y-3">
        {variants.length === 0 ? (
          <p className="text-xs text-slate-500 italic bg-white p-4 rounded-xl border border-slate-200">
            No headline variants in this optimization.
          </p>
        ) : (
          variants.map((v, idx) => {
            const headlineId = `headline-${idx}`;
            const isCopied = copiedId === headlineId;
            const title = v.title || v.text || '';
            const charCount = v.characterCount ?? title.length;
            const isOptimalLength = charCount >= 90 && charCount <= 190;

            return (
              <div
                key={idx}
                className="p-4 bg-white border border-slate-200 rounded-xl hover:border-sky-300/80 transition-all space-y-2.5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#0284C7] bg-sky-50 px-2 py-0.5 rounded border border-sky-200/60">
                    {v.type || `Variant ${idx + 1}`}
                  </span>
                  <span
                    className={`text-[11px] font-mono font-medium ${
                      isOptimalLength ? 'text-emerald-700 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {charCount} / 220 chars
                  </span>
                </div>
                <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">{title}</p>
                {v.rationale && (
                  <p className="text-xs text-slate-500 leading-relaxed">{v.rationale}</p>
                )}
                <div className="pt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => copyTextWithFeedback(title, headlineId, setCopiedId)}
                    className={`inline-flex items-center gap-1.5 text-xs h-8 px-3 rounded-lg font-semibold border transition cursor-pointer ${
                      isCopied
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Headline</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {headline?.keywordRationale && (
        <div className="p-4 bg-slate-50/70 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
          <span className="font-semibold text-slate-800 block text-xs uppercase tracking-wider">
            Recruiter Boolean Search Strategy
          </span>
          <p className="leading-relaxed">{headline.keywordRationale}</p>
        </div>
      )}
    </div>
  );
}