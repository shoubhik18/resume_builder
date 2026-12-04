'use client';

import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, FolderOpen, Link2, RefreshCw, Upload } from 'lucide-react';
import { useApp } from '@/context';
import { GlideSelect } from '@/components/common/GlideSelect';
import { api } from '@/lib/mockmate/api';
import { pickDefaultResumeId } from '@/lib/mockmate/canonicalToMockmateProfile';
import { formatProject } from '@/lib/mockmate/format';
import { apiListResumes, importGetHiredResumeToMockMate } from '@/lib/mockmate/importResume';
import type { Profile, ProfileProject, ProfileSummary } from '@/lib/mockmate/types';
import { useResource } from '@/lib/mockmate/useResource';
import type { BuilderResume } from '@/types/resume';
import { ErrorNotice, Loading, MockMateTabs, PageHeader } from './shared';
import { BTN_PRIMARY, BTN_SECONDARY, CARD, CHIP, HINT, ICON_TILE, LABEL, PAGE, SECTION_TITLE } from './ui';

const LEVELS = ['Entry', 'Junior', 'Intermediate', 'Senior', 'Lead'];

interface UploadResponse {
  session_id?: string;
  message?: string;
}

const Chips: React.FC<{ items: unknown[] }> = ({ items }) => (
  <div className="flex flex-wrap gap-2">
    {items.filter(Boolean).map((item, i) => (
      <span key={`${String(item)}-${i}`} className={CHIP}>
        {String(item)}
      </span>
    ))}
  </div>
);

const ProjectCard: React.FC<{ project: ProfileProject }> = ({ project }) => {
  const label = formatProject(project);
  const title = typeof project === 'string' ? project : project.name || project.title || 'Project';
  const rest = label.startsWith(title) ? label.slice(title.length).replace(/^ — /, '') : label;
  return (
    <article className="p-4 bg-slate-50 rounded-xl border border-slate-200/80">
      <h4 className="text-xs font-bold text-slate-900">{title}</h4>
      {rest && <p className="text-xs text-slate-600 mt-1 leading-relaxed">{rest}</p>}
    </article>
  );
};

/** Profile: who you are, the resume upload, and what was read from the resume. */
export const ProfilePanel: React.FC = () => {
  const { userProfile } = useApp();
  const { data: profile, error, reload } = useResource<Profile>('/api/v1/profile/me');
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  // The upload's session; saving the level falls back to exp_<user id> without one.
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [resumeOptions, setResumeOptions] = useState<BuilderResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [linkingResume, setLinkingResume] = useState(false);
  const [resumesLoading, setResumesLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setResumesLoading(true);
      const { resumes, error: listError } = await apiListResumes();
      if (cancelled) return;
      if (listError) {
        toast.error(listError);
        setResumeOptions([]);
      } else {
        setResumeOptions(resumes);
        setSelectedResumeId((prev) => prev || pickDefaultResumeId(resumes));
      }
      setResumesLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const linkSelectedResume = async () => {
    if (!selectedResumeId) {
      toast.error('Choose a GetHired resume first');
      return;
    }
    setLinkingResume(true);
    try {
      const { message } = await importGetHiredResumeToMockMate(selectedResumeId, userProfile.email);
      toast.success(message);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setLinkingResume(false);
    }
  };

  const skills = profile?.skills || [];
  const summary = profile?.summary || {};
  const summaryObj: ProfileSummary = typeof summary === 'string' ? {} : summary;
  const summaryText = (typeof summary === 'string' ? summary : summary.resume_summary || summary.summary) || '';
  const projects = profile?.projects || summaryObj.projects_summary || [];
  const tools = profile?.keywords?.tools || [];
  const roles = profile?.keywords?.job_titles || [];
  const profileLevel = LEVELS.includes(profile?.experience_level ?? '') ? (profile?.experience_level as string) : LEVELS[0];

  const chooseFile = (next: File | null | undefined) => {
    if (next) setFile(next);
  };

  const upload = async () => {
    if (!file) {
      toast.error('Choose a PDF or DOCX file first');
      return;
    }
    const form = new FormData();
    form.append('file', file);
    setUploading(true);
    try {
      const data = await api<UploadResponse>('/api/v1/profile/upload-resume', { method: 'POST', body: form });
      setSessionId(data.session_id ?? null);
      toast.success(data.message || 'Resume parsed');
      await reload();
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };

  const saveExperience = async () => {
    const experience = picked ?? profileLevel;
    const session = sessionId || `exp_${userProfile.id}`;
    setSaving(true);
    try {
      await api(
        `/api/v1/profile/resume-analysis/${encodeURIComponent(session)}/experience?experience=${encodeURIComponent(experience)}`,
        { method: 'PUT' },
      );
      toast.success('Experience saved');
      setPicked(null);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`${PAGE} pb-28`}>
      <MockMateTabs />
      <PageHeader title="Profile" subtitle="Your resume is read once, and every interview is tailored to it." />

      {error && <ErrorNotice message={error} onRetry={() => void reload()} />}
      {!profile && !error && <Loading label="Loading your profile..." />}

      <section className={`${CARD} space-y-4`}>
        <div className="flex items-center gap-3">
          <div className={ICON_TILE}>
            <Link2 size={18} />
          </div>
          <div>
            <h3 className={SECTION_TITLE}>Use a GetHired resume</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pull skills and experience from a resume you already built or uploaded. Defaults to your most recently
              updated resume.
            </p>
          </div>
        </div>
        {resumesLoading ? (
          <p className="text-xs text-slate-500">Loading your resumes...</p>
        ) : resumeOptions.length === 0 ? (
          <p className="text-xs text-slate-500">No saved resumes yet. Create one under Resume, then return here.</p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1 space-y-2">
              <label className={LABEL}>Resume</label>
              <GlideSelect
                options={resumeOptions.map((r) => ({
                  value: r.id,
                  label: r.title || r.personal?.fullName || 'Untitled',
                }))}
                value={selectedResumeId || resumeOptions[0]?.id || ''}
                onChange={(val) => setSelectedResumeId(val)}
                className="w-full"
                menuWidth="100%"
                size="md"
              />
            </div>
            <button
              type="button"
              onClick={() => void linkSelectedResume()}
              disabled={linkingResume || !selectedResumeId}
              className={BTN_PRIMARY}
            >
              {linkingResume ? 'Syncing...' : 'Use this resume for MockMate'}
            </button>
            <button
              type="button"
              onClick={() => void linkSelectedResume()}
              disabled={linkingResume || !selectedResumeId}
              title="Refresh profile from GetHired"
              className={BTN_SECONDARY}
            >
              <RefreshCw size={16} />
              <span className="sr-only">Refresh</span>
            </button>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Identity and experience */}
        <section className={`${CARD} space-y-4`}>
          <div>
            {/* Only data loaded from the server is shown here: the signed-in user's name is read from the browser's
                storage, so it would differ from the server-rendered page and break hydration. */}
            <h3 className="text-base sm:text-lg font-bold text-slate-900">{profile?.name || 'Your Profile'}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{profile?.email || ''}</p>
          </div>
          <p className="text-xs text-slate-600">
            Experience: <strong>{profile?.experience_level || 'Not set'}</strong>
            {profile?.years_of_experience ? ` · ${profile.years_of_experience} yrs` : null}
          </p>
          {summaryText && <p className="text-xs text-slate-600 leading-relaxed">{summaryText}</p>}
          <div className="space-y-2 max-w-xs">
            <label className={LABEL}>Experience Level</label>
            <GlideSelect
              options={LEVELS.map(level => ({ value: level, label: level }))}
              value={picked ?? profileLevel}
              onChange={val => setPicked(val)}
              className="w-full"
              menuWidth="100%"
              size="md"
            />
            <p className={HINT}>Calibrates how deep the questions go.</p>
          </div>
          <button type="button" onClick={saveExperience} disabled={saving} className={BTN_SECONDARY}>
            {saving ? 'Saving...' : 'Save Experience'}
          </button>
        </section>

        {/* Resume upload */}
        <section className={`${CARD} space-y-4`}>
          <div className="flex items-center gap-3">
            <div className={ICON_TILE}>
              <FileText size={18} />
            </div>
            <h3 className={SECTION_TITLE}>Or upload a different file</h3>
          </div>
          <p className="text-xs text-slate-500">
            Optional: upload a PDF or DOCX that is not stored in GetHired. This replaces the linked resume data above.
          </p>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,application/pdf"
            className="hidden"
            onChange={e => chooseFile(e.target.files?.[0])}
          />
          <div
            onDragOver={e => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={e => {
              e.preventDefault();
              setIsDragging(false);
              chooseFile(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center transition-all ${
              isDragging
                ? 'border-[#0284C7] bg-sky-50/60 scale-[1.005]'
                : 'border-slate-300 hover:border-[#0284C7]/60 bg-slate-50/50 hover:bg-sky-50/20'
            }`}
          >
            <div className="w-12 h-12 rounded-2xl bg-sky-100/70 text-[#0284C7] flex items-center justify-center mx-auto mb-3 shadow-2xs">
              <Upload size={22} />
            </div>
            <p className="text-sm font-bold text-slate-800">{file ? file.name : 'Drag and drop your resume file here'}</p>
            <p className="text-xs text-slate-500 mt-1">
              {file ? `${(file.size / 1024).toFixed(1)} KB • Ready to parse` : 'Supports PDF, DOCX'}
            </p>
            <div className="mt-5 pt-4 border-t border-slate-200/60 flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} className={BTN_SECONDARY}>
                <FolderOpen size={16} className="text-[#0284C7]" />
                <span>Open Files</span>
              </button>
              <button type="button" onClick={upload} disabled={uploading || !file} className={BTN_PRIMARY}>
                {uploading ? 'Parsing...' : 'Upload & Parse'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {projects.length > 0 && (
        <section className={`${CARD} space-y-3`}>
          <h3 className={SECTION_TITLE}>Projects</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((project, i) => (
              <ProjectCard key={i} project={project} />
            ))}
          </div>
        </section>
      )}

      {tools.length > 0 && (
        <section className={`${CARD} space-y-3`}>
          <h3 className={SECTION_TITLE}>Tools</h3>
          <Chips items={tools} />
        </section>
      )}

      {roles.length > 0 && (
        <section className={`${CARD} space-y-3`}>
          <h3 className={SECTION_TITLE}>Roles</h3>
          <Chips items={roles} />
        </section>
      )}

      <section className={`${CARD} space-y-3`}>
        <h3 className={SECTION_TITLE}>Skills</h3>
        {skills.length ? <Chips items={skills} /> : <p className="text-xs text-slate-500">Skills appear after a successful upload.</p>}
      </section>
    </div>
  );
};
