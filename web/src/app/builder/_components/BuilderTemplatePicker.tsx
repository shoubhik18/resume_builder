import React from 'react';
import { X } from 'lucide-react';
import { TemplateMeta } from '@/types/resume';

export interface BuilderTemplatePickerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTemplateId: string;
  onSelectTemplate: (template: TemplateMeta) => void;
  templateFilter: 'all' | 'ats' | 'two-column';
  setTemplateFilter: (filter: 'all' | 'ats' | 'two-column') => void;
  templates: TemplateMeta[];
}

export const BuilderTemplatePicker: React.FC<BuilderTemplatePickerProps> = ({
  isOpen,
  onClose,
  activeTemplateId,
  onSelectTemplate,
  templateFilter,
  setTemplateFilter,
  templates,
}) => {
  if (!isOpen) return null;

  const filteredTemplates = templates.filter((t) => {
    if (templateFilter === 'ats') {
      return t.category === 'ATS-Friendly' || t.layout === 'Single-column';
    }
    if (templateFilter === 'two-column') {
      return t.layout.includes('Two-column');
    }
    return true;
  });

  return (
    <div className="w-80 border-l border-slate-200 bg-white p-4 overflow-y-auto shrink-0 select-none no-print">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200">
        <h3 className="font-bold text-slate-800 text-sm">Choose Template</h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100"
          aria-label="Close template drawer"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex items-center gap-1.5 mb-3 flex-wrap">
        <button
          type="button"
          onClick={() => setTemplateFilter('all')}
          className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
            templateFilter === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All ({templates.length})
        </button>
        <button
          type="button"
          onClick={() => setTemplateFilter('ats')}
          className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
            templateFilter === 'ats'
              ? 'bg-emerald-600 text-white'
              : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
          }`}
        >
          ✓ 100% ATS Proof
        </button>
        <button
          type="button"
          onClick={() => setTemplateFilter('two-column')}
          className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
            templateFilter === 'two-column'
              ? 'bg-indigo-600 text-white'
              : 'bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100'
          }`}
        >
          Creative / Two-Column
        </button>
      </div>

      <div className="space-y-3">
        {filteredTemplates.map((t) => {
          const isAts = t.category === 'ATS-Friendly' || t.layout === 'Single-column';
          const isSelected = activeTemplateId === t.id;

          return (
            <div
              key={t.id}
              onClick={() => onSelectTemplate(t)}
              className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${
                isSelected
                  ? 'border-[#0284C7] bg-sky-50/50 ring-2 ring-[#0284C7]/20 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{t.name}</span>
                <div className="flex items-center gap-1">
                  {isAts && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      ATS PROOF
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 uppercase">{t.category}</span>
                </div>
              </div>
              <div className="text-[10px] text-slate-400 mt-1 font-mono">
                Layout: {t.layout}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
