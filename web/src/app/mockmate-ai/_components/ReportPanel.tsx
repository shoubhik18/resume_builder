'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { INTERVIEW_TYPES, isInterviewType } from '@/lib/mockmate/interview/types';
import { api } from '@/lib/mockmate/api';
import { formatDate, listOf, scoreValue } from '@/lib/mockmate/format';
import type { Report, ReportScores, SessionDetail, SessionQuestion } from '@/lib/mockmate/types';
import { useResource } from '@/lib/mockmate/useResource';
import { IntegritySection } from './IntegritySection';
import { ErrorNotice, FeedbackText, Loading, ScorePill } from './shared';
import { BTN_SECONDARY, CARD, CHIP_GOOD, CHIP_NEUTRAL, KICKER, LABEL, NOTICE_INFO, PAGE, PAGE_SUBTITLE, PAGE_TITLE, SECTION_TITLE } from './ui';

/** The sub-scores a report may show, in display order. */
const REPORT_SCORE_LABELS: [keyof ReportScores, string][] = [
  ['communication_score', 'Communication'],
  ['cultural_fit_score', 'Cultural Fit'],
  ['motivation_score', 'Motivation'],
  ['clarity_score', 'Clarity'],
  ['situation_score', 'Situation'],
  ['task_score', 'Task'],
  ['action_score', 'Action'],
  ['result_score', 'Result'],
  ['star_structure_score', 'STAR Structure'],
];

type ReportState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: Report };

const text = (value: unknown): string => (value == null ? '' : String(value));

/** A report from the API: anything but an object counts as an empty report. */
const asReport = (value: unknown): Report => (value && typeof value === 'object' ? (value as Report) : {});

const BackLink: React.FC = () => (
  <Link href="/mockmate-ai/dashboard" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors">
    <ArrowLeft size={14} />
    <span>Back to Dashboard</span>
  </Link>
);

const BulletList: React.FC<{ items: unknown }> = ({ items }) => {
  const list = listOf<unknown>(items);
  if (!list.length) return <p className="text-xs text-slate-400">—</p>;
  return (
    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
      {list.map((item, i) => (
        <li key={i}>{text(item)}</li>
      ))}
    </ul>
  );
};

const ReportBlock: React.FC<{ state: ReportState; onRetry: () => void }> = ({ state, onRetry }) => {
  if (state.status === 'loading') {
    return (
      <div className="flex items-center gap-2 py-6 text-xs font-medium text-slate-500" role="status">
        <Loader2 size={16} className="animate-spin text-[#0284C7]" />
        <span>Preparing the AI report for this session...</span>
      </div>
    );
  }
  if (state.status === 'error') {
    return <ErrorNotice message={`The AI report could not be loaded: ${state.message}`} onRetry={onRetry} />;
  }
  if (state.status === 'none') {
    return <p className={NOTICE_INFO}>Coding rounds have no overall AI summary. Feedback for each solution is below.</p>;
  }
  const r = state.data;
  const subScores = REPORT_SCORE_LABELS.filter(([key]) => r[key] != null);
  return (
    <div className="space-y-5">
      {r.feedback_summary && <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">{text(r.feedback_summary)}</p>}
      {subScores.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {subScores.map(([key, name]) => (
            <ScorePill key={key} name={name} value={scoreValue(r[key])} />
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-4 bg-emerald-50/50 rounded-xl border border-emerald-100 space-y-2">
          <h4 className="text-xs font-bold text-slate-900">Strengths</h4>
          <BulletList items={r.strengths} />
        </div>
        <div className="p-4 bg-amber-50/50 rounded-xl border border-amber-100 space-y-2">
          <h4 className="text-xs font-bold text-slate-900">Improve</h4>
          <BulletList items={r.areas_for_improvement} />
        </div>
      </div>
      <div className="space-y-2">
        <h4 className={LABEL}>Recommendations</h4>
        <BulletList items={r.recommendations} />
      </div>
    </div>
  );
};

const QuestionCard: React.FC<{ q: SessionQuestion; isCoding: boolean }> = ({ q, isCoding }) => {
  const pills = q.scores && typeof q.scores === 'object' && !Array.isArray(q.scores) ? Object.entries(q.scores) : [];
  const answer = String(q.answer || '').trim();
  const kicker = `Question ${text(q.question_number)}${isCoding && q.difficulty ? ` · ${text(q.difficulty)}` : ''}${
    isCoding && q.language ? ` · ${text(q.language)}` : ''
  }`;
  return (
    <article className={`${CARD} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <span className={KICKER}>{kicker}</span>
        <ScorePill name="Score" value={scoreValue(q.overall_score)} />
      </div>
      <p className="text-sm font-bold text-slate-900 leading-snug">{text(q.question)}</p>

      <div className="space-y-1.5">
        <span className={LABEL}>Your Answer</span>
        {!answer ? (
          <p className="text-xs text-slate-400">No answer recorded.</p>
        ) : isCoding ? (
          <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-xs overflow-x-auto font-mono">{answer}</pre>
        ) : (
          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{answer}</p>
        )}
      </div>

      {isCoding && q.correct != null && (
        <span className={q.correct ? CHIP_GOOD : CHIP_NEUTRAL}>
          {q.correct && <CheckCircle2 size={12} className="mr-1 self-center" />}
          {q.correct ? 'Correct' : 'Not Fully Correct'}
        </span>
      )}

      {pills.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {pills.map(([key, value]) => (
            <ScorePill key={key} name={key} value={scoreValue(value)} />
          ))}
        </div>
      )}

      {q.feedback && <FeedbackText text={text(q.feedback)} />}
      {q.improvement_suggestions && (
        <div className="p-3 bg-sky-50/60 rounded-xl border border-sky-100 text-xs text-slate-700 leading-relaxed">
          <strong>How to improve:</strong> {text(q.improvement_suggestions)}
        </div>
      )}
      {q.star_guidance && (
        <div className="p-3 bg-sky-50/60 rounded-xl border border-sky-100 text-xs text-slate-700 leading-relaxed">
          <strong>STAR guidance:</strong> {text(q.star_guidance)}
        </div>
      )}
      {isCoding && q.output && (
        <details className="text-xs">
          <summary className="font-semibold text-slate-700 cursor-pointer">Run Output</summary>
          <pre className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-xl overflow-x-auto font-mono">{text(q.output)}</pre>
        </details>
      )}
      {isCoding && q.reference_solution && (
        <details className="text-xs">
          <summary className="font-semibold text-slate-700 cursor-pointer">Reference Solution</summary>
          <pre className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-xl overflow-x-auto font-mono">{text(q.reference_solution)}</pre>
        </details>
      )}
    </article>
  );
};

/**
 * The report state of one session: a stored report is shown as is, otherwise the type's feedback endpoint
 * generates it. A response for a report that was replaced, or whose page was left, is dropped.
 */
function useReportState(sessionId: string, detail: SessionDetail) {
  const type = detail.interview_type ?? undefined;
  const feedbackPath = isInterviewType(type) ? INTERVIEW_TYPES[type].feedback?.(sessionId) : undefined;
  const stored = detail.report;

  const [state, setState] = useState<ReportState>(() => {
    if (stored) return { status: 'ready', data: asReport(stored) };
    return feedbackPath ? { status: 'loading' } : { status: 'none' };
  });
  const inFlight = useRef<AbortController | null>(null);

  const request = useCallback(() => {
    if (!feedbackPath) {
      setState({ status: 'none' });
      return;
    }
    inFlight.current?.abort();
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    setState({ status: 'loading' });
    // Generates the AI report the first time, then the server returns the stored copy.
    api<Report>(feedbackPath, { timeoutMs: 90000, signal: ctrl.signal }).then(
      data => {
        if (!ctrl.signal.aborted) setState({ status: 'ready', data: asReport(data) });
      },
      (e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      },
    );
  }, [feedbackPath]);

  const needsRequest = !stored && !!feedbackPath;
  useEffect(() => {
    if (needsRequest) request();
    return () => inFlight.current?.abort();
  }, [needsRequest, request]);

  return { state, retry: request };
}

const ReportDetail: React.FC<{ sessionId: string; detail: SessionDetail }> = ({ sessionId, detail }) => {
  const { state, retry } = useReportState(sessionId, detail);

  const type = detail.interview_type ?? undefined;
  const config = isInterviewType(type) ? INTERVIEW_TYPES[type] : undefined;
  const label = config?.label || type || 'Interview';
  const isCoding = type === 'coding';
  const questions = listOf<SessionQuestion>(detail.questions);
  const overall = (state.status === 'ready' ? state.data.overall_score : null) ?? detail.overall_score;

  return (
    <>
      <BackLink />
      <section className={`${CARD} space-y-5`}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <span className={`${KICKER} block`}>{label} Report</span>
            <h2 className={`${PAGE_TITLE} mt-0.5`}>{detail.role || `${label} Interview`}</h2>
            <p className={PAGE_SUBTITLE}>
              {`${formatDate(detail.completed_at || detail.created_at)}${detail.experience_level ? ` · ${detail.experience_level}` : ''} · ${questions.length} question${questions.length === 1 ? '' : 's'} answered`}
            </p>
          </div>
          <div className="px-5 py-3 rounded-xl bg-sky-50 border border-sky-200 text-center shrink-0">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">Overall Score</span>
            <span className="text-3xl font-black text-[#0284C7]">{scoreValue(overall)}</span>
          </div>
        </div>
        <ReportBlock state={state} onRetry={retry} />
      </section>

      <IntegritySection sessionId={sessionId} integrity={detail.integrity} />

      <section className="space-y-3">
        <h3 className={SECTION_TITLE}>Question by Question</h3>
        {questions.length ? (
          <div className="space-y-4">
            {questions.map((q, i) => (
              <QuestionCard key={i} q={q} isCoding={isCoding} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No answers were recorded for this session.</p>
        )}
      </section>
    </>
  );
};

const ReportView: React.FC<{ sessionId: string }> = ({ sessionId }) => {
  const { data: detail, error, reload } = useResource<SessionDetail>(`/api/v1/dashboard/session/${encodeURIComponent(sessionId)}`);
  if (detail) return <ReportDetail sessionId={sessionId} detail={detail} />;
  if (error) {
    return (
      <>
        <BackLink />
        <ErrorNotice message={error} onRetry={() => void reload()} />
        <Link href="/mockmate-ai/dashboard" className={`${BTN_SECONDARY} w-fit`}>
          Go to Dashboard
        </Link>
      </>
    );
  }
  return <Loading label="Loading report..." />;
};

/** Report: one session's AI report and its questions, answers and feedback. */
export const ReportPanel: React.FC<{ sessionId: string }> = ({ sessionId }) => (
  <div className={`${PAGE} pb-28`}>
    {/* Keyed so a new session never inherits the previous one's report state. */}
    <ReportView key={sessionId} sessionId={sessionId} />
  </div>
);
