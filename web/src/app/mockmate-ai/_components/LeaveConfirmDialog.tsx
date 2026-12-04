'use client';

import React from 'react';
import { LogOut } from 'lucide-react';
import { BTN_PRIMARY, BTN_SECONDARY, CARD } from './ui';

export interface LeaveConfirmDialogProps {
  onStay(): void;
  onLeave(): void;
}

/**
 * Shown when the student presses the browser's Back during a round. Leaving ends the interview, as
 * "End Interview" does; "Keep Going" is the default, so a stray Back changes nothing.
 */
export const LeaveConfirmDialog: React.FC<LeaveConfirmDialogProps> = ({ onStay, onLeave }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70"
    role="alertdialog"
    aria-modal="true"
    aria-labelledby="leave-title"
    aria-describedby="leave-text"
  >
    <div className={`${CARD} w-full max-w-md space-y-4`}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <LogOut size={18} />
        </div>
        <h2 id="leave-title" className="text-base sm:text-lg font-bold text-slate-900">
          Leave the Interview?
        </h2>
      </div>
      <p id="leave-text" className="text-xs sm:text-sm text-slate-600 leading-relaxed">
        Going back ends this interview. Your answers so far will be in your report.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={onLeave}>
          Yes, End
        </button>
        <button type="button" className={BTN_PRIMARY} onClick={onStay} autoFocus>
          Keep Going
        </button>
      </div>
    </div>
  </div>
);
