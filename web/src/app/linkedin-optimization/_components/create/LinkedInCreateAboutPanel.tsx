'use client';

import React, { useState } from 'react';
import { Check, Copy, HelpCircle, Loader2, RefreshCw } from 'lucide-react';
import type { AboutSection } from '@/types/linkedin-create';
import { copyTextWithFeedback } from '@/lib/linkedin/create-section-utils';

interface Props {
  about?: AboutSection;
  copiedId: string | null;
  setCopiedId: (id: string | null) => void;
  loadingAbout: boolean;
  onRegenerateAbout: () => void;
}

export function LinkedInCreateAboutPanel({
  about,
  copiedId,
  setCopiedId,
  loadingAbout,
  onRegenerateAbout,
}: Props) {
  const [aboutView, setAboutView] = useState<'concise' | 'detailed'>('concise');

  const body =
    aboutView === 'concise' ? about?.conciseVariant || '' : about?.detailedVariant || '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => setAboutView('concise')}
            className={`px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer ${
              aboutView === 'concise'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Concise (Mobile Friendly)
          </button>
          <button
            type="button"
            onClick={() => setAboutView('detailed')}
            className={`px-3 py-1.5 rounded-md font-medium transition-all cursor-pointer ${
              aboutView === 'detailed'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Detailed Story Narrative
          </button>
        </div>

        <button
          type="button"
          disabled={loadingAbout}
          onClick={onRegenerateAbout}
          className="inline-flex items-center gap-1.5 text-xs h-8 px-3 rounded-lg font-semibold border border-sky-200 text-[#0284C7] hover:bg-sky-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingAbout ? 'animate-spin' : ''}`} />
          {loadingAbout ? 'Regenerating...' : 'Regenerate About'}
        </button>
      </div>

      <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-2xs min-h-[140px]">
        {loadingAbout ? (
          <div className="py-12 flex flex-col items-center justify-center text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-[#0284C7] mb-2" />
            <p className="text-xs font-medium text-slate-600">
              Crafting a fresh, high-impact About narrative...
            </p>
          </div>
        ) : (
          <div className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
            {body || 'No About content for this variant.'}
          </div>
        )}
        <div className="pt-3 border-t border-slate-100 flex justify-end">
          <button
            type="button"
            disabled={loadingAbout || !body}
            onClick={() => copyTextWithFeedback(body, 'about', setCopiedId)}
            className={`inline-flex items-center gap-1.5 text-xs h-8 px-3 rounded-lg font-semibold border transition cursor-pointer disabled:opacity-50 ${
              copiedId === 'about'
                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {copiedId === 'about' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied Summary!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy {aboutView === 'concise' ? 'Concise' : 'Detailed'} Summary</span>
              </>
            )}
          </button>
        </div>
      </div>

      {(about?.missingInformationQuestions?.length ?? 0) > 0 && (
        <div className="p-4 bg-sky-50/70 border border-sky-200/80 rounded-xl text-xs text-sky-950 space-y-2">
          <span className="font-semibold flex items-center gap-1.5 text-sky-900 text-xs uppercase tracking-wider">
            <HelpCircle className="w-4 h-4 text-sky-600 shrink-0" />
            Executive Coaching: Missing Details to Elevate Impact
          </span>
          <ul className="list-disc list-inside space-y-1 pl-1 text-sky-900">
            {about!.missingInformationQuestions!.map((q, idx) => (
              <li key={idx} className="leading-relaxed">
                {q}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}