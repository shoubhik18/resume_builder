'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Loader2, PenLine } from 'lucide-react';
import { useApp } from '@/context';
import { apiGetResume, apiListResumes } from '@/services/api';
import { A4_HEIGHT_PX, A4_PAGE_GAP_PX, A4_WIDTH_PX } from '@/lib/resume/page-layout';
import { exportResumePdf, renderPdfBlobToPages, type PdfPreviewPage } from '@/lib/resume/pdf';
import type { BuilderResume } from '@/types/resume';
import { apiDecideProposal, apiListAiProposals } from '@/services/api/ai-assistant';
import type { AiProposal } from './assistant-types';
import { AiAssistantPanel } from './AiAssistantPanel';
import { AssistantResumeSelect, type AssistantResumeOption } from './AssistantResumeSelect';

export function AiAssistantStudio({ resumeId }: { resumeId: string }) {
  const { navigateTo } = useApp();
  const [resume, setResume] = useState<BuilderResume | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<AiProposal[]>([]);
  const [previewPages, setPreviewPages] = useState<PdfPreviewPage[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [resumes, setResumes] = useState<AssistantResumeOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    apiListResumes().then(({ resumes: rows }) => {
      if (cancelled) return;
      setResumes(rows.map((row) => ({
        id: row.id,
        title: row.title || 'Untitled resume',
        role: row.personal?.jobTitle || '',
      })));
    }).catch(() => {
      if (!cancelled) setResumes([]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const switchResume = (nextId: string) => {
    if (!nextId || nextId === resumeId) return;
    navigateTo('ai-assistant', { resumeId: nextId });
  };

  const resumeOptions: AssistantResumeOption[] = resumes.some((item) => item.id === resumeId)
    ? resumes
    : [{ id: resumeId, title: resume?.title || 'Resume', role: resume?.personal?.jobTitle }, ...resumes];

  const loadResume = async () => {
    try {
      const { resume: next, error } = await apiGetResume(resumeId);
      if (next) {
        setResume(next);
        setLoadError(null);
      } else {
        setResume(null);
        setLoadError(error || 'This resume could not be loaded.');
      }
      return next;
    } catch (err) {
      setResume(null);
      setLoadError(err instanceof Error ? err.message : 'This resume could not be loaded.');
      return null;
    }
  };

  useEffect(() => {
    void loadResume();
    apiListAiProposals(resumeId).then(setProposals).catch(() => setProposals([]));
  }, [resumeId]);

  useEffect(() => {
    if (!resume) return;
    let cancelled = false;
    setRendering(true);
    setPreviewError(null);
    const timer = window.setTimeout(() => {
      void (async () => {
        const { blob, error } = await exportResumePdf(resume, 'preview.pdf');
        if (cancelled) return;
        if (error || !blob) {
          setPreviewError(error || 'Could not render the resume.');
          setPreviewPages([]);
          setRendering(false);
          return;
        }
        try {
          const rendered = await renderPdfBlobToPages(blob, 1.4);
          if (cancelled) return;
          setPreviewPages(rendered.pages);
        } catch (err) {
          if (!cancelled) setPreviewError(err instanceof Error ? err.message : 'Could not render the resume.');
        } finally {
          if (!cancelled) setRendering(false);
        }
      })();
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [resume]);

  const acceptOne = async (proposalId: string, force = false) => {
    try {
      const result = await apiDecideProposal(resumeId, proposalId, 'accept', force);
      if (result.conflict) {
        setProposals((current) => current.filter((item) => item.proposalId !== proposalId));
        return { conflict: true };
      }
      setProposals((current) => current.map((item) => (item.proposalId === proposalId ? { ...item, status: 'applied' } : item)));
      await loadResume();
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'This edit could not be applied.' };
    }
  };

  const declineOne = async (proposalId: string) => {
    await apiDecideProposal(resumeId, proposalId, 'decline');
    setProposals((current) => current.map((item) => (item.proposalId === proposalId ? { ...item, status: 'rejected' } : item)));
  };

  if (!resume) {
    return <div className="p-8 text-sm text-slate-700">{loadError || 'Loading this resume...'}</div>;
  }

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col overflow-hidden bg-[#F8FAFC]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Resume to edit</p>
          <div className="mt-1 max-w-md">
            <AssistantResumeSelect
              id="assistant-studio-resume"
              resumes={resumeOptions}
              value={resumeId}
              onChange={switchResume}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigateTo('builder', { resumeId })}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <PenLine size={14} />
          Open in builder
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex h-full min-h-[420px] min-w-0 flex-1 overflow-hidden lg:min-h-0 lg:max-w-[46%]">
          <AiAssistantPanel
            fill
            resumeId={resumeId}
            resumeTitle={resume.title || 'Resume'}
            resumes={resumeOptions}
            onResumeChange={switchResume}
            proposals={proposals}
            onProposalsChange={setProposals}
            onApplyProposal={acceptOne}
            onApplyAllProposals={async (ids) => {
              for (const id of ids) {
                const result = await acceptOne(id);
                if (result?.conflict) {
                  setProposals((current) => current.filter((item) => item.status !== 'pending'));
                  return { error: 'The resume changed after these edits were prepared, so those proposals were removed.' };
                }
                if (result?.error) return result;
              }
            }}
            onRejectProposal={declineOne}
          />
        </div>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-slate-200/80 p-5">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <FileText size={14} className="text-sky-600" />
              Resume preview
            </span>
            {rendering && (
              <span className="inline-flex items-center gap-1 text-[11px] text-sky-700">
                <Loader2 size={12} className="animate-spin" />
                Updating
              </span>
            )}
          </div>
          {previewError && previewPages.length === 0 ? (
            <div className="rounded-lg border border-rose-200 bg-white p-6 text-sm text-rose-700">{previewError}</div>
          ) : null}
          <div className="mx-auto flex w-full max-w-[760px] flex-col items-center gap-4">
            {previewPages.map((page, index) => (
              <div
                key={page.pageNumber}
                className="overflow-hidden rounded-sm border border-slate-300 bg-white shadow-md"
                style={{ width: A4_WIDTH_PX * 0.72, height: A4_HEIGHT_PX * 0.72, marginBottom: index < previewPages.length - 1 ? A4_PAGE_GAP_PX : 0 }}
              >
                <img src={page.dataUrl} alt={`Resume page ${page.pageNumber}`} className="block h-full w-full object-contain" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
