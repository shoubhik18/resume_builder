import React, { useEffect, useRef } from 'react';
import { useApp } from '@/context';
import { AlertTriangle, X } from 'lucide-react';

export const ConfirmModal: React.FC = () => {
  const { confirmDialog, closeConfirmDialog } = useApp();
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirmDialog) {
      confirmBtnRef.current?.focus();
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeConfirmDialog();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [confirmDialog, closeConfirmDialog]);

  if (!confirmDialog) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs no-print"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="p-5 flex items-start gap-4">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${confirmDialog.isDestructive ? 'bg-rose-50 text-rose-600' : 'bg-sky-50 text-[#0284C7]'
              }`}
          >
            <AlertTriangle size={20} />
          </div>
          <div className="flex-1">
            <h3 id="confirm-modal-title" className="text-base font-bold text-slate-900">
              {confirmDialog.title}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {confirmDialog.message}
            </p>
          </div>
          <button
            onClick={closeConfirmDialog}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            onClick={() => {
              confirmDialog.onCancel?.();
              closeConfirmDialog();
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            {confirmDialog.cancelLabel || 'Cancel'}
          </button>
          <button
            ref={confirmBtnRef}
            onClick={() => {
              confirmDialog.onConfirm();
              closeConfirmDialog();
            }}
            className={`px-4 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer ${confirmDialog.isDestructive
                ? 'bg-rose-600 hover:bg-rose-700 shadow-xs'
                : 'bg-[#0284C7] hover:bg-[#0369A1] shadow-xs'
              }`}
          >
            {confirmDialog.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
