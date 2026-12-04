'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, Loader2, Sparkles, AlertCircle, ArrowRight, Trash2 } from 'lucide-react';
import { LinkedinProfile } from '@/types/linkedin';
import { DEFAULT_LINKEDIN_CAREER_LEVEL } from '@/lib/linkedin/career-level';

interface LinkedInUrlInputProps {
  onScrape: (params: {
    profileUrl: string;
    targetJobRole: string;
    careerLevel: string;
    scoringProfile: string;
    resumeId?: string;
  }) => Promise<void>;
  savedProfiles: LinkedinProfile[];
  onSelectSavedProfile: (profile: LinkedinProfile) => void;
  onDeleteSavedProfile?: (profile: LinkedinProfile) => void;
  deletingProfileId?: number | null;
  isLoading: boolean;
  error: string | null;
  initialProfileUrl?: string;
  initialTargetJobRole?: string;
  initialCareerLevel?: string;
  resumeId?: string;
}

export const LinkedInUrlInput: React.FC<LinkedInUrlInputProps> = ({
  onScrape,
  savedProfiles,
  onSelectSavedProfile,
  onDeleteSavedProfile,
  deletingProfileId,
  isLoading,
  error,
  initialProfileUrl,
  initialTargetJobRole,
  initialCareerLevel,
  resumeId,
}) => {
  const [inputUrl, setInputUrl] = useState(initialProfileUrl ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [targetJobRole, setTargetJobRole] = useState(initialTargetJobRole ?? 'Full Stack Developer');
  const [careerLevel, setCareerLevel] = useState(initialCareerLevel ?? DEFAULT_LINKEDIN_CAREER_LEVEL);
  const [scoringProfile, setScoringProfile] = useState('fullStackDeveloper');

  useEffect(() => {
    if (initialProfileUrl) setInputUrl(initialProfileUrl);
    if (initialTargetJobRole) {
      setTargetJobRole(initialTargetJobRole);
      const role = initialTargetJobRole;
      const roleKey =
        role === 'Backend Developer'
          ? 'backendDeveloper'
          : role === 'Frontend Developer'
            ? 'frontendDeveloper'
            : role === 'Software Engineer'
              ? 'softwareEngineer'
              : role === 'Fresher / Entry-Level'
                ? 'fresher'
                : 'fullStackDeveloper';
      setScoringProfile(roleKey);
    }
    if (initialCareerLevel) setCareerLevel(initialCareerLevel);
  }, [initialProfileUrl, initialTargetJobRole, initialCareerLevel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = inputUrl.trim();
    if (!cleanUrl) {
      setUrlError('LinkedIn profile URL is required.');
      return;
    }

    try {
      const parsed = new URL(cleanUrl);
      const host = parsed.hostname.toLowerCase();
      const isLinkedIn = (host === 'linkedin.com' || host === 'www.linkedin.com' || host.endsWith('.linkedin.com')) &&
        parsed.pathname.includes('/in/');

      if (!isLinkedIn) {
        setUrlError('Invalid LinkedIn URL. Must be in the format: https://www.linkedin.com/in/<username>');
        return;
      }
    } catch {
      setUrlError('Invalid URL format. Please enter a valid https://www.linkedin.com/in/... URL');
      return;
    }

    setUrlError(null);
    await onScrape({
      profileUrl: cleanUrl,
      targetJobRole,
      careerLevel,
      scoringProfile,
      resumeId,
    });
  };

  const handleRoleChange = (role: string) => {
    setTargetJobRole(role);
    const roleKey =
      role === 'Backend Developer'
        ? 'backendDeveloper'
        : role === 'Frontend Developer'
          ? 'frontendDeveloper'
          : role === 'Software Engineer'
            ? 'softwareEngineer'
            : role === 'Fresher / Entry-Level'
              ? 'fresher'
              : 'fullStackDeveloper';
    setScoringProfile(roleKey);
  };

  return (
    <div className="max-w-[1240px] w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-150 pb-20">
      <div className="max-w-3xl mx-auto w-full space-y-5 sm:space-y-6">
      {/* Main Input Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-8 w-full">
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-50 text-[#0284C7] border border-sky-100">
            Evaluation Workflow
          </span>
          <h2 className="text-xl font-bold text-slate-900">
            Evaluate LinkedIn Profile
          </h2>
        </div>
        <p className="text-xs text-slate-600 mb-5">
          Enter any public LinkedIn profile URL. The engine extracts the raw profile data, normalizes it, scores all 8 sections (0–100) using deterministic checks and AI, and produces prioritized optimization recommendations.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          <div className="relative">
            <input
              type="url"
              placeholder="https://www.linkedin.com/in/username"
              value={inputUrl}
              onChange={(e) => {
                setInputUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              className={`w-full pl-4 pr-4 py-3 bg-slate-50 border rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:bg-white text-sm transition ${
                urlError
                  ? 'border-red-400 focus:ring-red-400 ring-1 ring-red-200'
                  : 'border-slate-300 focus:ring-[#0284C7]'
              }`}
            />
            {urlError && (
              <p className="text-red-500 text-xs font-semibold mt-1.5 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{urlError}</span>
              </p>
            )}
          </div>

          {/* Target Role & Career Level Configuration Controls */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  TARGET JOB ROLE
                </label>
              </div>
              <div className="relative">
                <select
                  value={targetJobRole}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:bg-white text-slate-800 transition shadow-2xs appearance-none pr-8 cursor-pointer"
                >
                  <option value="Full Stack Developer">Full Stack Developer</option>
                  <option value="Backend Developer">Backend Developer</option>
                  <option value="Frontend Developer">Frontend Developer</option>
                  <option value="Software Engineer">Software Engineer</option>
                  <option value="Fresher / Entry-Level">Fresher / Entry-Level</option>
                  <option value="General Professional">General Professional</option>
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            </div>

            <div className="sm:w-48">
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  CAREER LEVEL
                </label>
              </div>
              <div className="relative">
                <select
                  value={careerLevel}
                  onChange={(e) => setCareerLevel(e.target.value)}
                  className="w-full text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0284C7] focus:bg-white text-slate-800 transition shadow-2xs appearance-none pr-8 cursor-pointer"
                >
                  <option value="Entry-Level">Entry-Level</option>
                  <option value="Mid-Level">Mid-Level</option>
                  <option value="Senior">Senior</option>
                  <option value="Lead / Architect">Lead / Architect</option>
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            </div>

            <div className="sm:pt-4">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full sm:w-auto px-6 py-2.5 bg-[#0284C7] hover:bg-[#0369a1] disabled:bg-[#0284C7]/50 text-white font-semibold text-sm rounded-xl transition shadow-xs flex items-center justify-center gap-2 min-w-[170px] cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Scraping… 15–45s typical</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Scrape & Evaluate</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <div className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
            <div>
              <p className="font-bold">Evaluation Notice</p>
              <p>{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Saved Profiles Card */}
      {savedProfiles.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 space-y-3 w-full">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
              Saved Profiles ({savedProfiles.length})
            </h3>
            <span className="text-xs text-slate-400 hidden sm:inline">
              Open a profile or delete saved scrapes you no longer need
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[350px] overflow-y-auto pr-1">
            {savedProfiles.map((p) => {
              const isDeleting = deletingProfileId === p.id;
              return (
                <div
                  key={p.id}
                  className="relative flex items-center gap-1 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition bg-white"
                >
                  <button
                    type="button"
                    onClick={() => onSelectSavedProfile(p)}
                    disabled={isDeleting}
                    className="flex-1 min-w-0 text-left p-2.5 flex items-center gap-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <div className="w-9 h-9 rounded-full border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center bg-[#0284C7] text-white font-bold text-xs">
                      {p.profilePictureUrl ? (
                        <img src={p.profilePictureUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        p.fullName?.charAt(0) || 'U'
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {p.fullName || 'User'}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {p.headline || p.location || 'LinkedIn Member'}
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                  {onDeleteSavedProfile && (
                    <button
                      type="button"
                      title="Remove saved profile"
                      disabled={isDeleting}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSavedProfile(p);
                      }}
                      className="shrink-0 mr-2 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition cursor-pointer disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
