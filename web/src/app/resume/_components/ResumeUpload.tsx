import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '@/context';
import { TEMPLATES, ResumeTemplateRenderer } from '@/lib/templates';
import { A4_WIDTH_PX, A4_HEIGHT_PX } from '@/lib/resume/page-layout';
import { TemplateMeta, BuilderResume } from '@/types/resume';
import { SAMPLE_BUILDER_RESUME, saveParsedResume } from '@/services/storage';
import { apiCreateResume, apiUploadResume } from '@/services/api';
import type { StoredExperienceLevel } from '@/lib/ats/stored-score';
import { GlideSelect } from '@/components/common/GlideSelect';
import {
  FileText,
  ArrowRight,
  Check,
  Sparkles,
  Search,
  Eye,
  X,
  Upload,
  Loader2,
  FileUp,
  AlertCircle,
  FolderOpen,
  Plus
} from 'lucide-react';

export const ResumeUpload: React.FC = () => {
  const { navigateTo, addNotification, setIsSidebarCollapsed } = useApp();

  // State: Resume Name & Selected Template
  const [resumeName, setResumeName] = useState<string>('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('ms-word');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [previewTemplate, setPreviewTemplate] = useState<TemplateMeta | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState<string>('');
  const [experienceLevel, setExperienceLevel] = useState<StoredExperienceLevel | ''>('');
  const [createError, setCreateError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = ['All', 'ATS-Friendly', 'Professional', 'Minimal', 'Creative'];

  // Currently selected template object
  const currentSelectedTemplate = TEMPLATES.find(t => t.id === selectedTemplateId) || TEMPLATES[0];

  // Filter templates based on category and search query
  const filteredTemplates = TEMPLATES.filter(t => {
    const matchesCat = selectedCategory === 'All' || t.category === selectedCategory;
    const matchesSearch =
      !searchQuery ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.industries.some(i => i.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  // Handle template card click: select the template AND open its full A4 preview
  const handleCardClick = (template: TemplateMeta) => {
    setSelectedTemplateId(template.id);
    setPreviewTemplate(template);
  };

  // Create a blank resume through the API with a confirmed experience level
  const handleCreateResume = async (templateIdToUse?: string) => {
    if (!experienceLevel) {
      setCreateError('Choose Fresher, Entry, Experienced, or Senior before creating a blank resume.');
      return;
    }
    const activeId = templateIdToUse || selectedTemplateId;
    const templateMeta = TEMPLATES.find(t => t.id === activeId) || currentSelectedTemplate;
    const finalTitle = resumeName.trim() || `${templateMeta.name} Resume`;

    setIsCreating(true);
    setCreateError(null);

    try {
      setIsSidebarCollapsed(true);
      const { resume, error } = await apiCreateResume(finalTitle, activeId, experienceLevel);
      if (!resume?.id) {
        setCreateError(error || 'The blank resume was not created.');
        addNotification('Create Failed', error || 'The blank resume was not created.', 'error');
        return;
      }
      setPreviewTemplate(null);
      addNotification(
        'Resume Initialized',
        `Created blank "${finalTitle}" with the ${templateMeta.name} template.`,
        'success'
      );
      navigateTo('builder', { resumeId: resume.id });
    } catch (err: any) {
      setCreateError(err?.message || 'The blank resume was not created.');
      addNotification('Create Failed', err?.message || 'The blank resume was not created.', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  // Optional PDF file handling
  const handleFileSelect = (file: File) => {
    setFileError(null);
    const validExtensions = ['.pdf', '.docx'];
    const lowerName = file.name.toLowerCase();
    const isValidExt = validExtensions.some(ext => lowerName.endsWith(ext));
    const isValidMime =
      file.type === 'application/pdf' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      isValidExt;

    if (!isValidMime) {
      setFileError('Only PDF and DOCX files are allowed.');
      setSelectedFile(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFileError('File exceeds 10MB maximum upload limit.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleStartParsing = async () => {
    if (!selectedFile) return;
    setIsProcessing(true);
    setProcessingStage('Uploading document to parser...');

    try {
      const result = await apiUploadResume(selectedFile);
      if (result.resumeId && result.canonical) {
        saveParsedResume(result.resumeId, result.canonical);
        setIsProcessing(false);
        const uploadedName = selectedFile.name;
        setSelectedFile(null);
        addNotification('Parsing Complete', `Parsed "${uploadedName}". Opening editor for your resume.`, 'success');
        if (result.extractionWarnings?.length) {
          addNotification(
            'Extraction notice',
            result.extractionWarnings.slice(0, 3).join(' '),
            'warning'
          );
        }
        navigateTo('builder', { resumeId: result.resumeId });
        return;
      }
      setIsProcessing(false);
      const errMsg = result.error || 'Failed to extract resume data.';
      setFileError(errMsg);
      addNotification('Upload Failed', errMsg, 'error');
    } catch (err: any) {
      setIsProcessing(false);
      setFileError(err?.message || 'Error uploading file.');
    }
  };

  return (
    <div className="max-w-[1240px] mx-auto p-4 sm:p-6 lg:p-8 space-y-5 animate-in fade-in duration-150 pb-32">
      {/* Top Action Bar */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('choose-template-section');
            if (el) {
              const headerHeight = 64; // Sticky Header h-16
              const topSpacing = 20;   // Breathing room below header
              const y = el.getBoundingClientRect().top + window.pageYOffset - (headerHeight + topSpacing);
              window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
            }
          }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-2xs bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] text-white"
        >
          <Plus size={16} />
          <span>Create Resume</span>
        </button>
      </div>

      {/* Upload & Auto-Fill — always visible */}
      <div className="bg-white rounded-2xl border border-sky-200/80 p-5 sm:p-6 shadow-sm space-y-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileUp size={16} className="text-[#0284C7]" />
            <span>Upload & Auto-Fill Resume</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload a PDF or DOCX. After parsing you will review the extracted information, confirm your experience level, then open the builder.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc"
          className="hidden"
          onChange={e => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
        />

        <div
          onDragOver={e => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={e => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              handleFileSelect(e.dataTransfer.files[0]);
            }
          }}
          className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center transition-all ${isDragging
            ? 'border-[#0284C7] bg-sky-50/60 scale-[1.005]'
            : 'border-slate-300 hover:border-[#0284C7]/60 bg-slate-50/50 hover:bg-sky-50/20'
            }`}
        >
          <div className="w-12 h-12 rounded-2xl bg-sky-100/70 text-[#0284C7] flex items-center justify-center mx-auto mb-3 shadow-2xs">
            <Upload size={22} />
          </div>

          <p className="text-sm font-bold text-slate-800">
            Drag and drop your resume file here
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports PDF, DOCX (up to 10MB)
          </p>

          <div className="mt-5 pt-4 border-t border-slate-200/60 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm rounded-xl border border-slate-300 hover:border-slate-400 shadow-2xs transition-all cursor-pointer hover:shadow-xs active:scale-[0.98]"
            >
              <FolderOpen size={16} className="text-[#0284C7]" />
              <span>Open Files</span>
            </button>
          </div>
        </div>

        {selectedFile && (
          <div className="p-3.5 bg-sky-50/80 rounded-xl border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-100">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-white border border-sky-200 flex items-center justify-center text-[#0284C7] shrink-0 shadow-2xs">
                <FileText size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  {(selectedFile.size / 1024).toFixed(1)} KB • Ready to extract
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
              >
                Remove
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleStartParsing}
                className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-lg shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>{processingStage || 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <span>Extract & Open Resume</span>
                    <ArrowRight size={13} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {fileError && (
          <div className="flex items-center gap-2 text-xs text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-200">
            <AlertCircle size={15} className="shrink-0" />
            <span>{fileError}</span>
          </div>
        )}
      </div>

      {/* Choose Template Section */}
      <div id="choose-template-section" className="space-y-6 scroll-mt-[84px]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Choose a Template
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Click any template to view its full-page preview and select your layout.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-64">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search templates..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] shadow-2xs"
            />
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/60 max-w-fit">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${selectedCategory === cat
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map(template => {
            const isSelected = selectedTemplateId === template.id;
            const sampleResumeForTemplate: BuilderResume = {
              ...SAMPLE_BUILDER_RESUME,
              templateId: template.id,
              title: template.name,
            };

            return (
              <div
                key={template.id}
                onClick={() => handleCardClick(template)}
                className={`group bg-white rounded-2xl border transition-all flex flex-col justify-between cursor-pointer relative overflow-hidden ${isSelected
                  ? 'border-2 border-[#0284C7] shadow-lg ring-2 ring-[#0284C7]/20'
                  : 'border-slate-200 hover:border-slate-300 shadow-2xs hover:shadow-md'
                  }`}
              >
                {/* Template Visual Thumbnail */}
                <div className="relative h-64 bg-slate-100 overflow-hidden border-b border-slate-100">
                  <div className="absolute inset-0 pointer-events-none transform scale-[0.42] origin-top-left w-[238%] h-[238%] bg-white p-3">
                    <ResumeTemplateRenderer resume={sampleResumeForTemplate} isThumbnail={true} />
                  </div>

                  {/* Top Left Badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-white/95 text-slate-700 border border-slate-200 shadow-2xs backdrop-blur-xs">
                      {template.category}
                    </span>
                    {template.badge && (
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider text-white shadow-2xs ${template.badge === 'POPULAR' ? 'bg-[#0284C7]' : 'bg-emerald-600'
                          }`}
                      >
                        {template.badge}
                      </span>
                    )}
                  </div>

                  {/* Selected Indicator Badge */}
                  {isSelected && (
                    <div className="absolute top-3 right-3 z-10 flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0284C7] text-white text-[11px] font-bold shadow-md">
                      <Check size={12} strokeWidth={3} />
                      <span>Selected</span>
                    </div>
                  )}

                  {/* Hover Overlay with Preview CTA */}
                  <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-[1px] flex items-center justify-center p-4 z-10">
                    <div className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold shadow-lg flex items-center gap-2 transform translate-y-2 group-hover:translate-y-0 transition-all">
                      <Eye size={15} className="text-[#0284C7]" />
                      <span>Click to View Full Resume</span>
                    </div>
                  </div>
                </div>

                {/* Template Info Card Footer */}
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-sm text-slate-900 group-hover:text-[#0284C7] transition-colors truncate">
                      {template.name}
                    </h4>
                    <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded shrink-0">
                      {template.layout}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-400 text-[11px]">
                      {template.category}
                    </span>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleCardClick(template);
                      }}
                      className="font-bold text-[#0284C7] flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Eye size={13} />
                      <span>Preview Full Resume</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Template Full A4 Page Preview Modal */}
      {previewTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl w-full max-w-6xl h-[94vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
            {/* Modal Header: Template Meta & Close Button */}
            <div className="px-5 py-3.5 sm:px-6 border-b border-slate-100 bg-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span>{previewTemplate.name} Template</span>
                    <span className="text-[11px] font-semibold text-[#0284C7] bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-full">
                      {previewTemplate.category}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 hidden sm:block">
                    {previewTemplate.layout} • Standard A4 Printable Layout (100%)
                  </p>
                </div>
              </div>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body: Full-Sheet Authentic A4 Printable Canvas Container at 100% Scale */}
            <div className="flex-1 overflow-y-auto overflow-x-auto p-4 sm:p-8 bg-slate-200/80 flex justify-center items-start">
              <div
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  minHeight: `${A4_HEIGHT_PX}px`,
                }}
                className="bg-white shadow-2xl rounded-sm border border-slate-300 shrink-0 my-2"
              >
                <ResumeTemplateRenderer
                  resume={{
                    ...SAMPLE_BUILDER_RESUME,
                    templateId: previewTemplate.id,
                    title: resumeName.trim() || `${previewTemplate.name} Resume`,
                  }}
                  isThumbnail={false}
                />
              </div>
            </div>

            {/* Modal Footer CTA */}
            <div className="px-5 py-4 sm:px-6 border-t border-slate-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-700 text-center sm:text-left">
                <span className="text-slate-400 mr-1.5 font-medium">Resume Name:</span>
                <span className="font-bold text-slate-900 text-sm">
                  {resumeName.trim() || `${previewTemplate.name} Resume`}
                </span>
              </div>

              {createError && <p className="text-xs text-rose-600 font-medium sm:text-right w-full sm:w-auto">{createError}</p>}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
                <GlideSelect
                  options={[
                    { value: '', label: 'Experience level' },
                    { value: 'fresher', label: 'Fresher' },
                    { value: 'entry', label: 'Entry' },
                    { value: 'experienced', label: 'Experienced' },
                    { value: 'senior', label: 'Senior' }
                  ]}
                  value={experienceLevel}
                  onChange={(val) => setExperienceLevel(val as StoredExperienceLevel | '')}
                  placeholder="Experience level"
                  menuWidth={180}
                  size="sm"
                  placement="top"
                />
                <button
                  type="button"
                  disabled={isCreating}
                  onClick={() => handleCreateResume(previewTemplate.id)}
                  className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:bg-[#075985] disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-sky-500/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  {isCreating ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Creating Resume...</span>
                    </>
                  ) : (
                    <>
                      <span>Create blank resume with this template</span>
                      <ArrowRight size={14} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResumeUpload;
