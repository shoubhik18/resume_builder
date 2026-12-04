'use client';

import React from 'react';
import Link from 'next/link';
import { Braces, FileText, Play, Sparkles, Star, Terminal, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '@/context';
import { INTERVIEW_TYPES } from '@/lib/mockmate/interview/types';
import type { InterviewType, InterviewTypeConfig } from '@/lib/mockmate/interview/types';
import type { Dashboard, Profile } from '@/lib/mockmate/types';
import { useResource } from '@/lib/mockmate/useResource';
import { ErrorNotice, MockMateTabs, StatCard } from './shared';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, CHIP, ICON_TILE, KICKER, PAGE, SECTION_TITLE } from './ui';

const ROUND_ICONS: Record<InterviewType, LucideIcon> = {
  technical: Braces,
  hr: Users,
  star: Star,
  coding: Terminal,
};

const ROUNDS = Object.entries(INTERVIEW_TYPES) as [InterviewType, InterviewTypeConfig][];

/** MockMate overview: greeting, headline stats, the four interview rounds and a resume snapshot. */
export const MockMateAI: React.FC = () => {
  const { userProfile } = useApp();
  const userId = userProfile.id;
  const { data: profile, error: profileError } = useResource<Profile>('/api/v1/profile/me');
  const { data: dash, error: dashError } = useResource<Dashboard>(
    userId ? `/api/v1/dashboard/performance/${userId}` : null,
  );

  const skills = (profile?.skills || []).slice(0, 12);
  const loadError = profileError || dashError;

  return (
    <div className={`${PAGE} pb-28`}>
      <MockMateTabs />

      {/* Hero */}
      <div className="bg-linear-to-br from-slate-900 via-slate-800 to-sky-950 text-white rounded-3xl p-6 sm:p-10 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-96 h-96 bg-[#0284C7]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-sky-300 text-xs font-semibold backdrop-blur-xs border border-white/10">
            <Sparkles size={14} className="text-sky-400" />
            <span>MockMate AI • Intelligent Interview Simulator</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            Practice Real Job Interviews with Targeted AI Feedback
          </h1>
          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
            Run a technical, HR, STAR or coding round. Answer by typing or speaking, and the interviewer follows what you
            actually said. Get instant scoring on structure, keyword alignment and clarity before your real interviews.
          </p>
          <Link
            href="/mockmate-ai/profile"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold transition-all"
          >
            <FileText size={14} />
            <span>Upload Resume</span>
          </Link>
        </div>
      </div>

      {loadError && <ErrorNotice message={loadError} />}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard label="Interviews" value={dash?.total_interviews ?? '—'} />
        <StatCard label="Average Score" value={dash ? Math.round(dash.average_score || 0) : '—'} />
        <StatCard label="Completion Rate" value={dash ? `${Math.round(dash.completion_rate || 0)}%` : '—'} />
        <StatCard label="Skills Parsed" value={profile?.skills?.length ?? '—'} />
      </div>

      {/* Rounds */}
      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>Start a Round</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ROUNDS.map(([key, round]) => {
            const Icon = ROUND_ICONS[key];
            return (
              <article key={key} className={`${CARD} flex flex-col gap-3`}>
                <div className={ICON_TILE}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 space-y-1">
                  <span className={`${KICKER} block`}>{round.kicker}</span>
                  <h4 className="text-sm font-bold text-slate-900">{round.label}</h4>
                  <p className="text-xs text-slate-600 leading-snug">{round.blurb}</p>
                </div>
                <Link href={`/mockmate-ai/interview/${key}`} className={`${BTN_PRIMARY} w-full`}>
                  <span>Start Interview</span>
                  <Play size={14} fill="currentColor" />
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* Resume snapshot */}
      <section className={`${CARD} space-y-3`}>
        <h3 className={SECTION_TITLE}>Resume Snapshot</h3>
        {skills.length ? (
          <div className="flex flex-wrap gap-2">
            {skills.map((skill, i) => (
              <span key={`${skill}-${i}`} className={CHIP}>
                {skill}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">No skills yet. Upload a resume so questions can be tailored to you.</p>
            <Link href="/mockmate-ai/profile" className={BTN_SECONDARY}>
              Upload Resume
            </Link>
          </div>
        )}
      </section>
    </div>
  );
};
