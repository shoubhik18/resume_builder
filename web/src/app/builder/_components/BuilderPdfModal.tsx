import React from 'react';
import { FileText, Download, X, Loader2 } from 'lucide-react';

export interface BuilderPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  previewPageCount: number;
  isDownloadingPdf: boolean;
  onDownload: () => void;
  modalPdfUrl: string | null;
  isPreviewRendering: boolean;
  previewError: string | null;
}

export const BuilderPdfModal: React.FC<BuilderPdfModalProps> = ({
  isOpen,
  onClose,
  title = 'Resume Preview',
  previewPageCount,
  isDownloadingPdf,
  onDownload,
  modalPdfUrl,
  isPreviewRendering,
  previewError,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 md:p-8 no-print animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[90vh] max-h-[920px] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Popup Header */}
        <div className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-[#0284C7] shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {title}
                </h3>
                <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-50 text-[#0284C7] border border-sky-200">
                  PDF Preview
                </span>
                <span className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-600 border border-slate-200">
                  {previewPageCount} {previewPageCount === 1 ? 'Page' : 'Pages'}
                </span>
              </div>
            </div>
          </div>

          {/* Actions: Download PDF & Close */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              disabled={isDownloadingPdf}
              className="px-4 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] disabled:opacity-60 text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              {isDownloadingPdf ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Downloading...</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>Download PDF</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Close (Esc)"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Popup Body: Embedded PDF iframe */}
        <div className="flex-1 w-full h-full bg-slate-100 overflow-hidden relative flex items-center justify-center">
          {modalPdfUrl ? (
            <iframe
              src={`${modalPdfUrl}#toolbar=0&navpanes=0&scrollbar=1&view=FitH`}
              title="Resume PDF Preview"
              className="w-full h-full border-0 bg-transparent"
            />
          ) : isPreviewRendering ? (
            <div className="flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={32} className="animate-spin text-[#0284C7]" />
              <span className="text-sm font-medium text-slate-700">Generating PDF preview…</span>
            </div>
          ) : (
            <div className="text-sm text-rose-600 bg-rose-50 p-6 rounded-xl border border-rose-200 text-center">
              {previewError || 'Unable to generate PDF preview.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
