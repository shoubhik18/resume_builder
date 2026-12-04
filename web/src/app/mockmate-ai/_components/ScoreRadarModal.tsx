'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { INTERVIEW_TYPES } from '@/lib/mockmate/interview/types';
import type { InterviewType } from '@/lib/mockmate/interview/types';
import type { TypeScore } from '@/lib/mockmate/types';
import { KICKER } from './ui';

/** The four spokes, clockwise from the top. */
const AXES: InterviewType[] = ['technical', 'hr', 'star', 'coding'];

/** One colour per round, taken from the app's palette (sky is the brand colour). */
const AXIS_COLOR: Record<InterviewType, string> = {
  technical: '#0284C7',
  hr: '#6d28d9',
  star: '#d97706',
  coding: '#059669',
};

const CX = 230;
const CY = 200;
const RADIUS = 136;
const RINGS = [25, 50, 75, 100];

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** Where `value` (0-100) lands on spoke `index`; spoke 0 points up, then clockwise. */
function point(index: number, value: number): [number, number] {
  const angle = (-90 + index * 90) * (Math.PI / 180);
  const r = (RADIUS * clamp(value)) / 100;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

const polygon = (values: number[]) => values.map((v, i) => point(i, v).join(',')).join(' ');

/** Label anchor for each spoke, outside the 100 ring: the name line and the score line. */
const LABEL_SPOT = [
  { x: CX, y: CY - RADIUS - 42, anchor: 'middle' },
  { x: CX + RADIUS + 24, y: CY - 4, anchor: 'start' },
  { x: CX, y: CY + RADIUS + 34, anchor: 'middle' },
  { x: CX - RADIUS - 24, y: CY - 4, anchor: 'end' },
] as const;

interface Row {
  type: InterviewType;
  label: string;
  average: number;
  sessions: number;
}

function toRows(scores: Record<string, TypeScore | null> | null | undefined): Row[] {
  return AXES.map(type => {
    const entry = scores?.[type];
    const sessions = Math.max(0, Math.round(Number(entry?.sessions) || 0));
    return {
      type,
      label: INTERVIEW_TYPES[type].label,
      sessions,
      average: sessions ? clamp(Number(entry?.average) || 0) : 0,
    };
  });
}

const sessionsText = (n: number) => (n === 0 ? 'No sessions yet' : `${n} ${n === 1 ? 'session' : 'sessions'}`);

interface Props {
  /** Per-type averages from the dashboard API. */
  scores: Record<string, TypeScore | null> | null | undefined;
  /** The headline average across every scored session. */
  overall: number;
  totalInterviews: number;
  onClose: () => void;
}

/** Popup with a four-spoke radar of the average score for each interview type, and a legend. */
export const ScoreRadarModal: React.FC<Props> = ({ scores, overall, totalInterviews, onClose }) => {
  const rows = toRows(scores);
  const hasData = rows.some(r => r.sessions > 0);
  const [active, setActive] = useState<InterviewType | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  // Take focus on open, give it back to the opener on close, and keep the page still behind.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = scroll;
      opener?.focus?.();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    // Keep Tab inside the popup.
    const focusable = panel.current?.querySelectorAll<HTMLElement>("button, [href], [tabindex]:not([tabindex='-1'])");
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const summary = rows.map(r => `${r.label} ${r.sessions ? Math.round(r.average) : 'no sessions'}`).join(', ');

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs no-print"
      onKeyDown={onKeyDown}
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="radar-title"
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-5 flex items-start justify-between gap-4 border-b border-slate-100">
          <div>
            <span className={`${KICKER} block`}>Performance Profile</span>
            <h3 id="radar-title" className="text-base font-bold text-slate-900 mt-0.5">
              Average Score by Interview Type
            </h3>
          </div>
          <button
            ref={closeBtn}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-6 items-center">
          <svg
            viewBox="0 0 460 412"
            className="w-full h-auto"
            role="img"
            aria-label={`Radar chart of average scores out of 100: ${summary}`}
          >
            {RINGS.map(v => (
              <polygon key={v} points={polygon([v, v, v, v])} className="fill-none stroke-slate-200" strokeWidth={1} />
            ))}
            {AXES.map((type, i) => {
              const [x, y] = point(i, 100);
              return <line key={type} x1={CX} y1={CY} x2={x} y2={y} className="stroke-slate-200" strokeWidth={1} />;
            })}
            {RINGS.map(v => (
              <text key={v} x={CX + 6} y={CY - (RADIUS * v) / 100 + 11} className="fill-slate-400" fontSize={10}>
                {v}
              </text>
            ))}

            {hasData && (
              <g>
                <polygon
                  points={polygon(rows.map(r => r.average))}
                  className="fill-sky-500/15 stroke-[#0284C7]"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                {rows.map((r, i) => {
                  if (!r.sessions) return null;
                  const [x, y] = point(i, r.average);
                  return (
                    <g key={r.type}>
                      <circle
                        cx={x}
                        cy={y}
                        r={16}
                        fill="transparent"
                        onMouseEnter={() => setActive(r.type)}
                        onMouseLeave={() => setActive(null)}
                      />
                      <circle
                        cx={x}
                        cy={y}
                        r={active === r.type ? 8 : 6}
                        fill={AXIS_COLOR[r.type]}
                        className="stroke-white pointer-events-none"
                        strokeWidth={2}
                      />
                      <title>{`${r.label}: ${Math.round(r.average)} / 100 (${sessionsText(r.sessions)})`}</title>
                    </g>
                  );
                })}
              </g>
            )}

            {rows.map((r, i) => {
              const spot = LABEL_SPOT[i];
              return (
                <text
                  key={r.type}
                  x={spot.x}
                  y={spot.y}
                  textAnchor={spot.anchor}
                  className={active === r.type ? 'fill-slate-900' : 'fill-slate-600'}
                >
                  <tspan fontSize={13} fontWeight={700}>
                    {r.label}
                  </tspan>
                  <tspan x={spot.x} dy={25} fontSize={20} fontWeight={800} fill={AXIS_COLOR[r.type]}>
                    {r.sessions ? Math.round(r.average) : '—'}
                  </tspan>
                </text>
              );
            })}
          </svg>

          <div className="space-y-4">
            <ul className="space-y-2">
              {rows.map(r => (
                <li
                  key={r.type}
                  onMouseEnter={() => setActive(r.type)}
                  onMouseLeave={() => setActive(null)}
                  className={`p-3 rounded-xl border transition-colors ${
                    active === r.type ? 'bg-slate-50 border-slate-300' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: AXIS_COLOR[r.type] }} aria-hidden="true" />
                      <span className="text-xs font-bold text-slate-900">{r.label}</span>
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {r.sessions ? Math.round(r.average) : '—'}
                      {r.sessions > 0 && <small className="text-[10px] font-semibold text-slate-400">/100</small>}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{sessionsText(r.sessions)}</div>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                    <div className="h-full rounded-full" style={{ width: `${r.average}%`, background: AXIS_COLOR[r.type] }} />
                  </div>
                </li>
              ))}
            </ul>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-center">
              <span className={`${KICKER} block`}>Overall Average</span>
              <strong className="text-2xl font-black text-[#0284C7]">{Math.round(overall)}</strong>
              <span className="block text-[11px] text-slate-500">
                across {totalInterviews} {totalInterviews === 1 ? 'interview' : 'interviews'}
              </span>
            </div>
          </div>
        </div>

        <p className="px-5 pb-5 text-[11px] text-slate-400">
          {hasData
            ? 'Each average covers the scored sessions of that type. A type with no sessions plots at the centre.'
            : 'Complete an interview to see how your scores compare across technical, HR, STAR and coding.'}
        </p>
      </div>
    </div>,
    document.body,
  );
};
