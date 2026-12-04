'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  Copy,
  Check,
  RotateCw,
  Sparkles,
  Camera,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
  LinkedinProfile,
  ScoreReport,
  ProfileOptimizationMakeover,
} from '@/types/linkedin';

interface LinkedInDashboardProps {
  profile: LinkedinProfile;
  scoreReport: ScoreReport | null;
  reportHistory: ScoreReport[];
  isEvaluating?: boolean;
  isOptimizing: boolean;
  onBack: () => void;
  onReevaluate?: (role: string, level: string, profileKey: string) => Promise<void>;
  onGenerateMakeover: () => Promise<void>;
}

export const LinkedInDashboard: React.FC<LinkedInDashboardProps> = ({
  profile,
  scoreReport,
  reportHistory,
  isEvaluating = false,
  isOptimizing,
  onBack,
  onReevaluate,
  onGenerateMakeover,
}) => {
  const [activeMainTab, setActiveMainTab] = useState<
    'scoring' | 'recommendations' | 'breakdown' | 'history' | 'profileData' | 'makeover'
  >('scoring');
  const [selectedAboutTone, setSelectedAboutTone] = useState<
    'executive' | 'storyDriven' | 'technicalProblemSolver'
  >('executive');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('headline');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-emerald-600 bg-emerald-50 border-emerald-200';
    if (score >= 75) return 'text-[#0284C7] bg-sky-50 border-sky-200';
    if (score >= 60) return 'text-amber-600 bg-amber-50 border-amber-200';
    if (score >= 40) return 'text-orange-600 bg-orange-50 border-orange-200';
    return 'text-rose-600 bg-rose-50 border-rose-200';
  };

  const getCategoryBadge = (cat?: string) => {
    switch (cat) {
      case 'EXCELLENT':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'GOOD':
        return 'bg-sky-100 text-sky-800 border-sky-200';
      case 'AVERAGE':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'NEEDS_IMPROVEMENT':
        return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'PROVISIONAL':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      default:
        return 'bg-rose-100 text-rose-800 border-rose-300';
    }
  };

  const selectedSection = scoreReport?.sections.find((s) => s.sectionId === selectedSectionId);

  return (
    <div className="max-w-[1240px] w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150 pb-20">
      {/* Top Bar with Back Button */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0284C7] transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Evaluate Another Profile</span>
        </button>
      </div>

      {/* Profile Top Banner Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div
          className="h-28 bg-gradient-to-r from-[#0284C7] via-indigo-700 to-slate-800 bg-cover bg-center"
          style={
            profile.backgroundPicture
              ? { backgroundImage: `url(${profile.backgroundPicture})` }
              : undefined
          }
        />
        <div className="px-6 pb-6 pt-0 relative">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-12 gap-4">
            <div className="w-24 h-24 rounded-full border-4 border-white bg-slate-800 text-white text-3xl font-bold flex items-center justify-center shadow-md overflow-hidden shrink-0">
              {profile.profilePictureUrl ? (
                <img src={profile.profilePictureUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span>{profile.fullName?.charAt(0) || 'U'}</span>
              )}
            </div>

            {/* Target Role & Career Level Badges */}
            {scoreReport && (
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="px-3 py-1 rounded-full bg-sky-50 text-[#0284C7] border border-sky-100 text-xs font-semibold">
                  Target: {scoreReport.targetJobRole}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                  {scoreReport.careerLevel || 'Entry-Level'}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3">
            <h2 className="text-xl font-bold text-slate-900">{profile.fullName}</h2>
            <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{profile.headline}</p>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 mt-1 flex-wrap">
              <span>{profile.location || 'Location Not Specified'}</span>
              <span>•</span>
              <span>{profile.industry || 'Technology'}</span>
              <span>•</span>
              <a
                href={profile.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[#0284C7] hover:underline inline-flex items-center gap-1"
              >
                <span>LinkedIn Profile</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {!scoreReport && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-900">
          No score report for this profile yet. Use <strong className="font-semibold">Evaluate Another Profile</strong> and run
          <strong className="font-semibold"> Scrape &amp; Evaluate</strong> with your target role and career level.
        </div>
      )}

      {/* Score Summary Banner */}
      {scoreReport && (
        <div className="bg-gradient-to-br from-slate-900 to-sky-950 text-white rounded-2xl p-6 shadow-md border border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-24 h-24 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex flex-col items-center justify-center p-2 text-center shrink-0">
                <span className="text-3xl font-black tracking-tight text-white font-mono">
                  {scoreReport.overallScore}
                </span>
                <span className="text-[10px] text-slate-300 uppercase tracking-widest font-semibold">OUT OF 100</span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold border uppercase tracking-wider ${getCategoryBadge(
                      scoreReport.scoreCategory
                    )}`}
                  >
                    {scoreReport.scoreCategory}
                  </span>
                  <span className="text-xs text-slate-300">
                    Data Coverage: <strong>{scoreReport.dataCoverageScore}%</strong>
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">Profile Optimization Score</h3>
                <p className="text-xs text-slate-300 max-w-md">
                  Evaluated against <strong>{scoreReport.targetJobRole}</strong> standards ({scoreReport.scoringProfile} weights).
                  Internal score calculated across 8 key section criteria.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dashboard Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1 flex gap-1 text-xs font-semibold overflow-x-auto">
        <button
          onClick={() => setActiveMainTab('scoring')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap cursor-pointer ${activeMainTab === 'scoring' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
        >
          1. 8-Section Score Cards
        </button>
        <button
          onClick={() => setActiveMainTab('recommendations')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap cursor-pointer ${activeMainTab === 'recommendations' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
        >
          2. Top Recommendations ({scoreReport?.topPriorities?.length || 0})
        </button>
        <button
          onClick={() => setActiveMainTab('makeover')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${activeMainTab === 'makeover'
              ? 'bg-gradient-to-r from-[#0284C7] to-indigo-600 text-white shadow-xs'
              : 'text-indigo-700 bg-indigo-50/80 hover:bg-indigo-100/80 border border-indigo-200'
            }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Makeover Studio (Copy & Paste)</span>
        </button>
        <button
          onClick={() => setActiveMainTab('breakdown')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap cursor-pointer ${activeMainTab === 'breakdown' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
        >
          3. Criteria Breakdown
        </button>
        <button
          onClick={() => setActiveMainTab('history')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap cursor-pointer ${activeMainTab === 'history' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
        >
          4. Score History ({reportHistory.length})
        </button>
        <button
          onClick={() => setActiveMainTab('profileData')}
          className={`py-2 px-4 rounded-lg transition whitespace-nowrap cursor-pointer ${activeMainTab === 'profileData' ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
        >
          5. Raw Data & Timeline
        </button>
      </div>

      {/* Tab 1: 8 Section Score Cards */}
      {activeMainTab === 'scoring' && scoreReport && (
        <div className="space-y-4">
          {/* Visual Assets & Branding Evaluation Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 font-bold text-sm flex items-center justify-center">
                    <Camera className="w-4 h-4" />
                  </span>
                  <h4 className="font-bold text-sm text-slate-900">
                    Visual Assets & Branding Evaluation
                  </h4>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time presence and credibility check for your Profile Photo and Cover Banner.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {profile.profilePictureUrl && profile.backgroundPicture ? (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Both Assets Verified
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    Action Needed On Visuals
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Profile Photo Details */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                      Profile Photo Evaluation
                    </span>
                    {profile.profilePictureUrl ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Available (95/100)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Missing (20/100)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {profile.profilePictureUrl
                      ? 'Professional headshot is present and visible. Having an active profile photo increases profile views up to 21x and connection acceptance by 9x.'
                      : 'No profile photo found. Profiles without photos are heavily penalized by LinkedIn search algorithms and ignored by 80% of recruiters.'}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-medium">Status</span>
                  {profile.profilePictureUrl ? (
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <span>●</span> Photo Verified
                    </span>
                  ) : (
                    <span className="text-rose-600 font-semibold flex items-center gap-1">
                      <span>●</span> Upload Headshot
                    </span>
                  )}
                </div>
              </div>

              {/* Cover Banner Details */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      Cover Banner Evaluation
                    </span>
                    {profile.backgroundPicture ? (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Available (90/100)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        Missing (25/100)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {profile.backgroundPicture
                      ? 'Custom background banner is active. It immediately reinforces your authority, niche specialization, and visual credibility.'
                      : `Cover banner is missing (default placeholder). A branded 1584x396 banner tailored to ${scoreReport.targetJobRole} provides strong recruiter appeal.`}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500 font-medium">Status</span>
                  {profile.backgroundPicture ? (
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <span>●</span> Banner Verified
                    </span>
                  ) : (
                    <span className="text-amber-700 font-semibold flex items-center gap-1">
                      <span>●</span> Add Custom Banner
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 8 Section Score Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {scoreReport.sections.map((sec) => (
              <div
                key={sec.sectionId}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-sm text-slate-900">{sec.sectionName}</h4>
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                          Weight: {sec.weight}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Contributes <strong>{sec.weightedContribution}</strong> / {sec.weight} pts to overall score
                      </p>
                    </div>
                    <div
                      className={`px-2.5 py-1 rounded-lg border font-mono font-bold text-sm ${getScoreColor(
                        sec.sectionScore
                      )}`}
                    >
                      {sec.sectionScore}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs">
                    {sec.strengths[0] && (
                      <p className="text-emerald-700 bg-emerald-50/70 p-2 rounded-lg border border-emerald-100 flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{sec.strengths[0]}</span>
                      </p>
                    )}
                    {sec.weaknesses[0] && (
                      <p className="text-amber-800 bg-amber-50/70 p-2 rounded-lg border border-amber-100 flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{sec.weaknesses[0]}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">{sec.criteria.length} criteria evaluated</span>
                  <button
                    onClick={() => {
                      setSelectedSectionId(sec.sectionId);
                      setActiveMainTab('breakdown');
                    }}
                    className="text-[#0284C7] hover:text-[#0369a1] font-semibold cursor-pointer"
                  >
                    View Criteria Details →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Top Prioritized Recommendations */}
      {activeMainTab === 'recommendations' && scoreReport && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <h3 className="font-bold text-sm text-slate-900 mb-1">Prioritized Action Items</h3>
            <p className="text-xs text-slate-600">
              Ranked by expected impact on {scoreReport.targetJobRole} recruiter perception and section weighting.
            </p>
          </div>

          {scoreReport.topPriorities.length === 0 ? (
            <div className="bg-white p-8 rounded-xl text-center text-xs text-slate-500">
              No major weaknesses found! Profile meets current criteria.
            </div>
          ) : (
            scoreReport.topPriorities.map((rec, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400 font-bold">#{idx + 1}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 text-sky-800">
                      {rec.section}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${rec.priority === 'HIGH'
                          ? 'bg-rose-100 text-rose-800'
                          : rec.priority === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                    >
                      {rec.priority} Priority
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-900">{rec.issue}</h4>
                  <p className="text-xs text-slate-600">{rec.reason}</p>
                </div>

                <div className="bg-sky-50/60 p-3 rounded-lg border border-sky-100 text-xs text-sky-900">
                  <strong>Action:</strong> {rec.suggestedAction}
                </div>

                {rec.proposedContent && (
                  <div className="bg-slate-900 text-slate-100 p-3 rounded-lg text-xs space-y-2">
                    <div className="flex items-center justify-between text-slate-400 text-[10px] font-semibold">
                      <span>PROPOSED TEXT / TEMPLATE</span>
                      <button
                        onClick={() => handleCopyText(rec.proposedContent!, rec.recommendationId)}
                        className="text-[#0284C7] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        {copiedId === rec.recommendationId ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400 font-bold">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Text</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="font-mono text-xs whitespace-pre-line">{rec.proposedContent}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Criteria Breakdown */}
      {activeMainTab === 'breakdown' && scoreReport && (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {scoreReport.sections.map((sec) => (
              <button
                key={sec.sectionId}
                onClick={() => setSelectedSectionId(sec.sectionId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition border cursor-pointer ${selectedSectionId === sec.sectionId
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
              >
                {sec.sectionName} ({sec.sectionScore})
              </button>
            ))}
          </div>

          {selectedSection && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{selectedSection.sectionName} Evaluation</h3>
                  <p className="text-xs text-slate-500">
                    Section weight: {selectedSection.weight}% • Coverage: {selectedSection.coverageScore}%
                  </p>
                </div>
                <div
                  className={`px-4 py-2 rounded-xl border text-xl font-mono font-bold ${getScoreColor(
                    selectedSection.sectionScore
                  )}`}
                >
                  {selectedSection.sectionScore} / 100
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Criteria Evaluation</h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedSection.criteria.map((c) => (
                    <div key={c.criterionId} className="p-3.5 space-y-1.5 hover:bg-slate-50/50 transition">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-slate-900">{c.criterionName}</span>
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                            Weight: {c.criterionWeight}%
                          </span>
                          <span className="text-[10px] bg-sky-50 text-[#0284C7] px-1.5 py-0.5 rounded font-mono">
                            {c.evaluationSource}
                          </span>
                        </div>
                        <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${getScoreColor(c.score)}`}>
                          {c.score} / 100
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{c.rationale}</p>
                      {c.evidence.length > 0 && (
                        <p className="text-[11px] text-slate-500 italic bg-slate-50 p-1.5 rounded border border-slate-100">
                          Evidence: &ldquo;{c.evidence[0].quote}&rdquo;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Score History */}
      {activeMainTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-slate-900">Score & Evaluation History</h3>
          {reportHistory.length === 0 ? (
            <p className="text-xs text-slate-400">No previous reports recorded for this profile.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {reportHistory.map((rep) => (
                <div key={rep.reportId} className="py-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{rep.targetJobRole}</p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(rep.createdAt).toLocaleString()} • Profile: {rep.scoringProfile} • v{rep.scoringVersion}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${getCategoryBadge(rep.scoreCategory)}`}>
                      {rep.scoreCategory}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-lg border font-mono font-bold text-sm ${getScoreColor(
                        rep.overallScore
                      )}`}
                    >
                      {rep.overallScore}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 5: Profile Data & Raw JSON */}
      {activeMainTab === 'profileData' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Complete Raw JSON Payload (PostgreSQL)</h3>
              <button
                onClick={() => handleCopyText(JSON.stringify(profile.rawProfileData, null, 2), 'raw')}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer flex items-center gap-1.5"
              >
                {copiedId === 'raw' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Full JSON</span>
                  </>
                )}
              </button>
            </div>
            <pre className="bg-slate-950 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-[500px]">
              {JSON.stringify(profile.rawProfileData, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Tab 6: Profile Makeover Studio */}
      {activeMainTab === 'makeover' && scoreReport && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-[#0284C7] to-indigo-700 text-white rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold tracking-wide uppercase">
                  Copy & Paste Studio
                </span>
                <span className="text-sky-100 text-xs">
                  Target: <strong className="text-white">{scoreReport.targetJobRole}</strong>
                </span>
              </div>
              <h3 className="text-lg font-bold">Ready-to-Paste LinkedIn Makeover</h3>
              <p className="text-xs text-sky-100 mt-0.5 max-w-xl">
                Professional, recruiter-vetted headlines, full summaries, experience bullets, and search keywords tailored to land interviews for your target role.
              </p>
            </div>
            <button
              onClick={onGenerateMakeover}
              disabled={isOptimizing}
              className="px-4 py-2 bg-white text-[#0284C7] hover:bg-sky-50 font-semibold text-xs rounded-xl shadow-xs transition flex items-center gap-2 whitespace-nowrap self-stretch sm:self-auto justify-center cursor-pointer disabled:opacity-75"
            >
              {isOptimizing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
                  <span>Generating Fresh Content...</span>
                </>
              ) : (
                <>
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Regenerate Makeover</span>
                </>
              )}
            </button>
          </div>

          {!scoreReport.optimizationMakeover ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-sky-100 text-[#0284C7] mx-auto flex items-center justify-center text-xl">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900">Makeover Content Not Generated Yet</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                  Click below to generate high-converting headlines, a custom About section, and Google X-Y-Z experience bullets.
                </p>
              </div>
              <button
                onClick={onGenerateMakeover}
                disabled={isOptimizing}
                className="px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369a1] text-white font-semibold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                {isOptimizing ? 'Generating Makeover...' : 'Generate Profile Makeover Now'}
              </button>
            </div>
          ) : (
            <>
              {/* Section 1: Headline Studio */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-sky-100 text-[#0284C7] font-bold text-xs flex items-center justify-center">1</span>
                      <h4 className="font-bold text-sm text-slate-900">Headline Studio (Choose Your Style)</h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      LinkedIn max limit: 220 characters. Your current headline: &quot;{profile.headline || 'None'}&quot;
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Headline 1: Metric-Driven */}
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between space-y-3 hover:border-[#0284C7]/40 transition">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-[#0284C7] bg-sky-50 px-2 py-0.5 rounded border border-sky-100">
                          Option A: Impact & Metric
                        </span>
                        <span
                          className={`text-[10px] font-mono ${scoreReport.optimizationMakeover.headlines.metricDriven.length <= 220
                              ? 'text-slate-400'
                              : 'text-red-500 font-bold'
                            }`}
                        >
                          {scoreReport.optimizationMakeover.headlines.metricDriven.length}/220
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 leading-relaxed">
                        {scoreReport.optimizationMakeover.headlines.metricDriven}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        handleCopyText(
                          scoreReport.optimizationMakeover!.headlines.metricDriven,
                          'hl-metric'
                        )
                      }
                      className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${copiedId === 'hl-metric'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0284C7] hover:bg-[#0369a1] text-white shadow-xs'
                        }`}
                    >
                      {copiedId === 'hl-metric' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied to Clipboard!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Headline A</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Headline 2: Brand & Story */}
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between space-y-3 hover:border-purple-300 transition">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                          Option B: Brand & Mission
                        </span>
                        <span
                          className={`text-[10px] font-mono ${scoreReport.optimizationMakeover.headlines.brandStory.length <= 220
                              ? 'text-slate-400'
                              : 'text-red-500 font-bold'
                            }`}
                        >
                          {scoreReport.optimizationMakeover.headlines.brandStory.length}/220
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 leading-relaxed">
                        {scoreReport.optimizationMakeover.headlines.brandStory}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        handleCopyText(
                          scoreReport.optimizationMakeover!.headlines.brandStory,
                          'hl-story'
                        )
                      }
                      className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${copiedId === 'hl-story'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-purple-600 hover:bg-purple-700 text-white shadow-xs'
                        }`}
                    >
                      {copiedId === 'hl-story' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied to Clipboard!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Headline B</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Headline 3: Keyword Dense */}
                  <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 flex flex-col justify-between space-y-3 hover:border-indigo-300 transition">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                          Option C: Recruiter SEO
                        </span>
                        <span
                          className={`text-[10px] font-mono ${scoreReport.optimizationMakeover.headlines.keywordDense.length <= 220
                              ? 'text-slate-400'
                              : 'text-red-500 font-bold'
                            }`}
                        >
                          {scoreReport.optimizationMakeover.headlines.keywordDense.length}/220
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 leading-relaxed">
                        {scoreReport.optimizationMakeover.headlines.keywordDense}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        handleCopyText(
                          scoreReport.optimizationMakeover!.headlines.keywordDense,
                          'hl-keyword'
                        )
                      }
                      className={`w-full py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer ${copiedId === 'hl-keyword'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                        }`}
                    >
                      {copiedId === 'hl-keyword' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied to Clipboard!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Headline C</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 2: Complete About / Summary Rewrite */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-sky-100 text-[#0284C7] font-bold text-xs flex items-center justify-center">2</span>
                      <h4 className="font-bold text-sm text-slate-900">Complete About / Summary Rewrite</h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">Select a tone, preview formatting, and copy directly into your LinkedIn About section.</p>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                    <button
                      onClick={() => setSelectedAboutTone('executive')}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${selectedAboutTone === 'executive' ? 'bg-white text-[#0284C7] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Executive
                    </button>
                    <button
                      onClick={() => setSelectedAboutTone('storyDriven')}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${selectedAboutTone === 'storyDriven' ? 'bg-white text-purple-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Story-Driven
                    </button>
                    <button
                      onClick={() => setSelectedAboutTone('technicalProblemSolver')}
                      className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${selectedAboutTone === 'technicalProblemSolver'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      Tech Problem Solver
                    </button>
                  </div>
                </div>

                {(() => {
                  const aboutText =
                    scoreReport.optimizationMakeover.about[selectedAboutTone] ||
                    scoreReport.optimizationMakeover.about.executive;
                  return (
                    <div className="space-y-3">
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 relative">
                        <div className="flex items-center justify-between mb-3 text-xs">
                          <span className="font-semibold text-slate-600">
                            Tone: <strong className="text-slate-900 capitalize">{selectedAboutTone}</strong>
                          </span>
                          <span
                            className={`font-mono text-[11px] ${aboutText.length <= 2600 ? 'text-slate-500' : 'text-red-500 font-bold'
                              }`}
                          >
                            {aboutText.length} / 2,600 characters
                          </span>
                        </div>
                        <div className="whitespace-pre-line text-xs text-slate-800 leading-relaxed font-sans">
                          {aboutText}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          onClick={() => handleCopyText(aboutText, `about-${selectedAboutTone}`)}
                          className={`px-5 py-2.5 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${copiedId === `about-${selectedAboutTone}`
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#0284C7] hover:bg-[#0369a1] text-white shadow-xs'
                            }`}
                        >
                          {copiedId === `about-${selectedAboutTone}` ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>Copied Full Summary!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span>Copy This Summary to LinkedIn</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Section 3: High-Impact Experience Bullets */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-sky-100 text-[#0284C7] font-bold text-xs flex items-center justify-center">3</span>
                    <h4 className="font-bold text-sm text-slate-900">Experience Bullet Enhancements (Google X-Y-Z Formula)</h4>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    High-impact, quantified bullets following: &quot;Accomplished [X] as measured by [Y], by doing [Z]&quot;.
                  </p>
                </div>

                <div className="space-y-4">
                  {scoreReport.optimizationMakeover.experienceBullets.map((exp, idx) => {
                    const bulletText = exp.enhancedBullets.map((b) => `• ${b}`).join('\n');
                    return (
                      <div key={idx} className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h5 className="font-bold text-sm text-slate-900">{exp.roleTitle}</h5>
                            <p className="text-xs text-slate-500">{exp.company}</p>
                          </div>
                          <button
                            onClick={() => handleCopyText(bulletText, `exp-${idx}`)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${copiedId === `exp-${idx}`
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 shadow-xs'
                              }`}
                          >
                            {copiedId === `exp-${idx}` ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Bullets Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Role Bullets</span>
                              </>
                            )}
                          </button>
                        </div>
                        <ul className="space-y-1.5 text-xs text-slate-700 pl-1">
                          {exp.enhancedBullets.map((b, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-2">
                              <span className="text-[#0284C7] mt-0.5 font-bold">•</span>
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 4: Recruiter SEO & Skill Gap Analysis */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-sky-100 text-[#0284C7] font-bold text-xs flex items-center justify-center">4</span>
                      <h4 className="font-bold text-sm text-slate-900">Recruiter SEO & Skill Gap Checklist</h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Top search keywords recruiters query on LinkedIn Recruiter for {scoreReport.targetJobRole}.
                    </p>
                  </div>
                  {scoreReport.optimizationMakeover.seoKeywords.recommendedToInclude.length > 0 && (
                    <button
                      onClick={() =>
                        handleCopyText(
                          scoreReport.optimizationMakeover!.seoKeywords.recommendedToInclude.join(', '),
                          'skills-all'
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${copiedId === 'skills-all'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0284C7] hover:bg-[#0369a1] text-white shadow-xs'
                        }`}
                    >
                      {copiedId === 'skills-all' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Skills Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy All Recruiter Skills</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {/* Found Skills */}
                  <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-2">
                    <h5 className="font-bold text-xs text-emerald-800 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Found On Your Profile ({scoreReport.optimizationMakeover.seoKeywords.presentKeywords.length})</span>
                    </h5>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {scoreReport.optimizationMakeover.seoKeywords.presentKeywords.length > 0 ? (
                        scoreReport.optimizationMakeover.seoKeywords.presentKeywords.map((k, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 bg-white text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-medium shadow-2xs"
                          >
                            {k}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-slate-500 italic">No exact target role skills identified yet.</p>
                      )}
                    </div>
                  </div>

                  {/* Missing Recommended Skills */}
                  <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4 space-y-2">
                    <h5 className="font-bold text-xs text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        High-Rank Recruiter Keywords to Add ({scoreReport.optimizationMakeover.seoKeywords.missingKeywords.length})
                      </span>
                    </h5>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {scoreReport.optimizationMakeover.seoKeywords.missingKeywords.length > 0 ? (
                        scoreReport.optimizationMakeover.seoKeywords.missingKeywords.map((k, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 bg-white text-amber-800 border border-amber-200 rounded-lg text-[11px] font-medium shadow-2xs"
                          >
                            + {k}
                          </span>
                        ))
                      ) : (
                        <p className="text-xs text-emerald-600 font-medium">
                          Excellent coverage! You have all major core skills listed.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
