'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Radar } from 'lucide-react';
import { useApp } from '@/context';
import { GlideSelect } from '@/components/common/GlideSelect';
import { INTERVIEW_TYPES } from '@/lib/mockmate/interview/types';
import type { InterviewType } from '@/lib/mockmate/interview/types';
import { formatDate, listOf } from '@/lib/mockmate/format';
import type { Dashboard, RecentInterview } from '@/lib/mockmate/types';
import { useResource } from '@/lib/mockmate/useResource';
import { ScoreRadarModal } from './ScoreRadarModal';
import { ErrorNotice, Loading, MockMateTabs, PageHeader, StatCard } from './shared';
import { BTN_SECONDARY, CARD, CHIP_BAD, CHIP_GOOD, CHIP_NEUTRAL, CHIP_WARN, LABEL, PAGE, SECTION_TITLE, TD, TH } from './ui';

/** How many sessions the table shows at once; the first is the default. */
const PAGE_SIZES = [5, 10] as const;

const reportHref = (sessionId: string) => `/mockmate-ai/report/${encodeURIComponent(sessionId)}`;

const STATUS_CHIP: Record<string, string> = {
  completed: CHIP_GOOD,
  active: CHIP_WARN,
  // Ended by strict mode.
  terminated: CHIP_BAD,
};

const SessionRow: React.FC<{ r: RecentInterview }> = ({ r }) => {
  const router = useRouter();
  const type = r.interview_type ?? '';
  const label = INTERVIEW_TYPES[type as InterviewType]?.label || type || '—';
  const status = r.session_status ?? '';
  return (
    <tr
      className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer transition-colors"
      onClick={e => {
        // Clicking anywhere on the row opens its report, except on the link itself.
        if (!(e.target as Element).closest('a')) router.push(reportHref(r.session_id));
      }}
    >
      <td className={`${TD} font-semibold text-slate-900`}>{label}</td>
      <td className={TD}>{r.role ?? ''}</td>
      <td className={TD}>{formatDate(r.completed_at)}</td>
      <td className={`${TD} font-bold`}>{Math.round(r.overall_score || 0)}</td>
      <td className={TD}>
        {r.answered_questions ?? 0}/{r.total_questions ?? 0}
      </td>
      <td className={TD}>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className={STATUS_CHIP[status] || CHIP_NEUTRAL}>{status || '—'}</span>
          {r.integrity_flagged && <span className={CHIP_BAD}>Flagged</span>}
        </span>
      </td>
      <td className={TD}>
        <Link href={reportHref(r.session_id)} className="font-bold text-[#0284C7] hover:text-[#0369A1]">
          View Report
        </Link>
      </td>
    </tr>
  );
};

/** Dashboard: headline stats, skill analysis and the recent sessions table. */
export const DashboardPanel: React.FC = () => {
  const { userProfile } = useApp();
  const userId = userProfile.id;
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<number>(PAGE_SIZES[0]);
  const [showRadar, setShowRadar] = useState(false);
  const { data, error, reload } = useResource<Dashboard>(
    userId ? `/api/v1/dashboard/performance/${userId}?page=${page}&limit=${size}` : null,
  );

  // Turning a page changes the request, which empties `data` until the next page arrives.
  // Keep showing the last page that loaded, with the page and size it was loaded for.
  const loaded = useRef<{ dash: Dashboard; page: number; size: number } | null>(null);
  if (data) loaded.current = { dash: data, page, size };
  const dash = loaded.current?.dash ?? null;
  const shownPage = loaded.current?.page ?? 1;
  const shownSize = loaded.current?.size ?? size;

  const rows = listOf<RecentInterview>(dash?.recent_interviews);
  const total = dash?.recent_interviews_total ?? rows.length;
  const pageCount = Math.max(1, Math.ceil(total / shownSize));
  const first = (shownPage - 1) * shownSize + 1;
  // The controls wait while the requested page is on its way, so a click cannot build on a stale page.
  const pending = !error && (page !== shownPage || size !== shownSize);

  // A request that fails leaves the last page on screen: put the controls back to it, so the next click retries.
  useEffect(() => {
    if (error && loaded.current) {
      setPage(loaded.current.page);
      setSize(loaded.current.size);
    }
  }, [error]);

  // A page past the end comes back empty when sessions were removed: go to the last page that exists.
  const strandedPastEnd = dash !== null && rows.length === 0 && total > 0 && shownPage > 1;
  useEffect(() => {
    if (strandedPastEnd) setPage(pageCount);
  }, [strandedPastEnd, pageCount]);

  const strong = listOf<string>(dash?.skill_analysis?.strong_skills);
  const weak = listOf<string>(dash?.skill_analysis?.weak_areas);

  return (
    <div className={`${PAGE} pb-28`}>
      <MockMateTabs />
      <PageHeader title="Dashboard" subtitle="Your interview history, scores and the skills to work on next." />

      {error && <ErrorNotice message={error} onRetry={() => void reload()} />}
      {!dash && !error && <Loading label="Loading your dashboard..." />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatCard label="Total Interviews" value={dash?.total_interviews ?? 0} />
        <StatCard
          label="Average Score"
          value={Math.round(dash?.average_score || 0)}
          action={
            <button type="button" onClick={() => setShowRadar(true)} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0284C7] hover:text-[#0369A1] cursor-pointer">
              <Radar size={14} />
              <span>Score Radar</span>
            </button>
          }
        />
        <StatCard label="Completion Rate" value={`${Math.round(dash?.completion_rate || 0)}%`} />
      </div>

      {showRadar && (
        <ScoreRadarModal
          scores={dash?.type_scores}
          overall={dash?.average_score || 0}
          totalInterviews={dash?.total_interviews ?? 0}
          onClose={() => setShowRadar(false)}
        />
      )}

      <section className={`${CARD} space-y-4`}>
        <h3 className={SECTION_TITLE}>Skill Analysis</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className={LABEL}>Strong</span>
            <div className="flex flex-wrap gap-2">
              {strong.length ? strong.map((s, i) => <span key={`${s}-${i}`} className={CHIP_GOOD}>{String(s)}</span>) : <span className="text-xs text-slate-400">—</span>}
            </div>
          </div>
          <div className="space-y-2">
            <span className={LABEL}>Improve</span>
            <div className="flex flex-wrap gap-2">
              {weak.length ? weak.map((s, i) => <span key={`${s}-${i}`} className={CHIP_WARN}>{String(s)}</span>) : <span className="text-xs text-slate-400">—</span>}
            </div>
          </div>
        </div>
      </section>

      <section className={`${CARD} space-y-4`}>
        <div>
          <h3 className={SECTION_TITLE}>Recent Sessions</h3>
          <p className="text-xs text-slate-500 mt-0.5">Open a session to review every answer and the AI report.</p>
        </div>

        {rows.length ? (
          <>
            <div className="overflow-x-auto -mx-2">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr>
                    <th className={TH}>Type</th>
                    <th className={TH}>Role</th>
                    <th className={TH}>Date</th>
                    <th className={TH}>Score</th>
                    <th className={TH}>Answered</th>
                    <th className={TH}>Status</th>
                    <th className={TH}>
                      <span className="sr-only">Report</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <SessionRow key={`${r.session_id}-${i}`} r={r} />
                  ))}
                </tbody>
              </table>
            </div>

            {total > PAGE_SIZES[0] && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className={LABEL}>Rows per page</span>
                  <GlideSelect
                    options={PAGE_SIZES.map(n => ({ value: String(n), label: String(n) }))}
                    value={String(size)}
                    onChange={val => {
                      setSize(Number(val));
                      setPage(1);
                    }}
                    size="sm"
                    placement="top"
                  />
                </div>
                <span className="text-xs text-slate-500">
                  {first}–{first + rows.length - 1} of {total}
                </span>
                <div className="flex items-center gap-2">
                  <button type="button" className={BTN_SECONDARY} disabled={pending || shownPage <= 1} onClick={() => setPage(shownPage - 1)}>
                    Previous
                  </button>
                  <span className="text-xs text-slate-500">
                    Page {shownPage} of {pageCount}
                  </span>
                  <button type="button" className={BTN_SECONDARY} disabled={pending || shownPage >= pageCount} onClick={() => setPage(shownPage + 1)}>
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          dash && <p className="text-xs text-slate-500">No interviews yet.</p>
        )}
      </section>
    </div>
  );
};
