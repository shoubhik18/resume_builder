import React from 'react';
import { Target, X, Sparkles, Loader2, FileUp, Plus } from 'lucide-react';

export interface BuilderAtsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  jobDescriptionInput: string;
  setJobDescriptionInput: (val: string) => void;
  jdFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleJdFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isExtractingJd: boolean;
  keywordResult: { keywordHits: string[]; keywordMisses: string[] };
  handleAddKeywordToSkills: (keyword: string) => void;
  confirmedAtsScore: number | null;
  scoreLabel: string;
  storedAts: {
    scoreStatus: string;
    sectionScores: Array<{ section: string; score: number }>;
    issues: Array<{ section?: string; recommendation?: string; description?: string; title?: string }>;
  };
  activeSection: string;
}

export const BuilderAtsDrawer: React.FC<BuilderAtsDrawerProps> = ({
  isOpen,
  onClose,
  jobDescriptionInput,
  setJobDescriptionInput,
  jdFileInputRef,
  handleJdFileUpload,
  isExtractingJd,
  keywordResult,
  handleAddKeywordToSkills,
  confirmedAtsScore,
  scoreLabel,
  storedAts,
  activeSection,
}) => {
  if (!isOpen) return null;

  return (
    <div className="absolute top-0 right-0 bottom-0 w-96 max-w-full bg-white border-l border-slate-200 shadow-2xl z-30 p-5 overflow-y-auto space-y-4 animate-in slide-in-from-right duration-150 no-print">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Target size={16} />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900">Tailor to Job & ATS Score</h3>
            <p className="text-[10px] text-slate-500">Align keywords to pass screening filters</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>

      {/* Target Job Description Keyword Matcher - Top Section */}
      <div className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Sparkles size={13} className="text-emerald-600" />
            <span>Target Role Requirements (JD)</span>
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="file"
              ref={jdFileInputRef}
              onChange={handleJdFileUpload}
              accept=".pdf,.txt,.md,.text"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jdFileInputRef.current?.click()}
              disabled={isExtractingJd}
              className="text-[11px] font-semibold text-emerald-700 bg-white hover:bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isExtractingJd ? (
                <>
                  <Loader2 size={11} className="animate-spin" />
                  <span>Parsing...</span>
                </>
              ) : (
                <>
                  <FileUp size={11} />
                  <span>Upload JD File</span>
                </>
              )}
            </button>
          </div>
        </div>
        <textarea
          rows={4}
          value={jobDescriptionInput}
          onChange={(e) => setJobDescriptionInput(e.target.value)}
          placeholder="Paste the job requirements/description here to calculate live keyword overlap..."
          className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed"
        />

        {/* Matched Keywords */}
        {keywordResult.keywordHits.length > 0 && (
          <div className="text-xs pt-1">
            <span className="text-emerald-700 font-semibold block mb-1">
              Matched In Your Resume ({keywordResult.keywordHits.length}):
            </span>
            <div className="flex flex-wrap gap-1">
              {keywordResult.keywordHits.map((kw, i) => (
                <span
                  key={i}
                  className="px-1.5 py-0.5 bg-emerald-100/70 text-emerald-800 rounded text-[10px] font-semibold border border-emerald-200"
                >
                  ✓ {kw}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Missing Keywords with 1-click addition */}
        {keywordResult.keywordMisses.length > 0 && (
          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-amber-800 font-bold text-xs">
                Missing JD Keywords ({keywordResult.keywordMisses.length}):
              </span>
              <span className="text-[10px] text-slate-400">Click to add to skills</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {keywordResult.keywordMisses.slice(0, 10).map((kw, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleAddKeywordToSkills(kw)}
                  className="px-2 py-0.5 bg-white text-amber-800 border border-amber-300 hover:bg-amber-100 hover:border-amber-400 rounded text-[10px] font-semibold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                  title={`Click to add "${kw}" to your skills section`}
                >
                  <Plus size={10} />
                  <span>{kw}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Score Ring / Bar */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
        <div className="text-3xl font-extrabold text-slate-900 tabular-nums">
          {confirmedAtsScore === null ? scoreLabel : confirmedAtsScore}
          <span className="text-slate-400 text-base">{confirmedAtsScore === null ? '' : '/100'}</span>
        </div>
        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            style={{ width: `${confirmedAtsScore ?? 0}%` }}
            className={`h-full rounded-full transition-all ${
              confirmedAtsScore !== null && confirmedAtsScore >= 80
                ? 'bg-emerald-500'
                : confirmedAtsScore !== null && confirmedAtsScore >= 50
                ? 'bg-amber-500'
                : 'bg-rose-500'
            }`}
          />
        </div>
        <p className="text-[11px] text-slate-500">
          {storedAts.scoreStatus === 'unavailable'
            ? 'The stored score could not be loaded.'
            : confirmedAtsScore === null
            ? 'Confirm the experience level before the backend ATS score is calculated.'
            : 'Confirmed backend ATS score.'}
        </p>
      </div>

      {storedAts.scoreStatus === 'confirmed' && storedAts.sectionScores.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-900">Section scores</h4>
          <ul className="space-y-1.5">
            {storedAts.sectionScores.map((section) => (
              <li key={section.section} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-700 capitalize">{section.section.replace(/_/g, ' ')}</span>
                <span className="font-semibold tabular-nums text-slate-900">{Math.round(section.score)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {storedAts.scoreStatus === 'confirmed' && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-900">Suggestions</h4>
          {(() => {
            const sectionKey = (activeSection || 'personal').toLowerCase();
            const sectionAware = storedAts.issues.filter((issue) => {
              const sec = String(issue.section || '').toLowerCase();
              if (!sec) return sectionKey === 'personal';
              if (sec.includes(sectionKey) || sectionKey.includes(sec)) return true;
              if (sectionKey === 'experience' && /experience|employment|work|intern/i.test(sec)) return true;
              if (sectionKey === 'education' && /educat|academic/i.test(sec)) return true;
              if (sectionKey === 'projects' && /project/i.test(sec)) return true;
              if (sectionKey === 'skills' && /skill/i.test(sec)) return true;
              if (sectionKey === 'summary' && /summary|overview/i.test(sec)) return true;
              if (sectionKey === 'personal' && /contact|personal|header/i.test(sec)) return true;
              return false;
            });
            const shown = sectionAware.length > 0 ? sectionAware : storedAts.issues.slice(0, 6);
            if (shown.length === 0) {
              return <p className="text-[11px] text-slate-500">No additional suggestions for this score.</p>;
            }
            return (
              <ul className="space-y-2">
                {shown.map((issue, index) => (
                  <li key={`${issue.section || 'section'}-${index}`} className="text-[11px] text-slate-700 leading-snug">
                    {issue.section ? (
                      <span className="font-semibold text-slate-800 capitalize">
                        {String(issue.section).replace(/_/g, ' ')}:{' '}
                      </span>
                    ) : null}
                    {issue.recommendation || issue.description || issue.title}
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        The lists above compare this resume with the pasted job description. They are not the ATS score.
      </p>
    </div>
  );
};
