'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { loadIntegrityRecord } from '@/lib/mockmate/proctor/integrityLog';
import {
  END_REASON_LABELS,
  EVENT_LABELS,
  formatDuration,
  fromDevice,
  fromServer,
  type IntegrityView,
} from '@/lib/mockmate/proctor/integrityReport';
import type { IntegritySeverity, ServerIntegrity } from '@/lib/mockmate/proctor/types';
import { CARD, CHIP_BAD, CHIP_GOOD, CHIP_NEUTRAL, CHIP_WARN, HINT, LABEL, SECTION_TITLE, TD, TH } from './ui';

const SEVERITY_CHIP: Record<IntegritySeverity, string> = {
  major: CHIP_BAD,
  warning: CHIP_WARN,
  info: CHIP_NEUTRAL,
};

function clockTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
    <span className={`${LABEL} block`}>{label}</span>
    <span className="text-lg font-extrabold text-slate-900">{value}</span>
  </div>
);

const IntegrityBody: React.FC<{ view: IntegrityView }> = ({ view }) => {
  const details = [
    view.endReason ? END_REASON_LABELS[view.endReason] : null,
    view.strictMode ? 'Strict mode on' : null,
    view.faceCheckAvailable === false ? "Face check couldn't run" : null,
  ].filter(Boolean);

  return (
    <section className={`${CARD} space-y-4`} aria-labelledby="integrity-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              view.flagged ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {view.flagged ? <ShieldAlert size={18} /> : <ShieldCheck size={18} />}
          </div>
          <div>
            <h3 id="integrity-title" className={SECTION_TITLE}>
              Integrity
            </h3>
            {details.length > 0 && <p className="text-xs text-slate-500">{details.join(' · ')}</p>}
          </div>
        </div>
        <span className={view.flagged ? CHIP_BAD : CHIP_GOOD}>{view.flagged ? 'Flagged' : 'No concerns'}</span>
      </div>

      {view.totalEvents === 0 ? (
        <p className="text-xs text-slate-500">Nothing was recorded during this interview.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Events" value={String(view.totalEvents)} />
            <Stat label="Serious" value={String(view.majorEvents)} />
            <Stat label="Time Away" value={view.timeAwayMs > 0 ? formatDuration(view.timeAwayMs) : '0 s'} />
          </div>

          <div className="flex flex-wrap gap-2">
            {view.byKind.map(entry => (
              <span key={entry.kind} className={SEVERITY_CHIP[entry.severity]}>
                {EVENT_LABELS[entry.kind] ?? entry.kind} · {entry.count}
              </span>
            ))}
          </div>

          {view.events.length > 0 && (
            <details className="group">
              <summary className="text-xs font-semibold text-[#0284C7] cursor-pointer select-none">
                Show timeline ({view.events.length})
              </summary>
              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className={TH}>Time</th>
                      <th className={TH}>Question</th>
                      <th className={TH}>What Happened</th>
                      <th className={TH}>Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.events.map(event => (
                      <tr key={event.id} className="border-t border-slate-100">
                        <td className={TD}>{clockTime(event.startedAt)}</td>
                        <td className={TD}>{event.questionNumber ? `Q${event.questionNumber}` : '—'}</td>
                        <td className={TD}>
                          <span className={SEVERITY_CHIP[event.severity]}>{EVENT_LABELS[event.kind] ?? event.kind}</span>
                        </td>
                        <td className={TD}>{formatDuration(event.durationMs) || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {view.truncated && <p className={`${HINT} mt-2`}>Showing the first {view.events.length} events.</p>}
            </details>
          )}
        </>
      )}

      {view.source === 'device' && (
        <p className={HINT}>From this device&apos;s record: the server had no integrity data for this session.</p>
      )}
    </section>
  );
};

/**
 * The report's integrity section. It shows the server's record, or this device's log when the server
 * has none (for example a session from before the integrity check). Nothing is shown when neither has
 * anything, such as an older session opened on another device.
 */
export const IntegritySection: React.FC<{ sessionId: string; integrity: ServerIntegrity | null | undefined }> = ({
  sessionId,
  integrity,
}) => {
  // The device log is read after mounting: localStorage only exists in the browser.
  const [deviceView, setDeviceView] = useState<IntegrityView | null>(null);
  useEffect(() => {
    if (integrity) return;
    const record = loadIntegrityRecord(sessionId);
    setDeviceView(record ? fromDevice(record) : null);
  }, [sessionId, integrity]);

  const view = integrity ? fromServer(integrity) : deviceView;
  return view ? <IntegrityBody view={view} /> : null;
};
