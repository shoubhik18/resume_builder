'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  apiGenerateLinkedInResumeOptimization,
  apiGetLinkedInResumeOptimization,
  apiListResumes,
  apiRegenerateLinkedInAbout,
} from '@/lib/api/api.service';
import { useApp } from '@/context/AppContext';
import type { BuilderResume } from '@/types/resume';
import type { LinkedInCreateOptimization } from '@/types/linkedin-create';
import { normalizeCreateOptimization } from '@/lib/linkedin/create-section-utils';
import { LinkedInCreateStudio } from './create/LinkedInCreateStudio';
import {
  DEFAULT_LINKEDIN_CAREER_LEVEL,
  mapResumeExperienceToCareerLevel,
  type LinkedInCareerLevel,
} from '@/lib/linkedin/career-level';
import { ChevronDown, FileText, Linkedin, Loader2, Sparkles } from 'lucide-react';

const fieldLabelClass = 'text-[10px] uppercase font-bold text-slate-500 tracking-wider';
const inputClass =
  'w-full text-sm font-medium bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:bg-white text-slate-800 transition shadow-2xs';

export function LinkedInCreateClient() {
  const router = useRouter();
  const { activeResumeId, activeResume, addNotification } = useApp();
  const [resumes, setResumes] = useState<BuilderResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(activeResumeId);
  const [targetRole, setTargetRole] = useState('');
  const [careerLevel, setCareerLevel] = useState<LinkedInCareerLevel>(DEFAULT_LINKEDIN_CAREER_LEVEL);
  const [optimization, setOptimization] = useState<LinkedInCreateOptimization | null>(null);
  const [loadingCopy, setLoadingCopy] = useState(false);
  const [loadingAbout, setLoadingAbout] = useState(false);
  const [profileUrl, setProfileUrl] = useState('');

  useEffect(() => {
    apiListResumes().then(({ resumes: list }) => {
      setResumes(list);
      if (!selectedResumeId && list.length) {
        setSelectedResumeId(activeResumeId || list[0].id);
      }
    });
  }, [activeResumeId, selectedResumeId]);

  const selectedResume = useMemo(
    () => resumes.find((r) => r.id === selectedResumeId) || activeResume,
    [resumes, selectedResumeId, activeResume]
  );

  useEffect(() => {
    if (selectedResume?.personal?.linkedin) {
      setProfileUrl(selectedResume.personal.linkedin);
    }
    if (selectedResume?.personal?.jobTitle) {
      setTargetRole(selectedResume.personal.jobTitle);
    }
    setCareerLevel(mapResumeExperienceToCareerLevel(selectedResume?.experienceLevel));
  }, [selectedResume]);

  const loadCachedOptimization = useCallback(async (resumeId: string) => {
    const { optimization: cached } = await apiGetLinkedInResumeOptimization(resumeId);
    setOptimization(normalizeCreateOptimization(cached as Record<string, unknown> | undefined));
  }, []);

  useEffect(() => {
    if (selectedResumeId) loadCachedOptimization(selectedResumeId);
  }, [selectedResumeId, loadCachedOptimization]);

  const handleGenerate = async () => {
    if (!selectedResumeId) return;
    setLoadingCopy(true);
    setOptimization(null);
    const { optimization: next, error } = await apiGenerateLinkedInResumeOptimization(
      selectedResumeId,
      targetRole.trim() || undefined
    );
    setLoadingCopy(false);
    if (error) {
      addNotification('LinkedIn copy failed', error, 'error');
      return;
    }
    setOptimization(normalizeCreateOptimization(next as Record<string, unknown> | undefined));
    addNotification('LinkedIn copy ready', 'Copy sections into your profile.', 'success');
  };

  const handleRegenerateAbout = async () => {
    if (!selectedResumeId) return;
    setLoadingAbout(true);
    const { optimization: row, error } = await apiRegenerateLinkedInAbout(
      selectedResumeId,
      targetRole.trim() || undefined
    );
    setLoadingAbout(false);
    if (error) {
      addNotification('About regenerate failed', error, 'error');
      return;
    }
    if (row?.about && optimization) {
      setOptimization({
        ...optimization,
        about: row.about as LinkedInCreateOptimization['about'],
      });
    }
  };

  const goEvaluateLiveProfile = () => {
    const params = new URLSearchParams();
    const url = profileUrl.trim();
    if (url) params.set('profileUrl', url);
    if (selectedResumeId) params.set('resumeId', selectedResumeId);
    if (targetRole.trim()) params.set('targetJobRole', targetRole.trim());
    if (careerLevel) params.set('careerLevel', careerLevel);
    router.push(`/linkedin-optimization/evaluate?${params.toString()}`);
  };

  return (
    <div className="max-w-[1240px] mx-auto w-full p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150 pb-20">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-50 text-[#0284C7] border border-sky-100">
            Create workflow
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Create LinkedIn copy
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
          Choose a resume, generate section copy, then use the profile studio below to copy into LinkedIn—or
          evaluate your live profile.
        </p>
      </header>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 pb-1 border-b border-slate-100">
          <div className="w-8 h-8 rounded-lg bg-sky-50 text-[#0284C7] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-slate-900">Source & generate</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-4 space-y-1.5">
            <label className={fieldLabelClass}>Resume</label>
            <div className="relative">
              <select
                className={`${inputClass} appearance-none pr-9 cursor-pointer text-xs font-semibold`}
                value={selectedResumeId || ''}
                onChange={(e) => setSelectedResumeId(e.target.value)}
              >
                {resumes.length === 0 ? (
                  <option value="">No resumes yet</option>
                ) : (
                  resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title || r.personal?.fullName || r.id.slice(0, 8)}
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label className={fieldLabelClass}>Target role</label>
            <input
              className={inputClass}
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g. Full Stack Developer"
            />
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <label className={fieldLabelClass}>LinkedIn URL (optional)</label>
            <input
              type="url"
              className={inputClass}
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/username"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={loadingCopy || !selectedResumeId}
              onClick={handleGenerate}
              className="w-full flex items-center justify-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#0284C7]/50 text-white rounded-xl py-2.5 text-sm font-semibold shadow-xs transition cursor-pointer disabled:cursor-not-allowed"
            >
              {loadingCopy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate
            </button>
          </div>
        </div>
      </section>

      {loadingCopy && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-[#0284C7]" />
          <p className="text-sm font-medium text-slate-800">Generating LinkedIn sections…</p>
          <p className="text-xs text-slate-500">This can take up to a minute.</p>
        </div>
      )}

      {!loadingCopy && !optimization && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-16 flex flex-col items-center justify-center text-center px-6">
          <div className="w-14 h-14 rounded-2xl bg-sky-50 text-[#0284C7] flex items-center justify-center mb-4 shadow-2xs border border-sky-100">
            <Linkedin className="w-7 h-7" />
          </div>
          <p className="text-sm font-semibold text-slate-800">Profile studio</p>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md leading-relaxed">
            Run Generate to open the section navigator—headlines, about, skills, experience, projects, certifications,
            and education—with copy-ready layouts (no raw JSON).
          </p>
        </div>
      )}

      {!loadingCopy && optimization && (
        <LinkedInCreateStudio
          optimization={optimization}
          displayTargetRole={targetRole}
          profileUrl={profileUrl}
          loadingAbout={loadingAbout}
          onRegenerateAbout={handleRegenerateAbout}
          onEvaluate={goEvaluateLiveProfile}
        />
      )}
    </div>
  );
}