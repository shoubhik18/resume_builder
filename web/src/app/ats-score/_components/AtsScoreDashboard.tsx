'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '@/context';
import { BuilderResume, SectionKey } from '@/types/resume';
import { apiGetResume, apiListResumes, apiGetStoredAnalysis, apiRecalculateStoredAnalysis, isServerResumeId, StoredAnalysis } from '@/lib/api';
import { invalidateOfficialAtsScore } from '@/lib/ats/official-ats-score';
import { getBuilderResume, listBuilderResumes } from '@/lib/storage';
import { analyzeResume, analyzeSectionATS, SectionATSAnalysis } from '@/lib/ats/ats.service';
import { formatAtsScoreDisplay, hasStoredAtsScore } from '@/lib/ats/stored-score';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Briefcase,
  FileText,
  Sparkles,
  Search,
  ExternalLink,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  TrendingUp,
  Award,
  Layers,
  BookOpen,
  Printer,
  Edit3,
  RefreshCw,
  Hash,
  Compass,
  Check,
  Plus,
  HelpCircle,
  UserCheck,
  Loader2,
  Circle
} from 'lucide-react';

interface Props {
  resumeId?: string;
}

const PRESET_JOB_DESCRIPTIONS = [
  {
    title: 'Frontend Engineer',
    jd: 'Looking for a Senior Frontend Engineer proficient in React, TypeScript, Next.js, Tailwind CSS, REST APIs, GraphQL, responsive design, testing (Jest/Vitest), CI/CD, performance optimization, and agile teamwork.'
  },
  {
    title: 'Full Stack Developer',
    jd: 'Seeking a Full Stack Developer experienced with TypeScript, Node.js, Express, PostgreSQL, React, Next.js, Docker, AWS, cloud architecture, system design, RESTful APIs, security, and unit testing.'
  },
  {
    title: 'Data Engineer / Scientist',
    jd: 'We need a Data Specialist proficient in Python, SQL, PostgreSQL, BigQuery, data pipelines, ETL, analytics, machine learning, cloud platforms, Docker, Git, and automated data quality validation.'
  },
  {
    title: 'Product / Tech Lead',
    jd: 'Hiring a Technical Lead to spearhead architecture, sprint planning, cross-functional roadmap execution, code reviews, mentoring engineers, agile delivery, performance metrics, and stakeholder alignment.'
  }
];

export const AtsScoreDashboard: React.FC<Props> = ({ resumeId }) => {
  const { navigateTo, userProfile, activeResume: contextResume, activeResumeId, addNotification } = useApp();

  const [allResumes, setAllResumes] = useState<BuilderResume[]>([]);
  const [selectedResume, setSelectedResume] = useState<BuilderResume | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [customJd, setCustomJd] = useState<string>('');
  const [selectedSectionKey, setSelectedSectionKey] = useState<string>('all');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  /** Authoritative score from GET /resumes/:id/analysis (after background qualitative rescore). */
  const [officialAtsScore, setOfficialAtsScore] = useState<number | null>(null);
  const [officialAnalysis, setOfficialAnalysis] = useState<StoredAnalysis | null>(null);

  // 1. Load list of all available user resumes
  useEffect(() => {
    let isMounted = true;

    async function loadResumeList() {
      // Local fallback first
      const local = listBuilderResumes().filter(r => isServerResumeId(r.id));
      if (isMounted && local.length > 0) {
        setAllResumes(local);
      }

      // Remote fetch
      try {
        const { resumes, error } = await apiListResumes();
        if (isMounted && !error && resumes && resumes.length > 0) {
          setAllResumes(resumes);
        }
      } catch {
        // use local
      }
    }

    loadResumeList();
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Resolve target resume by resumeId or activeResume
  useEffect(() => {
    let isMounted = true;
    const targetId = resumeId || activeResumeId;

    async function resolveTargetResume() {
      setLoading(true);

      if (targetId && isServerResumeId(targetId)) {
        try {
          const { resume } = await apiGetResume(targetId);
          if (isMounted && resume) {
            setSelectedResume(resume);
          }
        } catch {
          const local = getBuilderResume(targetId);
          if (local && isMounted) setSelectedResume(local);
        }
      } else if (contextResume) {
        setSelectedResume(contextResume);
      } else if (allResumes.length > 0) {
        setSelectedResume(allResumes[0]);
      } else {
        const localAll = listBuilderResumes().filter(r => isServerResumeId(r.id));
        if (localAll.length > 0) {
          setSelectedResume(localAll[0]);
        } else {
          setSelectedResume(null);
        }
      }

      if (isMounted) setLoading(false);
    }

    resolveTargetResume();
    return () => {
      isMounted = false;
    };
  }, [resumeId, activeResumeId, contextResume, allResumes.length]);

  // Refresh official score (initial confirm may be superseded by background AI rescore).
  useEffect(() => {
    const id = selectedResume?.id;
    if (!id || !isServerResumeId(id)) {
      setOfficialAtsScore(null);
      setOfficialAnalysis(null);
      return;
    }
    let cancelled = false;
    invalidateOfficialAtsScore(id);
    async function pullOfficial() {
      try {
        const stored = await apiGetStoredAnalysis(id);
        if (cancelled) return;
        if (stored.scoreStatus === 'confirmed') {
          setOfficialAnalysis(stored);
          setOfficialAtsScore(stored.score);
        }
        const fresh = await apiRecalculateStoredAnalysis(id);
        if (cancelled || fresh.scoreStatus !== 'confirmed') return;
        setOfficialAnalysis(fresh);
        setOfficialAtsScore(fresh.score);
        if (fresh.score != null) invalidateOfficialAtsScore(id);
      } catch {
        // The stored score stays on screen when a rescore cannot finish.
      }
    }
    void pullOfficial();
    return () => {
      cancelled = true;
    };
  }, [selectedResume?.id]);

  // 3. Compute ATS Analysis
  const atsResult = useMemo(() => {
    if (!selectedResume) return null;
    return analyzeResume(selectedResume, customJd);
  }, [selectedResume, customJd]);

  // 4. Compute Granular Section Analyses
  const sectionAnalyses: SectionATSAnalysis[] = useMemo(() => {
    if (!selectedResume) return [];
    const keys: { key: string; title: string; officialKey: string }[] = [
      { key: 'personal', title: 'Personal & Contact Info', officialKey: 'contact' },
      { key: 'summary', title: 'Professional Summary', officialKey: 'summary' },
      { key: 'experience', title: 'Work Experience', officialKey: 'work' },
      { key: 'education', title: 'Education & Degrees', officialKey: 'education' },
      { key: 'skills', title: 'Core Competencies & Skills', officialKey: 'skills' },
      { key: 'projects', title: 'Projects & Portfolio', officialKey: 'projects' },
      { key: 'certifications', title: 'Certifications & Accreditations', officialKey: 'certificates' },
      { key: 'achievements', title: 'Key Achievements & Awards', officialKey: 'achievements' }
    ];
    const level = selectedResume.experienceLevel;
    const experiencedProfile = level === 'experienced' || level === 'senior';
    const officialByKey = new Map((officialAnalysis?.sectionScores || []).map((row) => [row.section, row]));

    return keys.map((item) => {
      const card = analyzeSectionATS(item.key, selectedResume, item.title);
      const official = officialByKey.get(item.officialKey);
      const awardsListed = (selectedResume.achievements || []).length > 0;
      const emptyCertificates = item.key === 'certifications' && (selectedResume.certifications || []).length === 0;
      const awardsOptional = item.key === 'achievements' && experiencedProfile;
      const optional = awardsOptional || Boolean(official?.optional) || (experiencedProfile && emptyCertificates);
      if (!optional && !official) return card;
      if (optional) {
        return {
          ...card,
          score: official && official.weight && official.weight > 0 ? Math.round(official.score) : 0,
          optional: true,
          officialWeight: official?.weight,
          rating: 'Optional',
          color: 'sky',
          tips: [],
          checks: [{
            label: awardsOptional
              ? (awardsListed
                ? 'Awards add a small bonus on top of the official score. Leaving this section empty does not lower it.'
                : 'Optional for an experienced profile. An empty awards section does not lower the score.')
              : item.key === 'certifications'
                ? 'Optional for this profile. A listed credential is scored. An empty section does not lower the score.'
                : 'This section is outside the official score for this experience level.',
            passed: true,
            weight: 0,
          }],
        };
      }
      return {
        ...card,
        score: Math.round(official!.score),
        officialWeight: official!.weight,
      };
    });
  }, [selectedResume, officialAnalysis]);

  // Refresh analysis handler
  const handleRefresh = async () => {
    if (!selectedResume?.id) return;
    setIsRefreshing(true);
    try {
      const [{ resume }, fresh] = await Promise.all([
        apiGetResume(selectedResume.id),
        apiRecalculateStoredAnalysis(selectedResume.id)
      ]);
      if (resume) {
        setSelectedResume(resume);
      }
      if (fresh.scoreStatus === 'confirmed') {
        setOfficialAnalysis(fresh);
        setOfficialAtsScore(fresh.score);
        invalidateOfficialAtsScore(selectedResume.id);
      }
      addNotification('ATS Score Updated', 'Successfully refreshed resume analysis metrics.', 'success');
    } catch {
      addNotification('Refresh Completed', 'Analyzed latest local resume state.', 'info');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleResumeChange = (newId: string) => {
    if (!newId || newId === selectedResume?.id) return;
    navigateTo('ats-score', { resumeId: newId });
  };

  const scoreConfirmed = hasStoredAtsScore(selectedResume) || officialAtsScore != null;
  const displayScore =
    officialAtsScore ??
    (hasStoredAtsScore(selectedResume) ? selectedResume.atsScore : null) ??
  (atsResult?.score ?? 0);

  // Color scoring helpers (hero uses backend score when confirmed)
  const score = displayScore;
  const scoreDisplayText = typeof displayScore === 'number' ? formatAtsScoreDisplay(displayScore) : '0';
  const isExcellent = score >= 80;
  const isGood = score >= 65 && score < 80;
  const isFair = score >= 50 && score < 65;

  const scoreBadgeBg = isExcellent
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : isGood
    ? 'bg-sky-50 text-[#0284C7] border-sky-200'
    : isFair
    ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-rose-50 text-rose-700 border-rose-200';

  const scoreRating = isExcellent
    ? 'Excellent'
    : isGood
    ? 'Good'
    : isFair
    ? 'Fair'
    : 'Needs Attention';

  const scoreSummary = isExcellent
    ? 'Your resume meets top ATS standards and is well-optimized for recruitment scanning algorithms.'
    : isGood
    ? 'Strong resume foundation with minor keyword and metric optimization opportunities.'
    : isFair
    ? 'Your resume will pass basic filters, but requires more quantified achievements and keyword density.'
    : 'Critical sections or keyword alignments are missing. Follow the recommendations below to improve visibility.';

  // If loading and no resume yet
  if (loading && !selectedResume) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6">
        <div className="w-12 h-12 border-4 border-slate-200 border-t-[#0284C7] rounded-full animate-spin mb-4" />
        <h3 className="text-lg font-bold text-slate-800">Analyzing ATS Compliance...</h3>
        <p className="text-sm text-slate-500 mt-1 max-w-md">
          Inspecting candidate metadata, section weights, keyword densities, and applicant tracking system criteria.
        </p>
      </div>
    );
  }

  // If no resumes exist at all
  if (!selectedResume) {
    return (
      <div className="max-w-4xl mx-auto py-12 px-4 sm:px-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center shadow-xs">
          <div className="w-16 h-16 bg-sky-50 text-[#0284C7] rounded-2xl flex items-center justify-center mx-auto mb-5 border border-sky-100">
            <ShieldCheck size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">No Resume Selected for ATS Analysis</h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            Upload or create a resume to see your real-time Applicant Tracking System (ATS) score, keyword matches, and personalized recommendations.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-8">
            <button
              onClick={() => navigateTo('upload')}
              className="px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0275B1] text-white text-sm font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <FileText size={16} />
              Upload Resume
            </button>
            <button
              onClick={() => navigateTo('templates')}
              className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Sparkles size={16} />
              Choose Template
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Quantified metrics calculation
  const metricRegex = /\b(\d+[%kKmMbB]?|\$\d+|\d+\+|\d+x)\b/;
  let quantifiedCount = 0;
  (selectedResume.experience || []).forEach(e => {
    if (metricRegex.test(e.description || '')) quantifiedCount++;
    (e.bullets || []).forEach(b => {
      if (metricRegex.test(b)) quantifiedCount++;
    });
  });
  (selectedResume.achievements || []).forEach(a => {
    if (metricRegex.test(a.description || '')) quantifiedCount++;
  });

  const allSkillsList: string[] = [];
  (selectedResume.skills || []).forEach(g => {
    (g.skills || []).forEach(s => {
      if (s.trim()) allSkillsList.push(s.trim());
    });
  });

  // Calculate circular stroke values
  const strokeDashoffset = 283 - (283 * Math.min(100, Math.max(0, score))) / 100;

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8 space-y-6">
      <button
        type="button"
        onClick={() => navigateTo('resumes')}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
      >
        <ArrowLeft size={14} />
        <span>Back to My Resumes</span>
      </button>

      {/* ================= HEADER BAR ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-50 text-[#0284C7] border border-sky-100">
                <ShieldCheck size={22} />
              </span>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  ATS Score & Optimization
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold border bg-slate-50 text-slate-600 border-slate-200">
                    Official score
                  </span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Real-time recruiter ATS parsing evaluation, keyword density scans, and structural audit.
                </p>
              </div>
            </div>
          </div>

          {/* Controls: Resume Selector, Refresh, Edit & Jobs */}
          <div className="flex flex-wrap items-center gap-2.5">
            {allResumes.length > 1 && (
              <div className="relative min-w-[200px]">
                <select
                  value={selectedResume.id}
                  onChange={(e) => handleResumeChange(e.target.value)}
                  className="w-full appearance-none pl-3 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0284C7] cursor-pointer"
                >
                  {allResumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title || 'Untitled Resume'} {r.personal?.jobTitle ? `(${r.personal.jobTitle})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            )}

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              title="Refresh ATS Analysis"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={isRefreshing ? 'animate-spin text-[#0284C7]' : ''} />
            </button>

            <button
              onClick={() => window.print()}
              title="Print / Save ATS Report"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Printer size={16} />
            </button>

            <button
              onClick={() => navigateTo('builder', { resumeId: selectedResume.id })}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Edit3 size={15} />
              Edit in Builder
            </button>

            <button
              onClick={() => navigateTo('recommendations', { resumeId: selectedResume.id })}
              className="px-3.5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0275B1] text-white text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Briefcase size={15} />
              Matched Jobs
            </button>
          </div>
        </div>

        {/* Candidate Context Pill */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <UserCheck size={14} className="text-[#0284C7]" />
              Candidate: {selectedResume.personal?.fullName || userProfile.firstName + ' ' + userProfile.lastName || 'Anonymous'}
            </span>
            {selectedResume.personal?.jobTitle && (
              <span className="text-slate-600">
                Target Role: <strong className="text-slate-800">{selectedResume.personal.jobTitle}</strong>
              </span>
            )}
            <span className="text-slate-400">|</span>
            <span>Resume: <strong className="text-slate-700">{selectedResume.title}</strong></span>
            <span className="text-slate-400">|</span>
            <span>Template: <strong className="capitalize text-slate-700">{selectedResume.templateId}</strong></span>
          </div>

          <div className="text-[11px] text-slate-400 font-mono">
            ID: {selectedResume.id.slice(0, 18)}...
          </div>
        </div>
      </div>

      {/* ================= HERO SCORE & TOP METRICS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Main Circular Score Card (5 Cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Overall Resume Score
              </span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${scoreBadgeBg}`}>
                {scoreRating}
              </span>
            </div>

            {/* Circular Gauge */}
            <div className="flex flex-col sm:flex-row items-center gap-6 my-2">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background Circle */}
                  <circle
                    cx="50"
                    cy="50"
                    r="45"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="9"
                  />
                  {/* Progress Circle */}
                  <circle
                    cx="50"
                    cy="50"
                    r="45"
                    fill="none"
                    stroke={isExcellent ? '#10B981' : isGood ? '#0284C7' : isFair ? '#F59E0B' : '#F43F5E'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray="283"
                    strokeDashoffset={strokeDashoffset}
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-4xl font-extrabold text-slate-900 tracking-tight tabular-nums">
                    {scoreDisplayText}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400 -mt-0.5">out of 100</span>
                </div>
              </div>

              <div className="flex-1 text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-900">
                  {isExcellent ? 'ATS-Optimized & Ready' : isGood ? 'Competitive ATS Ranking' : isFair ? 'Requires Improvements' : 'High Rejection Risk'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {scoreSummary}
                </p>

                {scoreConfirmed ? (
                  <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
                    <CheckCircle2 size={12} className="text-emerald-600" />
                    <span>Official Get Hired ATS score (confirmed after experience review)</span>
                  </div>
                ) : (
                  <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    <AlertTriangle size={12} className="text-amber-600" />
                    <span>Estimated score — complete the 8-step review to lock your official ATS score.</span>
                  </div>
                )}
                {officialAnalysis?.qualitativePending && (
                  <p className="mt-2 text-[11px] text-sky-800 flex items-center gap-1.5">
                    <Loader2 size={12} className="animate-spin" />
                    Refining your score… this can change slightly.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Quick summary footer */}
          {officialAnalysis?.readability && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-left">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">ATS readability (informational)</h4>
              <ul className="text-[11px] text-slate-600 space-y-1">
                <li>Standard sections detected: {officialAnalysis.readability.standardSectionCount} of 5 core blocks</li>
                <li>Jobs with parseable dates: {Math.round(officialAnalysis.readability.datedJobsFraction * 100)}%</li>
                <li>Contact email + phone: {officialAnalysis.readability.contactComplete ? 'Yes' : 'No'}</li>
                {officialAnalysis.readability.parserConfidence != null && (
                  <li>Parser confidence: {Math.round(officialAnalysis.readability.parserConfidence * 100)}%</li>
                )}
              </ul>
              <p className="text-[10px] text-slate-400 mt-2">This panel does not change your resume quality score.</p>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-center">
            <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
              <div className="text-[11px] text-slate-400 font-medium">Resume tip checks</div>
              <div className="text-base font-bold text-emerald-600 mt-0.5">
                {atsResult?.checks.filter(c => c.passed).length || 0} / {atsResult?.checks.length || 0}
              </div>
            </div>
            <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-100">
              <div className="text-[11px] text-slate-400 font-medium">Writing tips</div>
              <div className="text-base font-bold text-amber-600 mt-0.5">
                {atsResult?.suggestions.length || 0}
              </div>
            </div>
          </div>
        </div>

        {/* Writing tips. These cards are not the official ATS score. */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <p className="sm:col-span-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Resume tips — not the official score
          </p>
          {/* Card 1: Content Depth & Words */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <BookOpen size={16} className="text-[#0284C7]" />
                  Content Word Count
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  (atsResult?.totalWords || 0) >= 250 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  {(atsResult?.totalWords || 0) >= 250 ? 'Passed' : 'Needs Expansion'}
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {atsResult?.totalWords || 0}{' '}
                <span className="text-xs font-normal text-slate-400">words</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Recruiters and ATS parsers favor comprehensive resumes with ≥250 words of substantive experience.
              </p>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  (atsResult?.totalWords || 0) >= 250 ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, ((atsResult?.totalWords || 0) / 350) * 100)}%` }}
              />
            </div>
          </div>

          {/* Card 2: Measurable Impact */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <TrendingUp size={16} className="text-emerald-600" />
                  Measurable Metrics
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  quantifiedCount >= 2 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  {quantifiedCount >= 2 ? 'Strong Impact' : 'Low Metrics'}
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {quantifiedCount}{' '}
                <span className="text-xs font-normal text-slate-400">quantified data points</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Bullet points with numbers, percentages (%), or dollar impact receive 40% higher recruiter engagement.
              </p>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  quantifiedCount >= 2 ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, (quantifiedCount / 4) * 100)}%` }}
              />
            </div>
          </div>

          {/* Card 3: Skill Density */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <Layers size={16} className="text-sky-600" />
                  Core Skills Inventory
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  allSkillsList.length >= 6 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                }`}>
                  {allSkillsList.length >= 6 ? 'Rich Inventory' : 'Add More Skills'}
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {allSkillsList.length}{' '}
                <span className="text-xs font-normal text-slate-400">skills recorded</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Organized across {selectedResume.skills?.length || 0} category groupings for clean keyword parsing.
              </p>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  allSkillsList.length >= 6 ? 'bg-sky-500' : 'bg-amber-500'
                }`}
                style={{ width: `${Math.min(100, (allSkillsList.length / 10) * 100)}%` }}
              />
            </div>
          </div>

          {/* Card 4: Section Completeness */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-slate-400 text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  Core Sections
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                  {atsResult?.filledSections.length || 0} / 8 Key
                </span>
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-3 tabular-nums">
                {Math.round(((atsResult?.filledSections.length || 0) / 8) * 100)}%{' '}
                <span className="text-xs font-normal text-slate-400">complete</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Essential sections: Contact, Summary, Experience, Education, Skills, and Projects.
              </p>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0284C7] transition-all duration-500"
                style={{ width: `${Math.min(100, ((atsResult?.filledSections.length || 0) / 8) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ================= TARGET JOB DESCRIPTION KEYWORD MATCHER ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles size={18} className="text-[#0284C7]" />
              Target Job Keyword Matcher
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Paste a specific job posting or pick a role preset to test live keyword alignment against ATS filters.
            </p>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 font-medium mr-1">Presets:</span>
            {PRESET_JOB_DESCRIPTIONS.map((preset) => (
              <button
                key={preset.title}
                onClick={() => setCustomJd(preset.jd)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  customJd === preset.jd
                    ? 'bg-[#0284C7] text-white shadow-2xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {preset.title}
              </button>
            ))}
            {customJd && (
              <button
                onClick={() => setCustomJd('')}
                className="px-2 py-1 text-xs text-rose-600 hover:text-rose-700 underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Textarea */}
        <div className="relative">
          <textarea
            value={customJd}
            onChange={(e) => setCustomJd(e.target.value)}
            placeholder="Paste the target job description or requirements here to analyze recruiter keywords..."
            rows={3}
            className="w-full p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:bg-white transition-all resize-y"
          />
        </div>

        {/* Keyword Match Chips Results */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-100">
          {/* Matched Keywords */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 size={15} />
                Matched Keywords ({atsResult?.keywordHits.length || 0})
              </span>
              <span className="text-[11px] text-slate-400">Found in your resume</span>
            </div>

            {atsResult && atsResult.keywordHits.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {atsResult.keywordHits.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium"
                  >
                    <Check size={12} className="text-emerald-600" />
                    {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No direct keyword hits detected yet.</p>
            )}
          </div>

          {/* Missing Keywords */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                <AlertTriangle size={15} />
                Missing Target Keywords ({atsResult?.keywordMisses.length || 0})
              </span>
              <span className="text-[11px] text-slate-400">Consider adding to Skills/Experience</span>
            </div>

            {atsResult && atsResult.keywordMisses.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {atsResult.keywordMisses.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium"
                  >
                    <Plus size={12} className="text-amber-600" />
                    {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-600 font-medium">
                All identified target keywords are present in your resume!
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ================= SECTION-BY-SECTION GRANULAR BREAKDOWN ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers size={18} className="text-[#0284C7]" />
              Section-by-Section ATS Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect granular weights, missing criteria, and actionable tips for each individual section.
            </p>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto max-w-full">
            <button
              onClick={() => setSelectedSectionKey('all')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                selectedSectionKey === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({sectionAnalyses.length})
            </button>
            <button
              onClick={() => setSelectedSectionKey('needs_work')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                selectedSectionKey === 'needs_work'
                  ? 'bg-white text-amber-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Needs Improvement ({sectionAnalyses.filter(s => !s.optional && s.score < 80).length})
            </button>
          </div>
        </div>

        {/* Section Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sectionAnalyses
            .filter((s) => (selectedSectionKey === 'needs_work' ? !s.optional && s.score < 80 : true))
            .map((section) => {
              const secExcellent = !section.optional && section.score >= 80;
              const secGood = !section.optional && section.score >= 60 && section.score < 80;
              const secCardBg = section.optional || secExcellent
                ? 'border-slate-200 hover:border-slate-300'
                : 'border-amber-200 bg-amber-50/10';

              return (
                <div
                  key={section.sectionKey}
                  className={`bg-white rounded-xl border p-4.5 transition-all shadow-2xs flex flex-col justify-between ${secCardBg}`}
                >
                  <div>
                    {/* Header: Title & Score */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">{section.sectionTitle}</h4>
                        <span className="text-[11px] text-slate-400 capitalize">
                          {section.officialWeight && section.officialWeight > 0
                            ? `${Math.round(section.officialWeight)}% of the official score`
                            : section.optional
                              ? 'Not part of the official score'
                              : `Key: ${section.sectionKey}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                            section.optional
                              ? 'bg-slate-50 text-slate-600 border-slate-200'
                              : secExcellent
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : secGood
                              ? 'bg-sky-50 text-[#0284C7] border-sky-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {section.optional ? 'Optional' : `${section.score}%`}
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full mb-3.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          section.optional ? 'bg-slate-300' : secExcellent ? 'bg-emerald-500' : secGood ? 'bg-[#0284C7]' : 'bg-amber-500'
                        }`}
                        style={{ width: `${section.optional ? 100 : section.score}%` }}
                      />
                    </div>

                    {/* Check items */}
                    <div className="space-y-2 mb-3">
                      {section.checks.map((c, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs">
                          {c.passed ? (
                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                          )}
                          <span className={c.passed ? 'text-slate-700' : 'text-slate-800 font-medium'}>
                            {c.label}
                            {c.weight > 0 && (
                              <span className="text-[10px] text-slate-400 ml-1">({c.weight} pts)</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Section tips if any */}
                    {section.tips.length > 0 && (
                      <div className="mt-3 p-2.5 rounded-lg bg-amber-50/70 border border-amber-100 text-xs text-amber-800 space-y-1">
                        <span className="font-semibold block text-[11px] uppercase tracking-wider text-amber-900">
                          Recommended Fix:
                        </span>
                        {section.tips.map((tip, idx) => (
                          <p key={idx} className="leading-snug">
                            • {tip}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Jump to edit action */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {section.checks.filter(c => c.passed).length} of {section.checks.length} criteria met
                    </span>
                    <button
                      onClick={() => navigateTo('builder', { resumeId: selectedResume.id })}
                      className="text-xs font-semibold text-[#0284C7] hover:text-[#0275B1] inline-flex items-center gap-1 cursor-pointer"
                    >
                      Edit Section
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* ================= ACTIONABLE RECOMMENDATIONS ROADMAP ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
          <Award size={18} className="text-[#0284C7]" />
          Prioritized Optimization Roadmap
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Follow these ranked suggestions to push your ATS score into the top 10% tier.
        </p>

        <div className="space-y-3">
          {atsResult && atsResult.suggestions.length > 0 ? (
            atsResult.suggestions.map((suggestion, index) => {
              const isHigh = index === 0 || index === 1;
              return (
                <div
                  key={index}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isHigh
                      ? 'bg-rose-50/30 border-rose-200/80 text-rose-900'
                      : 'bg-slate-50/60 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 mt-0.5 ${
                        isHigh ? 'bg-rose-100 text-rose-800' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {isHigh ? 'High Impact' : 'Medium Impact'}
                    </span>
                    <p className="text-xs sm:text-sm font-medium leading-relaxed">
                      {suggestion}
                    </p>
                  </div>

                  <button
                    onClick={() => navigateTo('builder', { resumeId: selectedResume.id })}
                    className="self-end sm:self-center px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-700 hover:text-slate-900 shrink-0 transition-colors shadow-2xs cursor-pointer inline-flex items-center gap-1"
                  >
                    Fix in Builder
                    <ArrowRight size={12} />
                  </button>
                </div>
              );
            })
          ) : (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>Great job! No critical ATS deficiencies detected. Your resume is well positioned for recruiter shortlisting.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

