import React, { useState } from 'react';
import { Check, Loader2, Replace, Sparkles, X } from 'lucide-react';
import type { BuilderResume } from '@/types/resume';
import { apiSuggestAtsRewrites, type AtsRewrite, type AtsRewriteSection } from '@/services/api';
import { buildRewriteRequest, currentLines, rewritableIssues } from '@/lib/resume/ats-rewrites';

type Issue = { code?: string; section?: string; recommendation?: string; description?: string; title?: string };

interface Props {
  resumeId: string;
  resume: BuilderResume;
  section: AtsRewriteSection;
  issues: Issue[];
  jobDescription: string;
  /** Returns false when the item changed after the suggestion was made. */
  onReplace: (rewrite: AtsRewrite) => boolean;
}

function itemLabel(resume: BuilderResume, section: AtsRewriteSection, id: string): string {
  if (section === 'summary') return 'Professional summary';
  if (section === 'projects') return resume.projects.find((p) => p.id === id)?.title || 'Project';
  const exp = resume.experience.find((e) => e.id === id);
  return exp ? [exp.jobTitle, exp.company].filter(Boolean).join(' · ') : 'Role';
}

export const AtsRewritePanel: React.FC<Props> = ({ resumeId, resume, section, issues, jobDescription, onReplace }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rewrites, setRewrites] = useState<AtsRewrite[] | null>(null);
  const [status, setStatus] = useState<Record<string, 'replaced' | 'stale'>>({});

  const gaps = rewritableIssues(section, issues);
  if (gaps.length === 0) return null;

  const fetchRewrites = async () => {
    const request = buildRewriteRequest(resume, section, issues, jobDescription);
    if (!request.items.length) {
      setError('Add some text to this section first, then ask for rewrites.');
      return;
    }
    setLoading(true);
    setError(null);
    setStatus({});
    try {
      const result = await apiSuggestAtsRewrites(resumeId, request);
      if (result.error) {
        setError(result.error);
        setRewrites(null);
        return;
      }
      setRewrites(result.rewrites);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not get rewrites. Please try again.');
      setRewrites(null);
    } finally {
      setLoading(false);
    }
  };

  const replace = (rewrite: AtsRewrite) => {
    setStatus((prev) => ({ ...prev, [rewrite.id]: onReplace(rewrite) ? 'replaced' : 'stale' }));
  };

  const dismiss = (id: string) => setRewrites((prev) => (prev ? prev.filter((r) => r.id !== id) : prev));

  return (
    <div className="pt-2 border-t border-sky-100 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-slate-600 leading-snug">
          Get rewritten text for this section that closes these gaps, then replace it in one click.
        </p>
        <button
          type="button"
          onClick={fetchRewrites}
          disabled={loading}
          className="shrink-0 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0284C7] hover:bg-[#0369a1] rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
          <span>{loading ? 'Rewriting…' : rewrites ? 'Suggest again' : 'Suggest rewrites'}</span>
        </button>
      </div>

      {error && <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-2.5 py-1.5">{error}</p>}

      {rewrites && rewrites.length === 0 && !error && (
        <p className="text-[11px] text-slate-500">This section already reads well. The remaining gaps need details only you can add, such as real numbers or links.</p>
      )}

      {rewrites?.map((rewrite) => {
        const state = status[rewrite.id];
        const changedSince = !state && (() => {
          const now = currentLines(resume, section, rewrite.id);
          return !now || now.join('\n') !== rewrite.original.join('\n');
        })();
        return (
          <div key={rewrite.id} className="p-3 bg-white rounded-lg border border-slate-200/80 shadow-2xs space-y-2" data-testid="ats-rewrite-card">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-800 truncate">{itemLabel(resume, section, rewrite.id)}</span>
              {state === 'replaced' && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 flex items-center gap-1">
                  <Check size={10} /> Replaced
                </span>
              )}
            </div>
            <div className="grid gap-2">
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">Current</span>
                <ul className="space-y-0.5 text-[11px] text-slate-500 leading-snug list-disc pl-4">
                  {rewrite.original.map((line, i) => <li key={i}>{line}</li>)}
                </ul>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700 mb-0.5">Suggested</span>
                <ul className="space-y-0.5 text-[11px] text-slate-800 leading-snug list-disc pl-4">
                  {rewrite.suggested.map((line, i) => <li key={i}>{line}</li>)}
                </ul>
              </div>
            </div>
            {rewrite.rationale && <p className="text-[10px] text-slate-500 italic">{rewrite.rationale}</p>}
            {(state === 'stale' || changedSince) && (
              <p className="text-[10px] text-amber-800">This text changed after the suggestion was made. Click “Suggest again” for a fresh rewrite.</p>
            )}
            {state !== 'replaced' && (
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => dismiss(rewrite.id)}
                  className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md flex items-center gap-1 cursor-pointer"
                >
                  <X size={11} /> Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => replace(rewrite)}
                  disabled={state === 'stale' || changedSince}
                  className="px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Replace size={11} /> Replace
                </button>
              </div>
            )}
          </div>
        );
      })}

      {rewrites && rewrites.length > 0 && (
        <p className="text-[10px] text-slate-400">Check each suggestion before replacing. Undo restores the previous text.</p>
      )}
    </div>
  );
};
