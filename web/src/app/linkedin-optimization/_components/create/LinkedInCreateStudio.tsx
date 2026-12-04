'use client';

import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { CreateActiveSection, LinkedInCreateOptimization } from '@/types/linkedin-create';
import { LinkedInCreateSectionNav } from './LinkedInCreateSectionNav';
import { LinkedInCreateHeadlinePanel } from './LinkedInCreateHeadlinePanel';
import { LinkedInCreateAboutPanel } from './LinkedInCreateAboutPanel';
import { LinkedInCreateSkillsPanel } from './LinkedInCreateSkillsPanel';
import { LinkedInCreateExperiencePanel } from './LinkedInCreateExperiencePanel';
import { LinkedInCreateProjectsPanel } from './LinkedInCreateProjectsPanel';
import { LinkedInCreateCertificationsPanel } from './LinkedInCreateCertificationsPanel';
import { LinkedInCreateEducationPanel } from './LinkedInCreateEducationPanel';

interface Props {
  optimization: LinkedInCreateOptimization;
  displayTargetRole: string;
  profileUrl: string;
  loadingAbout: boolean;
  onRegenerateAbout: () => void;
  onEvaluate: () => void;
}

export function LinkedInCreateStudio({
  optimization,
  displayTargetRole,
  profileUrl,
  loadingAbout,
  onRegenerateAbout,
  onEvaluate,
}: Props) {
  const [activeSection, setActiveSection] = useState<CreateActiveSection>('headline');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const roleLabel = optimization.targetRole || displayTargetRole || 'Software Professional';

  const renderSection = () => {
    switch (activeSection) {
      case 'headline':
        return (
          <LinkedInCreateHeadlinePanel
            headline={optimization.headline}
            copiedId={copiedId}
            setCopiedId={setCopiedId}
          />
        );
      case 'about':
        return (
          <LinkedInCreateAboutPanel
            about={optimization.about}
            copiedId={copiedId}
            setCopiedId={setCopiedId}
            loadingAbout={loadingAbout}
            onRegenerateAbout={onRegenerateAbout}
          />
        );
      case 'skills':
        return <LinkedInCreateSkillsPanel optimization={optimization} />;
      case 'experience':
        return (
          <LinkedInCreateExperiencePanel
            experience={optimization.experience}
            copiedId={copiedId}
            setCopiedId={setCopiedId}
          />
        );
      case 'projects':
        return (
          <LinkedInCreateProjectsPanel
            projects={optimization.projects}
            copiedId={copiedId}
            setCopiedId={setCopiedId}
          />
        );
      case 'certifications':
        return <LinkedInCreateCertificationsPanel certifications={optimization.certifications} />;
      case 'education':
        return <LinkedInCreateEducationPanel education={optimization.education} />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
        <LinkedInCreateSectionNav activeSection={activeSection} onSelect={setActiveSection} />

        <div className="md:col-span-8 lg:col-span-9 min-w-0 space-y-5">
          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-[#0284C7] uppercase tracking-wider block">
                Target Role Strategy
              </span>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight mt-0.5">{roleLabel}</h3>
            </div>
            <div className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
              Readiness{' '}
              <span className="text-slate-900 font-bold text-sm">
                {optimization.overallScore ?? '—'}
              </span>
              /100
            </div>
          </div>

          <div className="min-h-[200px]">{renderSection()}</div>

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs sm:text-sm text-slate-600 min-w-0">
              {profileUrl.trim() ? (
                <span className="block truncate">
                  Profile URL on resume:{' '}
                  <span className="font-semibold text-slate-900">{profileUrl.trim()}</span>
                </span>
              ) : (
                <span>Add a LinkedIn URL on the resume personal section to prefill evaluation.</span>
              )}
            </div>
            <button
              type="button"
              onClick={onEvaluate}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold shadow-xs transition shrink-0 cursor-pointer"
            >
              Evaluate my live profile
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}