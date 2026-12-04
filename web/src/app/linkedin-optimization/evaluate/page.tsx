'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LinkedInUrlInput } from '../_components/LinkedInUrlInput';
import { LinkedInDashboard } from '../_components/LinkedInDashboard';
import {
  LinkedinProfile,
  ScoreReport,
} from '@/types/linkedin';
import {
  apiScrapeLinkedInProfile,
  apiEvaluateLinkedInProfile,
  apiGetLinkedInProfileReports,
  apiGetLinkedInOptimizations,
  apiGetLinkedInProfiles,
  apiDeleteLinkedInProfile,
} from '@/lib/api/linkedin.service';
import { useApp } from '@/context/AppContext';
import { apiGetResume } from '@/lib/api/api.service';
import {
  DEFAULT_LINKEDIN_CAREER_LEVEL,
  mapResumeExperienceToCareerLevel,
  type LinkedInCareerLevel,
} from '@/lib/linkedin/career-level';

function LinkedInEvaluateInner() {
  const { showConfirmDialog, addNotification, activeResumeId, activeResume } = useApp();
  const searchParams = useSearchParams();
  const bridgedProfileUrl = searchParams.get('profileUrl') ?? undefined;
  const bridgedResumeId = searchParams.get('resumeId') ?? undefined;
  const bridgedTargetJobRole = searchParams.get('targetJobRole') ?? undefined;
  const bridgedCareerLevel = searchParams.get('careerLevel') ?? undefined;
  const [resolvedCareerLevel, setResolvedCareerLevel] = useState<LinkedInCareerLevel>(
    (bridgedCareerLevel as LinkedInCareerLevel) ?? DEFAULT_LINKEDIN_CAREER_LEVEL
  );

  const [currentProfile, setCurrentProfile] = useState<LinkedinProfile | null>(null);
  const [currentScoreReport, setCurrentScoreReport] = useState<ScoreReport | null>(null);
  const [reportHistory, setReportHistory] = useState<ScoreReport[]>([]);
  const [savedProfiles, setSavedProfiles] = useState<LinkedinProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingProfileId, setDeletingProfileId] = useState<number | null>(null);

  useEffect(() => {
    loadSavedProfiles();
  }, []);

  useEffect(() => {
    if (bridgedCareerLevel) {
      setResolvedCareerLevel(bridgedCareerLevel as LinkedInCareerLevel);
      return;
    }

    const resumeId = bridgedResumeId || activeResumeId;
    if (!resumeId) {
      setResolvedCareerLevel(DEFAULT_LINKEDIN_CAREER_LEVEL);
      return;
    }

    if (resumeId === activeResumeId && activeResume?.experienceLevel) {
      setResolvedCareerLevel(mapResumeExperienceToCareerLevel(activeResume.experienceLevel));
      return;
    }

    let cancelled = false;
    apiGetResume(resumeId).then(({ resume }) => {
      if (cancelled) return;
      setResolvedCareerLevel(
        resume ? mapResumeExperienceToCareerLevel(resume.experienceLevel) : DEFAULT_LINKEDIN_CAREER_LEVEL
      );
    });

    return () => {
      cancelled = true;
    };
  }, [bridgedCareerLevel, bridgedResumeId, activeResumeId, activeResume?.experienceLevel]);

  const loadSavedProfiles = async () => {
    try {
      const list = await apiGetLinkedInProfiles();
      setSavedProfiles(list || []);
    } catch (err) {
      console.warn('Could not load saved profiles:', err);
    }
  };

  const loadProfileReports = async (profileId: number) => {
    try {
      const reports = await apiGetLinkedInProfileReports(profileId);
      setReportHistory(reports || []);
      setCurrentScoreReport(reports?.length ? reports[0] : null);
    } catch (err) {
      console.warn('Could not load profile reports:', err);
      setReportHistory([]);
      setCurrentScoreReport(null);
    }
  };

  const handleScrape = async (params: {
    profileUrl: string;
    targetJobRole: string;
    careerLevel: string;
    scoringProfile: string;
    resumeId?: string;
  }) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await apiScrapeLinkedInProfile(
        params.profileUrl,
        params.targetJobRole,
        params.careerLevel,
        params.scoringProfile,
        params.resumeId
      );

      if (res.profile) {
        setCurrentProfile(res.profile);
        if (res.scoreReport) {
          setCurrentScoreReport(res.scoreReport);
          setReportHistory([res.scoreReport]);
        } else {
          await handleReevaluate(
            params.targetJobRole,
            params.careerLevel,
            params.scoringProfile,
            res.profile.id
          );
        }
        await loadSavedProfiles();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to scrape and evaluate LinkedIn profile.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSavedProfile = (profile: LinkedinProfile) => {
    const label = profile.fullName || profile.headline || 'this profile';
    showConfirmDialog({
      title: 'Remove saved profile?',
      message: `"${label}" and its score history will be removed from your account. You can scrape the URL again later.`,
      confirmLabel: 'Delete',
      isDestructive: true,
      onConfirm: async () => {
        setDeletingProfileId(profile.id);
        try {
          await apiDeleteLinkedInProfile(profile.id);
          if (currentProfile?.id === profile.id) {
            setCurrentProfile(null);
            setCurrentScoreReport(null);
            setReportHistory([]);
          }
          await loadSavedProfiles();
          addNotification('Profile removed', 'Saved LinkedIn profile deleted.', 'success');
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Could not delete profile.';
          addNotification('Delete failed', message, 'error');
        } finally {
          setDeletingProfileId(null);
        }
      },
    });
  };

  const handleSelectSavedProfile = async (profile: LinkedinProfile) => {
    setCurrentProfile(profile);
    setCurrentScoreReport(null);
    setReportHistory([]);
    setError(null);
    await loadProfileReports(profile.id);
  };

  const handleReevaluate = async (
    role: string,
    level: string,
    profileKey: string,
    overrideProfileId?: number
  ) => {
    const profileId = overrideProfileId || currentProfile?.id;
    if (!profileId) return;

    setIsEvaluating(true);
    try {
      const report = await apiEvaluateLinkedInProfile(profileId, role, level, profileKey);
      setCurrentScoreReport(report);
      setReportHistory((prev) => [report, ...prev]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to re-evaluate score report.';
      setError(message);
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleGenerateMakeover = async () => {
    if (!currentProfile?.id || !currentScoreReport) return;

    setIsOptimizing(true);
    try {
      const makeover = await apiGetLinkedInOptimizations(
        currentProfile.id,
        currentScoreReport.targetJobRole,
        currentScoreReport.careerLevel || DEFAULT_LINKEDIN_CAREER_LEVEL
      );
      setCurrentScoreReport((prev) =>
        prev ? { ...prev, optimizationMakeover: makeover } : null
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate profile makeover.';
      setError(message);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="w-full min-h-0">
      {!currentProfile ? (
        <LinkedInUrlInput
          onScrape={handleScrape}
          savedProfiles={savedProfiles}
          onSelectSavedProfile={handleSelectSavedProfile}
          onDeleteSavedProfile={handleDeleteSavedProfile}
          deletingProfileId={deletingProfileId}
          isLoading={isLoading}
          error={error}
          initialProfileUrl={bridgedProfileUrl}
          initialTargetJobRole={bridgedTargetJobRole}
          initialCareerLevel={resolvedCareerLevel}
          resumeId={bridgedResumeId}
        />
      ) : (
        <LinkedInDashboard
          profile={currentProfile}
          scoreReport={currentScoreReport}
          reportHistory={reportHistory}
          isEvaluating={isEvaluating}
          isOptimizing={isOptimizing}
          onBack={() => {
            setCurrentProfile(null);
            setCurrentScoreReport(null);
            setReportHistory([]);
          }}
          onReevaluate={(role, level, profileKey) =>
            handleReevaluate(role, level, profileKey)
          }
          onGenerateMakeover={handleGenerateMakeover}
        />
      )}
    </div>
  );
}

export default function LinkedInEvaluatePage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-slate-500 py-8 text-center">Loading evaluation…</div>
      }
    >
      <LinkedInEvaluateInner />
    </Suspense>
  );
}