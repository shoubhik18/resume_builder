'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useApp, formatNotificationTime } from '@/context';
import { BuilderResume } from '@/types/resume';
import { deleteBuilderResume, getSavedJobIds } from '@/services/storage';
import {
  apiListResumes,
  apiDuplicateResume,
  apiDeleteResume,
  apiGetJobRecommendations,
} from '@/services/api';
import { hasStoredAtsScore, previousScoreLabel, storedAtsLabel } from '@/lib/ats/stored-score';
import {
  FileText,
  Upload,
  Briefcase,
  ArrowRight,
  Edit3,
  Clock,
  ShieldCheck,
  Search,
  Plus,
  LayoutTemplate,
  UserRound,
  Layers,
  Trash2,
  Copy,
  Activity,
  ChevronRight,
  Cloud,
} from 'lucide-react';

const PIPELINE_STAGES = [
  'Saved',
  'Applied',
  'Interview Scheduled',
  'Interview Completed',
  'Offer Received',
  'Rejected',
] as const;

function profileCompletionPercent(profile: {
  firstName?: string;
  lastName?: string;
  email?: string;
  imageUrl?: string | null;
}): number {
  const checks = [
    Boolean(profile.firstName?.trim()),
    Boolean(profile.lastName?.trim()),
    Boolean(profile.email?.trim()),
    Boolean(profile.imageUrl),
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}

export const HomeDashboard: React.FC = () => {
  const { navigateTo, userProfile, addNotification, showConfirmDialog, notifications } = useApp();
  const [resumes, setResumes] = useState<BuilderResume[]>([]);
  const [loading, setLoading] = useState(true);
  const [matchedJobsCount, setMatchedJobsCount] = useState(0);
  const [resumeFilter, setResumeFilter] = useState('');
  const [savedJobCount, setSavedJobCount] = useState(0);

  const loadData = async () => {
    setLoading(true);
    const { resumes: backendResumes } = await apiListResumes();
    setResumes(backendResumes || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    try {
      setSavedJobCount(getSavedJobIds().length);
    } catch {
      setSavedJobCount(0);
    }
  }, []);

  const latestResume = resumes[0];
  const jobsReady = hasStoredAtsScore(latestResume);
  const latestScoreLabel = storedAtsLabel(latestResume);
  const latestPreviousScore = previousScoreLabel(latestResume);

  const parsedCount = resumes.filter((r) => r.sourceType === 'uploaded').length;
  const builtCount = resumes.filter((r) => r.sourceType !== 'uploaded').length;
  const profilePct = profileCompletionPercent(userProfile);
  const displayName =
    [userProfile.firstName, userProfile.lastName].filter(Boolean).join(' ').trim() ||
    userProfile.firstName ||
    'Candidate';

  useEffect(() => {
    async function loadJobs() {
      if (!latestResume?.id || !hasStoredAtsScore(latestResume)) {
        setMatchedJobsCount(0);
        return;
      }
      try {
        // Scraped-job recommendations. Any failure (409, 503 or other) only hides the count:
        // no toast, and the rest of the dashboard is unaffected.
        const { jobs, error, confirmationRequired } = await apiGetJobRecommendations(latestResume.id);
        if (error || confirmationRequired) {
          setMatchedJobsCount(0);
          return;
        }
        const next = jobs || [];
        setMatchedJobsCount(next.length);
        if (next.length > 0) {
          const notifyKey = `gethired:job-match-notified:${latestResume.id}:${latestResume.atsScore ?? 'x'}`;
          let alreadyNotified = false;
          try {
            alreadyNotified = sessionStorage.getItem(notifyKey) === '1';
          } catch {
            /* ignore */
          }
          if (!alreadyNotified) {
            try {
              sessionStorage.setItem(notifyKey, '1');
            } catch {
              /* ignore */
            }
            const top = next[0];
            const topLabel = top?.title
              ? ` Top match: ${top.title}${top.matchScore != null ? ` (${top.matchScore}%)` : ''}.`
              : '';
            addNotification(
              'Job Matches Ready',
              `${next.length} recommended job${next.length === 1 ? '' : 's'} found for your resume.${topLabel}`,
              'success'
            );
          }
        }
      } catch {
        setMatchedJobsCount(0);
      }
    }
    loadJobs();
  }, [latestResume?.id, latestResume?.atsScore, latestResume?.scoreStatus]);

  const filteredResumes = useMemo(() => {
    const q = resumeFilter.trim().toLowerCase();
    if (!q) return resumes;
    return resumes.filter((r) => {
      const hay = `${r.title} ${r.personal?.fullName || ''} ${r.personal?.jobTitle || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [resumes, resumeFilter]);

  const recentActivity = notifications.slice(0, 6);

  const pipelineCounts: Record<(typeof PIPELINE_STAGES)[number], number> = {
    Saved: savedJobCount,
    Applied: 0,
    'Interview Scheduled': 0,
    'Interview Completed': 0,
    'Offer Received': 0,
    Rejected: 0,
  };

  const handleDuplicate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const { resume: dupBackend } = await apiDuplicateResume(id);
      if (dupBackend) {
        loadData();
        return;
      }
    } catch {
      /* ignore */
    }
    loadData();
  };

  const handleDelete = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    showConfirmDialog({
      title: 'Delete Resume?',
      message: `Are you sure you want to delete "${title}"? This action cannot be undone.`,
      confirmLabel: 'Delete Resume',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await apiDeleteResume(id);
        } catch {
          /* ignore */
        }
        deleteBuilderResume(id);
        loadData();
      },
    });
  };

  const openAtsAnalyzer = () => {
    if (latestResume?.id) {
      if (hasStoredAtsScore(latestResume)) {
        navigateTo('builder', { resumeId: latestResume.id });
      } else {
        navigateTo('review', { resumeId: latestResume.id });
      }
      return;
    }
    navigateTo('upload');
  };

  const openFindJobs = () => {
    if (jobsReady && latestResume?.id) {
      navigateTo('recommendations', { resumeId: latestResume.id });
    }
  };

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150">
      {/* Hero */}
      <section className="rounded-2xl border border-sky-100/80 bg-gradient-to-br from-sky-50/90 via-white to-white p-5 sm:p-7 shadow-2xs">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/80 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#0284C7]">
              <Cloud size={12} />
              <span>Career command center</span>
            </div>
            <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Welcome back, {displayName}
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Track resumes, ATS readiness, and matched roles from one place. Upload a PDF, refine in the
              studio, then explore jobs when your score is confirmed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('upload')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold shadow-xs shadow-sky-500/20 transition-colors cursor-pointer"
            >
              <Plus size={15} />
              <span>Create Resume</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('upload')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Upload size={15} />
              <span>Upload PDF / DOCX</span>
            </button>
            <button
              type="button"
              onClick={openAtsAnalyzer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-[#0284C7] border border-sky-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck size={15} />
              <span>ATS Analyzer</span>
            </button>
            <button
              type="button"
              onClick={openFindJobs}
              disabled={!jobsReady}
              title={jobsReady ? 'Open matched jobs' : 'Confirm experience level before matched jobs'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Briefcase size={15} />
              <span>Find Jobs{jobsReady && matchedJobsCount > 0 ? ` (${matchedJobsCount})` : ''}</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Resumes Created</span>
            <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 text-[#0284C7] flex items-center justify-center shrink-0">
              <FileText size={16} />
            </span>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {loading ? '—' : resumes.length}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {parsedCount} parsed · {builtCount} studio built
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Latest ATS Score</span>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck size={16} />
            </span>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {jobsReady ? latestScoreLabel : '—'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {jobsReady
                ? latestPreviousScore || 'Confirmed backend ATS score'
                : 'Run an ATS audit to get a score'}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Applications Tracked</span>
            <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
              <Layers size={16} />
            </span>
          </div>
          <div>
            <div className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {savedJobCount}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">0 in interview · 0 offers</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Profile Completion</span>
            <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <UserRound size={16} />
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-3xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                {profilePct}%
              </span>
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="text-[11px] font-semibold text-[#0284C7] hover:text-[#0369A1] inline-flex items-center gap-0.5 cursor-pointer"
              >
                Complete Profile
                <ArrowRight size={12} />
              </button>
            </div>
            <div className="mt-2.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0284C7] transition-all"
                style={{ width: `${profilePct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Application Pipeline */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Application Pipeline</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Saved jobs feed the first stage; full tracker stages ship later.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('recommendations')}
            className="text-xs font-semibold text-[#0284C7] hover:text-[#0369A1] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            Open Tracker
            <ArrowRight size={13} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {PIPELINE_STAGES.map((stage) => (
            <div
              key={stage}
              className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-3.5 text-center"
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 leading-tight">
                {stage}
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
                {pipelineCounts[stage]}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom: resumes + rail */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Your Cloud Resumes</h3>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Maintain role-specific resume versions, run ATS checks, or open the studio editor.
              </p>
            </div>
            <div className="relative w-full sm:w-56 shrink-0">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                value={resumeFilter}
                onChange={(e) => setResumeFilter(e.target.value)}
                placeholder="Filter resumes..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-100 focus:border-[#0284C7]"
              />
            </div>
          </div>

          <div className="min-h-[220px]">
            {loading ? (
              <div className="px-5 py-16 text-center text-xs text-slate-400 font-medium">Loading resumes…</div>
            ) : filteredResumes.length === 0 ? (
              <div className="px-5 py-12 flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mb-3">
                  <FileText size={22} />
                </div>
                <p className="text-sm font-semibold text-slate-800">
                  {resumes.length === 0 ? 'No resumes saved yet' : 'No resumes match this filter'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm">
                  Create a blank resume from templates or upload a PDF to start ATS scoring and job matching.
                </p>
                {resumes.length === 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                    <button
                      type="button"
                      onClick={() => navigateTo('templates')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer"
                    >
                      <LayoutTemplate size={14} />
                      Browse Templates
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('upload')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      <Upload size={14} />
                      Upload PDF / DOCX
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredResumes.slice(0, 8).map((r) => {
                  const atsReady = hasStoredAtsScore(r);
                  const scoreText = storedAtsLabel(r);
                  return (
                    <li
                      key={r.id}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => navigateTo('builder', { resumeId: r.id })}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 truncate">{r.title}</div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {r.sourceType === 'uploaded' ? 'Parsed Upload' : 'Interactive'}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${
                              atsReady
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-sky-50 border-sky-200 text-[#0284C7]'
                            }`}
                          >
                            {atsReady ? `ATS ${scoreText}%` : 'ATS pending'}
                          </span>
                          {r.personal?.jobTitle ? (
                            <span className="text-[11px] text-slate-400 truncate">{r.personal.jobTitle}</span>
                          ) : null}
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigateTo('builder', { resumeId: r.id })}
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#0284C7] hover:bg-sky-50 rounded-lg border border-sky-200 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1">
                            <Edit3 size={12} />
                            Edit
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={!atsReady}
                          title={atsReady ? 'View matched jobs' : 'Confirm experience level first'}
                          onClick={() => atsReady && navigateTo('recommendations', { resumeId: r.id })}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          Jobs
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDuplicate(r.id, e)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                          title="Duplicate"
                          aria-label="Duplicate resume"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(r.id, r.title, e)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                          aria-label="Delete resume"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {filteredResumes.length > 8 && (
            <div className="px-5 py-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigateTo('resumes')}
                className="text-xs font-semibold text-[#0284C7] hover:text-[#0369A1] inline-flex items-center gap-1 cursor-pointer"
              >
                View all {filteredResumes.length} resumes
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Activity size={14} className="text-[#0284C7] shrink-0" />
                <h3 className="text-sm font-bold text-slate-900">Recent Activity</h3>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Live log</span>
            </div>
            <div className="min-h-[140px]">
              {recentActivity.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Clock size={20} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    No activity recorded yet. Create a resume, run an ATS check, or track a job.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentActivity.map((n) => (
                    <li key={n.id} className="px-4 py-3">
                      <div className="text-xs font-semibold text-slate-800 line-clamp-1">{n.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{formatNotificationTime(n.createdAt)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Recommended Next Steps</h3>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => navigateTo(resumes.length ? 'resumes' : 'templates')}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/80 hover:bg-sky-50 px-3.5 py-3 text-left cursor-pointer transition-colors"
              >
                <span className="text-xs font-semibold text-sky-900">
                  {resumes.length ? 'Open your resumes library' : 'Build your first resume'}
                </span>
                <ChevronRight size={16} className="text-sky-700 shrink-0" />
              </button>
              <button
                type="button"
                onClick={openFindJobs}
                disabled={!jobsReady}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/80 hover:bg-emerald-50 px-3.5 py-3 text-left cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span className="text-xs font-semibold text-emerald-900">
                  Discover live jobs & compare resume fit
                </span>
                <ChevronRight size={16} className="text-emerald-700 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('settings')}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/80 hover:bg-amber-50 px-3.5 py-3 text-left cursor-pointer transition-colors"
              >
                <span className="text-xs font-semibold text-amber-950">
                  Finish candidate profile ({profilePct}%)
                </span>
                <ChevronRight size={16} className="text-amber-800 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
