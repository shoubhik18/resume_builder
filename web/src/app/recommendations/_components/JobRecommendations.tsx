import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context';
import { RecommendationJob } from '@/types/resume';
import { getSavedJobIds, toggleSavedJobId, getBuilderResume, listBuilderResumes } from '@/services/storage';
import { BuilderResume } from '@/types/resume';
import { apiGetJobRecommendations, apiListResumes } from '@/services/api';
import { hasStoredAtsScore, storedAtsLabel } from '@/lib/ats/stored-score';
import { formatDate } from '@/lib/utils';
import { GlideSelect } from '@/components/common/GlideSelect';
import { JobDetailModal, JobModalJob } from '@/components/jobs';
import {
  Briefcase,
  Search,
  MapPin,
  Bookmark,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';

/** Why the list could not be shown: the matching service is down, or another failure. */
type LoadProblem = 'unavailable' | 'error' | 'no_keys' | 'rate_limited' | null;

interface Props {
  resumeId?: string;
}

export const JobRecommendations: React.FC<Props> = ({ resumeId }) => {
  const pathname = usePathname();
  const { navigateTo, addNotification } = useApp();

  const [jobs, setJobs] = useState<RecommendationJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [jobTypeFilter, setJobTypeFilter] = useState<string>('All');
  const [workModeFilter, setWorkModeFilter] = useState<string>('All');
  const [experienceFilter, setExperienceFilter] = useState<string>('All');
  const [savedOnlyFilter, setSavedOnlyFilter] = useState<boolean>(false);
  const [savedJobIds, setSavedJobIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(6);
  const [selectedJobForModal, setSelectedJobForModal] = useState<RecommendationJob | null>(null);
  const [allResumes, setAllResumes] = useState<BuilderResume[]>([]);
  const [activeResume, setActiveResume] = useState<BuilderResume | null>(null);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [loadProblem, setLoadProblem] = useState<LoadProblem>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [publishersUsed, setPublishersUsed] = useState<string[]>([]);

  const [resumesLoading, setResumesLoading] = useState(true);

  // Active resume data for context banner
  const atsLabel = storedAtsLabel(activeResume);
  const atsConfirmed = hasStoredAtsScore(activeResume) && !confirmationRequired;

  // The banner and switcher read the user's resumes from the API, which carries each
  // resume's real confirmation status. The local cache is only a fallback when the API fails.
  useEffect(() => {
    let isMounted = true;
    setResumesLoading(true);
    apiListResumes().then(({ resumes, error }) => {
      if (!isMounted) return;
      const list = error ? listBuilderResumes() : resumes;
      setAllResumes(list);
      const selected = resumeId
        ? list.find(r => r.id === resumeId) || getBuilderResume(resumeId)
        : (list.find(r => hasStoredAtsScore(r)) || list[0] || null);
      setActiveResume(selected);
      setResumesLoading(false);
    });
    return () => { isMounted = false; };
  }, [resumeId, pathname]);

  const targetResumeId = resumeId || activeResume?.id;

  useEffect(() => {
    let isMounted = true;
    if (!targetResumeId) {
      if (!resumesLoading) {
        setLoading(false);
        setJobs([]);
      }
      return;
    }
    async function loadJobs() {
      setLoading(true);
      setLoadProblem(null);
      try {
        const {
          jobs: backendJobs,
          error,
          confirmationRequired: needsConfirmation,
          unavailable,
          ingestionStatus,
          publishersUsed: pubs,
        } = await apiGetJobRecommendations(targetResumeId);
        if (isMounted) {
          setConfirmationRequired(Boolean(needsConfirmation));
          setPublishersUsed(pubs ?? []);
          let problem: LoadProblem = null;
          if (!needsConfirmation) {
            if (unavailable) problem = 'unavailable';
            else if (error) problem = 'error';
            else if (ingestionStatus === 'no_keys') problem = 'no_keys';
            else if (ingestionStatus === 'rate_limited') problem = 'rate_limited';
          }
          setLoadProblem(problem);
          setJobs(needsConfirmation || problem ? [] : backendJobs || []);
          setVisibleCount(6);
          setSavedJobIds(getSavedJobIds());
          setLoading(false);
        }
      } catch {
        if (isMounted) {
          setJobs([]);
          setLoadProblem('error');
          setSavedJobIds(getSavedJobIds());
          setLoading(false);
        }
      }
    }

    loadJobs();
    return () => { isMounted = false; };
  }, [targetResumeId, reloadKey, resumesLoading]);

  const handleToggleBookmark = (jobId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const isNowSaved = toggleSavedJobId(jobId);
    setSavedJobIds(getSavedJobIds());
    addNotification(
      isNowSaved ? 'Job Bookmarked' : 'Job Removed from Bookmarks',
      isNowSaved ? 'Saved to your bookmarked opportunities.' : 'Removed from saved jobs.',
      'info'
    );
  };

  const handleApply = (job: JobModalJob) => {
    const targetUrl = job.url || job.jobUrl || job.originalJobUrl;
    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      addNotification(
        'Application URL Missing',
        `No direct portal URL is configured for ${job.company}. Direct contact details provided in Job Details.`,
        'warning'
      );
    }
  };

  const handleTailorResume = (job: JobModalJob) => {
    setSelectedJobForModal(null);
    try {
      const jdPayload = [
        job.title ? `Role Title: ${job.title}` : '',
        job.company ? `Company: ${job.company}` : '',
        job.summary || job.jobSummary || '',
        job.matchedSkills && job.matchedSkills.length > 0 ? `Required Competencies: ${job.matchedSkills.join(', ')}` : '',
      ].filter(Boolean).join('\n\n');
      sessionStorage.setItem('gethired_tailor_jd', jdPayload);
      sessionStorage.setItem('gethired_tailor_role', job.title || 'Target Job');
    } catch { }

    if (!activeResume?.id) {
      addNotification('Resume Required', 'Choose a confirmed resume before tailoring.', 'warning');
      return;
    }
    navigateTo('builder', { resumeId: activeResume.id });
    addNotification(
      'Editor Ready for Tailoring',
      `Aligning keywords for ${job.title} at ${job.company}.`,
      'info'
    );
  };

  // Filter pipeline
  const filteredJobs = jobs.filter(j => {
    if (savedOnlyFilter && !savedJobIds.includes(j.id)) return false;
    if (jobTypeFilter !== 'All' && j.jobType !== jobTypeFilter && j.employmentType !== jobTypeFilter) return false;
    if (workModeFilter !== 'All' && j.workMode !== workModeFilter) return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchTitle = (j.title || j.jobTitle || '').toLowerCase().includes(q);
      const matchCompany = (j.company || j.companyName || '').toLowerCase().includes(q);
      const matchSkills = (j.matchedSkills || []).some(s => s.toLowerCase().includes(q));
      if (!matchTitle && !matchCompany && !matchSkills) return false;
    }
    return true;
  });

  const displayedJobs = filteredJobs.slice(0, visibleCount);

  // Bookmarks are one saved list across pages; count only the ones in this list.
  const savedHereCount = jobs.filter(j => savedJobIds.includes(j.id)).length;

  // Employment types the loaded jobs actually have, in a stable order.
  const jobTypeOptions = Array.from(
    new Set(jobs.map(j => j.jobType || j.employmentType).filter((t): t is string => Boolean(t)))
  ).sort();

  const resetFilters = () => {
    setSearchQuery('');
    setJobTypeFilter('All');
    setWorkModeFilter('All');
    setSavedOnlyFilter(false);
  };

  const showList = !loading && !confirmationRequired && !loadProblem && jobs.length > 0;

  // Match badge styling & semantic label
  const getMatchBadge = (score: number) => {
    if (score >= 80) {
      return {
        label: 'Strong Match',
        bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-500'
      };
    }
    if (score >= 60) {
      return {
        label: 'Good Match',
        bg: 'bg-sky-50 text-sky-700 border-sky-200',
        dot: 'bg-[#0284C7]'
      };
    }
    if (score >= 40) {
      return {
        label: 'Partial Match',
        bg: 'bg-purple-50 text-purple-700 border-purple-200',
        dot: 'bg-purple-500'
      };
    }
    return {
      label: 'Low Match',
      bg: 'bg-slate-100 text-slate-700 border-slate-200',
      dot: 'bg-slate-400'
    };
  };

  return (
    // @container: layout switches follow the page's own width, which the sidebar narrows, not the viewport's.
    <div className="@container max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150 pb-24">
      {/* Active Resume Context Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs flex flex-col @4xl:flex-row @4xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284c7] shrink-0 mt-0.5">
            <Briefcase size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#0284c7] tracking-wider uppercase bg-sky-50 px-2 py-0.5 rounded">
                Matched Against Active Resume
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1" suppressHydrationWarning>
              {activeResume?.title || (resumesLoading ? 'Loading resume...' : 'Resume not found')}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Newest listings first. Only roles where at least four skills overlap with your resume are shown.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 min-w-0 @4xl:shrink-0">
          {/* Resume Switcher Dropdown */}
          {allResumes.length > 0 && (
            <div className="flex items-center gap-1.5 min-w-0 max-w-full">
              <span className="text-[11px] text-slate-500 font-medium shrink-0">Profile:</span>
              <GlideSelect
                className="min-w-0 max-w-full"
                options={[
                  ...allResumes.map(r => ({
                    value: r.id,
                    label: `${r.title} (${r.templateId})`
                  })),
                  { value: '__upload_new__', label: '+ Upload New Resume...' }
                ]}
                value={activeResume?.id || ''}
                onChange={(newId) => {
                  if (newId === '__upload_new__') {
                    navigateTo('upload');
                  } else {
                    navigateTo('recommendations', { resumeId: newId });
                  }
                }}
                menuWidth={240}
                size="sm"
              />
            </div>
          )}

          <div className="px-3 py-1 bg-slate-50 rounded-xl border border-slate-200 text-center">
            <span className="text-[10px] text-slate-400 uppercase font-semibold block">ATS Readiness</span>
            <span className={`text-xs font-bold tabular-nums ${resumesLoading ? 'text-slate-400' : atsConfirmed ? 'text-emerald-600' : 'text-amber-600'}`} suppressHydrationWarning>
              {resumesLoading ? '—' : confirmationRequired ? 'Confirmation required' : atsLabel}
            </span>
          </div>

          <button
            onClick={() => navigateTo('upload')}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            + New Resume
          </button>
        </div>
      </div>

      {confirmationRequired && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm">
          Confirm this resume&apos;s experience level before matched jobs are available. The previous score is not the current ATS score.
        </div>
      )}

      {/* Filter and Search Bar */}
      {showList && (
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by job title, company, or key skill..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
              Newest first
            </span>
            <button
              onClick={() => setSavedOnlyFilter(prev => !prev)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors flex items-center gap-1.5 cursor-pointer ${savedOnlyFilter
                ? 'bg-sky-50 text-[#0284c7] border-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
            >
              <Bookmark size={13} className={savedOnlyFilter ? 'fill-[#0284c7]' : ''} />
              <span>Bookmarked ({savedHereCount})</span>
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Job Type */}
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="font-medium text-[11px]">Type:</span>
              <GlideSelect
                options={[
                  { value: 'All', label: 'All Types' },
                  ...jobTypeOptions.map(type => ({ value: type, label: type }))
                ]}
                value={jobTypeFilter}
                onChange={(val) => setJobTypeFilter(val)}
                menuWidth={130}
                size="sm"
              />
            </div>

            {/* Work Mode */}
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="font-medium text-[11px]">Work Mode:</span>
              <GlideSelect
                options={[
                  { value: 'All', label: 'All Modes' },
                  { value: 'Remote', label: 'Remote' },
                  { value: 'Hybrid', label: 'Hybrid' },
                  { value: 'On-site', label: 'On-site' }
                ]}
                value={workModeFilter}
                onChange={(val) => setWorkModeFilter(val)}
                menuWidth={130}
                size="sm"
              />
            </div>
          </div>

          <div className="text-slate-500 text-[11px] font-medium">
            Showing <span className="font-bold text-slate-800">{displayedJobs.length}</span> of {filteredJobs.length} roles
          </div>
        </div>
      </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs space-y-3">
          <Loader2 size={24} className="animate-spin text-[#0284C7] mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Finding jobs that match this resume...</p>
        </div>
      )}

      {/* Matching unavailable (503) or another failure */}
      {!loading && !confirmationRequired && loadProblem && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
          <AlertCircle size={32} className="mx-auto text-slate-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900">
            {loadProblem === 'unavailable'
              ? 'Job matching is temporarily unavailable'
              : loadProblem === 'no_keys'
                ? 'Job search is not configured yet'
                : loadProblem === 'rate_limited'
                  ? 'Too many live searches'
                  : "We couldn't load your recommended jobs"}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {loadProblem === 'unavailable'
              ? 'Please try again shortly.'
              : loadProblem === 'no_keys'
                ? 'Add JSearch or Adzuna API keys on the server to pull India listings (LinkedIn, Indeed, Foundit, and more via aggregators).'
                : loadProblem === 'rate_limited'
                  ? 'You have hit the hourly limit for live job searches. Cached results will appear when available—try again in a little while.'
                  : 'Something went wrong while loading recommendations. Check your connection and try again.'}
          </p>
          <button
            onClick={() => setReloadKey(k => k + 1)}
            className="mt-4 px-4 py-2 bg-sky-50 text-[#0284c7] text-xs font-semibold rounded-xl hover:bg-sky-100 cursor-pointer inline-flex items-center gap-1.5"
          >
            <RefreshCw size={13} />
            <span>Try Again</span>
          </button>
        </div>
      )}

      {/* No recommendations at all */}
      {!loading && !confirmationRequired && !loadProblem && jobs.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
          <Briefcase size={32} className="mx-auto text-slate-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900">No recommended jobs yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            {publishersUsed.length > 0
              ? `Searched ${publishersUsed.join(', ')} but no roles had at least four skills overlapping yours. Add more skills in the resume review or try again later.`
              : "No roles met the minimum of four overlapping skills yet. Broaden skills in your resume or check back as new India listings are ingested."}
          </p>
        </div>
      )}

      {/* Cards List */}
      {showList && (displayedJobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-2xs">
          <Briefcase size={32} className="mx-auto text-slate-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900">No matching jobs found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try adjusting your search keywords or resetting filters to view all recommendations.
          </p>
          <button
            onClick={resetFilters}
            className="mt-4 px-4 py-2 bg-sky-50 text-[#0284c7] text-xs font-semibold rounded-xl hover:bg-sky-100 cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedJobs.map(job => {
            const badge = getMatchBadge(job.matchScore);
            const isSaved = savedJobIds.includes(job.id);
            const matchedSkills = job.matchedSkills || [];
            const missingSkills = job.missingSkills || [];
            const matchReasons = (job.matchReasons || []).filter(Boolean);
            const employmentType = job.jobType || job.employmentType;
            // 'Other' is the parser's catch-all employment type, not worth showing on the card.
            const meta = [employmentType === 'Other' ? '' : employmentType, job.compensation].filter(Boolean) as string[];

            // Deterministic gradient from company name
            const getGradient = (name: string) => {
              const colors = [
                'from-sky-600 to-blue-600',
                'from-emerald-600 to-teal-600',
                'from-sky-700 to-blue-700',
                'from-sky-600 to-blue-700'
              ];
              const idx = (name || '').charCodeAt(0) % colors.length;
              return colors[idx];
            };

            return (
              <div
                key={job.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div className="flex flex-col @2xl:flex-row @2xl:items-start justify-between gap-4">
                  {/* Company Logo & Details */}
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-tr ${getGradient(job.company)} text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-xs`}
                    >
                      {(job.company || 'C')[0]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="font-semibold text-xs text-slate-600">{job.company}</span>
                        {job.publisher && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-[10px] font-bold uppercase tracking-wide text-sky-700 bg-sky-50 border border-sky-100 px-1.5 py-0.5 rounded">
                              {job.publisher}
                            </span>
                          </>
                        )}
                        {job.postedDate && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-[11px] text-slate-400">Found {formatDate(job.postedDate)}</span>
                          </>
                        )}
                      </div>
                      <h3 className="font-bold text-base text-slate-900 mt-0.5">
                        {job.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-slate-500">
                        {job.location && (
                          <span className="flex items-center gap-1">
                            <MapPin size={12} className="text-slate-400" />
                            <span>{job.location}</span>
                          </span>
                        )}
                        {meta.map((item, idx) => (
                          <React.Fragment key={item}>
                            {(idx > 0 || job.location) && <span>·</span>}
                            <span>{item}</span>
                          </React.Fragment>
                        ))}
                        {job.workMode && (
                          <>
                            {(meta.length > 0 || job.location) && <span>·</span>}
                            <span className="font-medium text-slate-700">{job.workMode}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Match Badge & Bookmark */}
                  <div className="flex items-center gap-2 shrink-0 self-start">
                    <div className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${badge.bg}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      <span>{badge.label} ({job.matchScore}%)</span>
                    </div>

                    <button
                      onClick={e => handleToggleBookmark(job.id, e)}
                      title={isSaved ? 'Remove Bookmark' : 'Bookmark Job'}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${isSaved
                        ? 'bg-sky-50 border-sky-200 text-[#0284c7]'
                        : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
                        }`}
                      aria-label="Bookmark job"
                    >
                      <Bookmark size={15} className={isSaved ? 'fill-[#0284c7]' : ''} />
                    </button>
                  </div>
                </div>

                {/* Summary */}
                {job.summary && (
                  <p className="text-xs text-slate-600 mt-3 leading-relaxed line-clamp-2">
                    {job.summary}
                  </p>
                )}

                {/* Why it matches */}
                {matchReasons.length > 0 && (
                  <ul className="mt-2.5 space-y-1">
                    {matchReasons.slice(0, 2).map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-600">
                        <CheckCircle2 size={13} className="text-emerald-600 shrink-0 mt-px" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Matched vs Missing Skills Chips */}
                <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-col gap-1.5">
                    {matchedSkills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 mr-1">Matched:</span>
                        {matchedSkills.slice(0, 4).map((s, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            {s}
                          </span>
                        ))}
                        {matchedSkills.length > 4 && (
                          <span className="text-[11px] text-slate-400">+{matchedSkills.length - 4} more</span>
                        )}
                      </div>
                    )}
                    {missingSkills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 mr-1">Missing:</span>
                        {missingSkills.slice(0, 3).map((s, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded text-[11px] font-medium bg-white text-slate-700 border border-slate-200"
                          >
                            {s}
                          </span>
                        ))}
                        {missingSkills.length > 3 && (
                          <span className="text-[11px] text-slate-400">+{missingSkills.length - 3} more</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setSelectedJobForModal(job)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                    >
                      View Details
                    </button>
                    <button
                      onClick={() => handleApply(job)}
                      className="px-4 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-lg shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <span>Apply Now</span>
                      <ExternalLink size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {/* Load More Pagination Button */}
      {showList && visibleCount < filteredJobs.length && (
        <div className="text-center pt-4">
          <button
            onClick={() => setVisibleCount(prev => prev + 6)}
            className="px-5 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl shadow-2xs transition-colors cursor-pointer"
          >
            Load Next 6 Recommendations
          </button>
        </div>
      )}

      {/* Accessible Job Detail Modal */}
      {selectedJobForModal && (
        <JobDetailModal
          job={selectedJobForModal}
          detailId={selectedJobForModal.jobId || selectedJobForModal.id}
          onClose={() => setSelectedJobForModal(null)}
          onApply={handleApply}
          onTailorResume={handleTailorResume}
        />
      )}
    </div>
  );
};
