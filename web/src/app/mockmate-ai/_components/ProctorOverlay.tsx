'use client';

import React, { useEffect } from 'react';
import { Loader2, Maximize, ShieldAlert, X } from 'lucide-react';
import type { ProctorState } from '@/lib/mockmate/proctor/proctorSession';
import { SEVERITY, STRICT_STRIKE_LIMIT, type IntegrityEventKind } from '@/lib/mockmate/proctor/types';
import { BTN_PRIMARY, CARD, ICON_TILE } from './ui';

/** What the student reads when each kind of event is recorded. */
const NOTICE_TEXT: Record<IntegrityEventKind, string> = {
  tab_hidden: 'You left the interview tab. This has been recorded.',
  fullscreen_exit: 'You left fullscreen. This has been recorded.',
  window_blur: 'You switched to another window. Stay on the interview.',
  second_screen: 'A second screen is connected. Disconnect it to continue.',
  paste_blocked: 'Pasting is turned off during the interview.',
  copy_blocked: 'Copying is turned off during the interview.',
  face_missing: "We can't see your face. Stay in front of the camera.",
  multiple_faces: 'More than one person is in view. Only you should be on camera.',
  looking_away: 'Keep your eyes on the screen.',
  head_turned: 'Face the screen while you answer.',
  face_check_unavailable: "The camera check couldn't start. The other checks are still on.",
};

/** How long a warning stays before it hides itself. */
const NOTICE_MS = 6000;

export interface ProctorOverlayProps {
  state: ProctorState;
  onReturnToFullscreen(): void;
  onDismissNotice(): void;
}

function strikeText(state: ProctorState): string | null {
  if (!state.strictMode || state.strikes === 0) return null;
  const left = STRICT_STRIKE_LIMIT - state.strikes;
  return left === 1
    ? `Strike ${state.strikes} of ${STRICT_STRIKE_LIMIT}. One more ends the interview.`
    : `Strike ${state.strikes} of ${STRICT_STRIKE_LIMIT}.`;
}

/**
 * The integrity check's screens in a room: a short warning when something is recorded, a blocking
 * overlay while the student is out of fullscreen, and the end screen when strict mode stops the round.
 */
export const ProctorOverlay: React.FC<ProctorOverlayProps> = ({ state, onReturnToFullscreen, onDismissNotice }) => {
  const notice = state.notice;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onDismissNotice, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismissNotice]);

  if (state.terminated) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70" role="alertdialog" aria-modal="true" aria-labelledby="proctor-ended-title">
        <div className={`${CARD} w-full max-w-md space-y-3`}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={18} />
            </div>
            <h2 id="proctor-ended-title" className="text-base sm:text-lg font-bold text-slate-900">
              Interview Ended
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Strict mode ends the interview after {STRICT_STRIKE_LIMIT} integrity strikes. Your answers so far and what was
            recorded will appear in your report.
          </p>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500" role="status">
            <Loader2 size={16} className="animate-spin text-[#0284C7]" />
            <span>Opening your report...</span>
          </div>
        </div>
      </div>
    );
  }

  const strikes = strikeText(state);

  return (
    <>
      {!state.fullscreen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70" role="alertdialog" aria-modal="true" aria-labelledby="proctor-fullscreen-title">
          <div className={`${CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center gap-3">
              <div className={ICON_TILE}>
                <Maximize size={18} />
              </div>
              <h2 id="proctor-fullscreen-title" className="text-base sm:text-lg font-bold text-slate-900">
                Return to Fullscreen
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              The interview runs in fullscreen. Leaving it has been recorded. Return to continue.
            </p>
            {strikes && <p className="text-xs font-semibold text-rose-700">{strikes}</p>}
            <button type="button" className={`${BTN_PRIMARY} w-full`} onClick={onReturnToFullscreen} autoFocus>
              <Maximize size={14} />
              <span>Return to Fullscreen</span>
            </button>
          </div>
        </div>
      )}

      {notice && state.fullscreen && (
        <div className="fixed top-16 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
          <div
            role={SEVERITY[notice.kind] === 'major' ? 'alert' : 'status'}
            className={`pointer-events-auto w-full max-w-lg flex items-start gap-3 p-3 rounded-xl border shadow-lg ${
              SEVERITY[notice.kind] === 'major' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <ShieldAlert size={16} className="shrink-0 mt-0.5" />
            <div className="flex-1 space-y-0.5">
              <p className="text-xs font-semibold leading-relaxed">{NOTICE_TEXT[notice.kind]}</p>
              {strikes && SEVERITY[notice.kind] === 'major' && <p className="text-[11px] font-medium">{strikes}</p>}
            </div>
            <button type="button" onClick={onDismissNotice} aria-label="Dismiss warning" className="shrink-0 p-0.5 rounded-md hover:bg-black/5 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
