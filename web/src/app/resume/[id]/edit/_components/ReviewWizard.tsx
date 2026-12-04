import React, { useState, useEffect } from 'react';
import { useApp } from '@/context';
import { CanonicalResume, SkillCategory } from '@/types/resume';
import { getParsedResume, saveParsedResume } from '@/services/storage';
import { apiConfirmExperienceLevel, apiSaveReviewedResume, mapReviewResumeFromGetResponse } from '@/services/api';
import { invalidateOfficialAtsScore } from '@/lib/ats/official-ats-score';
import { getAccessToken } from '@/lib/auth/token-storage';
import { GlideSelect, MonthYearPicker } from '@/components/common';
import {
  User,
  FileText,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Award,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  ExternalLink,
  Sparkles,
  Save,
  Check,
  Globe,
  Github,
  Linkedin,
  Code2,
  ArrowLeft
} from 'lucide-react';

interface Props {
  resumeId: string;
}

const STEP_DEFINITIONS = [
  { step: 1, label: 'Personal Information', icon: User },
  { step: 2, label: 'Summary & 13 Skills', icon: FileText },
  { step: 3, label: 'Experience', icon: Briefcase },
  { step: 4, label: 'Education', icon: GraduationCap },
  { step: 5, label: 'Projects', icon: FolderGit2 },
  { step: 6, label: 'Certifications', icon: Award },
  { step: 7, label: 'Additional sections', icon: Layers },
  { step: 8, label: 'Confirm experience level', icon: CheckCircle2 }
];

const SKILL_BUCKETS: Array<{ key: SkillCategory; label: string; placeholder: string }> = [
  { key: 'languages', label: '1. Programming Languages', placeholder: 'e.g. Python, TypeScript, Go' },
  { key: 'frontend', label: '2. Frontend Frameworks', placeholder: 'e.g. React, Next.js, Tailwind' },
  { key: 'backend', label: '3. Backend & APIs', placeholder: 'e.g. Node.js, FastAPI, GraphQL' },
  { key: 'database', label: '4. Databases & Storage', placeholder: 'e.g. PostgreSQL, Redis, ClickHouse' },
  { key: 'cloud', label: '5. Cloud Platforms', placeholder: 'e.g. AWS, GCP, Azure' },
  { key: 'devops', label: '6. DevOps & CI/CD', placeholder: 'e.g. Docker, Kubernetes, Terraform' },
  { key: 'testing', label: '7. Testing & QA', placeholder: 'e.g. Jest, PyTest, Playwright' },
  { key: 'ai', label: '8. AI & Machine Learning', placeholder: 'e.g. PyTorch, vLLM, LangChain' },
  { key: 'operatingSystems', label: '9. Operating Systems', placeholder: 'e.g. Linux, macOS, Unix' },
  { key: 'mobile', label: '10. Mobile Development', placeholder: 'e.g. React Native, Swift, Kotlin' },
  { key: 'tools', label: '11. Developer Tools', placeholder: 'e.g. Git, Webpack, Postman' },
  { key: 'softSkills', label: '12. Leadership & Soft Skills', placeholder: 'e.g. Mentorship, System Architecture' },
  { key: 'miscellaneous', label: '13. Miscellaneous / Other', placeholder: 'e.g. Vector Search, Quantization' }
];

export const ReviewWizard: React.FC<Props> = ({ resumeId }) => {
  const { navigateTo, addNotification } = useApp();

  const [currentStep, setCurrentStep] = useState(1);
  const [resumeData, setResumeData] = useState<CanonicalResume | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmedScore, setConfirmedScore] = useState<number | null>(null);
  const [sectionSummary, setSectionSummary] = useState<string>('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'empty' | 'error' | 'ready'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newSkillInput, setNewSkillInput] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoadState('loading');
    setLoadError(null);
    const token = getAccessToken();
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    fetch(`/api/resumes/${resumeId}`, { headers })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || !data.resume?.canonicalResume) {
          const cached = getParsedResume(resumeId);
          if (cached) {
            setResumeData(cached);
            setExperienceLevel(cached.metadata?.recommendedExperienceLevel || '');
            setLoadState('ready');
            return;
          }
          setLoadState(response.ok ? 'empty' : 'error');
          setLoadError(data.message || data.error || 'This resume could not be loaded.');
          return;
        }
        const mapped = mapReviewResumeFromGetResponse(data);
        const recommended = data.recommendedExperienceLevel || data.resume?.recommendedExperienceLevel || null;
        if (recommended) mapped.metadata.recommendedExperienceLevel = recommended;
        setResumeData(mapped);
        setExperienceLevel(recommended || '');
        saveParsedResume(resumeId, mapped);
        setLoadState('ready');
      })
      .catch(() => {
        if (!active) return;
        setLoadState('error');
        setLoadError('This resume could not be loaded.');
      });
    return () => { active = false; };
  }, [resumeId]);

  if (!resumeData) {
    return (
      <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
          <FileText size={24} />
        </div>
        <h3 className="text-base font-bold text-slate-900">
          {loadState === 'error' ? 'This resume could not be loaded' : loadState === 'empty' ? 'This resume has no parsed content' : 'Loading the parsed resume'}
        </h3>
        <p className="text-xs text-slate-500">{loadError || 'The review form opens after the parsed resume is loaded.'}</p>
      </div>
    );
  }

  const updateField = (updater: (prev: CanonicalResume) => CanonicalResume) => {
    setResumeData(prev => {
      if (!prev) return prev;
      const updated = updater(prev);
      setIsDirty(true);
      return updated;
    });
  };

  // Skill management
  const addSkillToBucket = (bucketKey: SkillCategory) => {
    const text = (newSkillInput[bucketKey] || '').trim();
    if (!text) return;
    updateField(prev => ({
      ...prev,
      skills: {
        ...prev.skills,
        [bucketKey]: [...(prev.skills[bucketKey] || []), text]
      }
    }));
    setNewSkillInput(prev => ({ ...prev, [bucketKey]: '' }));
  };

  const removeSkillFromBucket = (bucketKey: SkillCategory, skillToRemove: string) => {
    updateField(prev => ({
      ...prev,
      skills: {
        ...prev.skills,
        [bucketKey]: (prev.skills[bucketKey] || []).filter(s => s !== skillToRemove)
      }
    }));
  };

  // Save changes
  const handleSave = async () => {
    if (!resumeData) return;
    saveParsedResume(resumeId, resumeData);
    const saved = await apiSaveReviewedResume(resumeId, resumeData);
    setIsDirty(false);
    if (!saved.success) {
      setConfirmError(saved.error || 'The reviewed resume was not saved.');
      addNotification('Save Failed', saved.error || 'The reviewed resume was not saved.', 'error');
      return;
    }
    setConfirmError(null);
    addNotification('Changes Saved', 'Reviewed resume saved. The ATS score has not been calculated.', 'success');
  };

  const handleFinalize = async () => {
    if (!resumeData) return;
    const finalLevel = experienceLevel || resumeData.metadata?.recommendedExperienceLevel || 'entry';
    setIsSubmitting(true);
    setConfirmError(null);
    saveParsedResume(resumeId, resumeData);
    const saved = await apiSaveReviewedResume(resumeId, resumeData);
    if (!saved.success) {
      setIsSubmitting(false);
      setConfirmError(saved.error || 'The reviewed resume was not saved.');
      addNotification('Save Failed', saved.error || 'Confirm the experience level after the review is saved.', 'error');
      return;
    }
    const confirmed = await apiConfirmExperienceLevel(resumeId, finalLevel, resumeData);
    setIsSubmitting(false);
    if (!confirmed.success) {
      setConfirmError(confirmed.error || 'The experience level was not confirmed.');
      addNotification('Confirmation Failed', confirmed.error || 'The ATS score was not calculated.', 'error');
      return;
    }
    invalidateOfficialAtsScore(resumeId);
    setConfirmedScore(confirmed.score);
    setIsDirty(false);
    setSubmitSuccess(true);
    navigateTo('ats-score', { resumeId });
  };

  const extractionStatus = resumeData.metadata?.extractionStatus || 'unknown';
  const structuralNotes = [
    ...resumeData.experience.flatMap((job) => {
      const missing = [!job.company ? 'company' : '', !job.startDate && !job.endDate ? 'dates' : ''].filter(Boolean);
      if (missing.length === 0) return [];
      const label = job.jobTitle || job.company || 'Untitled employment';
      return [`${label} is missing ${missing.join(' and ')}.`];
    }),
    ...resumeData.projects.flatMap((project) => {
      const title = project.title || '';
      if (title && !/^[•●]/.test(title) && !/^o\s+/.test(title)) return [];
      return [`Project "${title || 'untitled'}" needs a real title.`];
    })
  ];
  const needsStructuralReview = Boolean(resumeData.metadata?.needsReview) || structuralNotes.length > 0;

  return (
    <div className="max-w-[1100px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-in fade-in duration-150 pb-20">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <button
            type="button"
            onClick={() => navigateTo('resumes')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back to My Resumes</span>
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#0284c7] tracking-wider uppercase">
              8-Step Verification Wizard
            </span>
            <span className="text-[11px] text-slate-400">·</span>
            <span className="text-[11px] text-slate-500 font-mono">
              Parser {resumeData.metadata?.parserVersion || 'v2.4'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
            Step {currentStep} of 8: {STEP_DEFINITIONS[currentStep - 1].label}
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          {isDirty && (
            <button
              onClick={handleSave}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save size={14} />
              <span>Save Progress</span>
            </button>
          )}

          <button
            onClick={() => navigateTo('builder', { resumeId })}
            className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] border border-sky-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles size={14} />
            <span>Edit Resume</span>
          </button>
        </div>
      </div>

      {/* Stepper Progress Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs overflow-x-auto">
        <div className="flex items-center justify-between min-w-[680px]">
          {STEP_DEFINITIONS.map(def => {
            const isPassed = def.step < currentStep;
            const isCurrent = def.step === currentStep;
            const Icon = def.icon;

            return (
              <button
                key={def.step}
                onClick={() => setCurrentStep(def.step)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-[#0284C7] text-white shadow-2xs'
                    : isPassed
                    ? 'text-[#0284c7] hover:bg-sky-50'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    isCurrent
                      ? 'bg-white text-[#0284C7]'
                      : isPassed
                      ? 'bg-sky-100 text-[#0284c7]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isPassed ? <Check size={13} /> : def.step}
                </div>
                <span className="whitespace-nowrap">{def.label.split('&')[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3.5 bg-sky-50/60 border border-sky-100 rounded-xl text-xs text-sky-950 flex items-start gap-2.5">
        <Sparkles size={16} className="text-[#0284c7] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold">Text extraction: {extractionStatus}.</span>
          {needsStructuralReview ? (
            <span> Structural review is required. {structuralNotes.join(' ')}</span>
          ) : (
            <span> No missing employment or project boundary was found.</span>
          )}
        </div>
      </div>

      {/* STEP 1: Personal Information */}
      {currentStep === 1 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
            1. Core Contact & Identifiers
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Legal Name</label>
              <input
                type="text"
                value={resumeData.personal.fullName || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, fullName: e.target.value } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Professional Title</label>
              <input
                type="text"
                value={resumeData.personal.jobTitle || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, jobTitle: e.target.value } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                value={resumeData.personal.email || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, email: e.target.value } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={resumeData.personal.phone || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, phone: e.target.value } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={resumeData.personal.location?.city || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, location: { ...p.personal.location, city: e.target.value } } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State / Province</label>
              <input
                type="text"
                value={resumeData.personal.location?.state || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, location: { ...p.personal.location, state: e.target.value } } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
              <input
                type="text"
                value={resumeData.personal.location?.country || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, location: { ...p.personal.location, country: e.target.value } } }))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
              />
            </div>
          </div>

          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2 pt-4">
            Online Presence & Coding Profiles
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">LinkedIn Profile</label>
              <input
                type="text"
                value={resumeData.personal.linkedIn || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, linkedIn: e.target.value } }))}
                placeholder="linkedin.com/in/username"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub URL</label>
              <input
                type="text"
                value={resumeData.personal.github || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, github: e.target.value } }))}
                placeholder="github.com/username"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Portfolio / Website</label>
              <input
                type="text"
                value={resumeData.personal.portfolio || resumeData.personal.website || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, portfolio: e.target.value, website: e.target.value } }))}
                placeholder="https://yourportfolio.dev"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">LeetCode</label>
              <input
                type="text"
                value={resumeData.personal.leetcode || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, leetcode: e.target.value } }))}
                placeholder="leetcode.com/username"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">HackerRank</label>
              <input
                type="text"
                value={resumeData.personal.hackerrank || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, hackerrank: e.target.value } }))}
                placeholder="hackerrank.com/username"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Stack Overflow</label>
              <input
                type="text"
                value={resumeData.personal.stackoverflow || ''}
                onChange={e => updateField(p => ({ ...p, personal: { ...p.personal, stackoverflow: e.target.value } }))}
                placeholder="stackoverflow.com/users/..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Summary & 13 Skills */}
      {currentStep === 2 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 mb-2">Professional Summary</h3>
            <textarea
              rows={4}
              value={resumeData.summary || ''}
              onChange={e => updateField(p => ({ ...p, summary: e.target.value }))}
              placeholder="Concise overview of your technical scope, key metrics, and architectural leadership..."
              className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] leading-relaxed"
            />
          </div>

          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  13 Canonical Skill Categories
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Organized by the canonical extraction parser. Click any tag's × to remove, or type to append.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SKILL_BUCKETS.map(b => {
                const skillsList = resumeData.skills[b.key] || [];

                return (
                  <div key={b.key} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-800">{b.label}</span>
                      <span className="text-[10px] text-slate-400 font-mono">({skillsList.length})</span>
                    </div>

                    {/* Chips */}
                    <div className="flex flex-wrap gap-1.5 mb-2.5 min-h-[32px]">
                      {skillsList.map((skill, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-800 shadow-2xs"
                        >
                          <span>{skill}</span>
                          <button
                            type="button"
                            onClick={() => removeSkillFromBucket(b.key, skill)}
                            className="text-slate-400 hover:text-rose-600 transition-colors ml-0.5"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {skillsList.length === 0 && (
                        <span className="text-[11px] text-slate-400 italic">No skills cataloged in this bucket</span>
                      )}
                    </div>

                    {/* Input to add */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newSkillInput[b.key] || ''}
                        onChange={e => setNewSkillInput(prev => ({ ...prev, [b.key]: e.target.value }))}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addSkillToBucket(b.key);
                          }
                        }}
                        placeholder={b.placeholder}
                        className="flex-1 px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                      />
                      <button
                        type="button"
                        onClick={() => addSkillToBucket(b.key)}
                        className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Experience */}
      {currentStep === 3 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Work Experience</h3>
              <p className="text-xs text-slate-500 mt-0.5">Chronological employment and leadership positions.</p>
            </div>
            <button
              onClick={() => {
                updateField(p => ({
                  ...p,
                  experience: [
                    ...p.experience,
                    {
                      id: `exp-${Date.now()}`,
                      company: 'New Company',
                      jobTitle: 'Senior Engineer',
                      employmentType: 'Full-time',
                      startDate: '2023-01',
                      endDate: 'Present',
                      isCurrent: true,
                      description: '',
                      responsibilities: [],
                      achievements: [],
                      technologies: [],
                      domain: []
                    }
                  ]
                }));
              }}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Position</span>
            </button>
          </div>

          <div className="space-y-6">
            {resumeData.experience.map((exp, idx) => (
              <div key={exp.id || idx} className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Position #{idx + 1}</span>
                  <button
                    onClick={() => {
                      updateField(p => ({
                        ...p,
                        experience: p.experience.filter((_, i) => i !== idx)
                      }));
                    }}
                    className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Company</label>
                    <input
                      type="text"
                      value={exp.company || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].company = val;
                          return { ...p, experience: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Job Title</label>
                    <input
                      type="text"
                      value={exp.jobTitle || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].jobTitle = val;
                          return { ...p, experience: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Employment Type</label>
                    <GlideSelect
                      options={[
                        { value: 'Full-time', label: 'Full-time' },
                        { value: 'Part-time', label: 'Part-time' },
                        { value: 'Contract', label: 'Contract' },
                        { value: 'Internship', label: 'Internship' }
                      ]}
                      value={exp.employmentType || 'Full-time'}
                      onChange={(val) => {
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].employmentType = val as any;
                          return { ...p, experience: copy };
                        });
                      }}
                      className="w-full"
                      menuWidth="100%"
                      size="sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start Date</label>
                    <MonthYearPicker
                      value={exp.startDate || ''}
                      placeholder="YYYY-MM"
                      onChange={(val) => {
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].startDate = val;
                          return { ...p, experience: copy };
                        });
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">End Date</label>
                    <MonthYearPicker
                      disabled={Boolean(exp.isCurrent)}
                      value={exp.isCurrent ? 'Present' : exp.endDate || ''}
                      placeholder="YYYY-MM"
                      onChange={(val) => {
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].endDate = val;
                          copy[idx].isCurrent = val.trim().toLowerCase() === 'present';
                          return { ...p, experience: copy };
                        });
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      id={`curr-${idx}`}
                      checked={Boolean(exp.isCurrent)}
                      onChange={e => {
                        const checked = e.target.checked;
                        updateField(p => {
                          const copy = [...p.experience];
                          copy[idx].isCurrent = checked;
                          if (checked) copy[idx].endDate = 'Present';
                          return { ...p, experience: copy };
                        });
                      }}
                      className="rounded text-[#0284c7] focus:ring-sky-500"
                    />
                    <label htmlFor={`curr-${idx}`} className="text-xs text-slate-700 font-medium">
                      Currently working here
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Responsibilities & Achievements (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={[...(exp.responsibilities || []), ...(exp.achievements || [])].join('\n')}
                    onChange={e => {
                      const lines = e.target.value.split('\n').filter(l => l.trim().length > 0);
                      updateField(p => {
                        const copy = [...p.experience];
                        copy[idx].responsibilities = lines;
                        return { ...p, experience: copy };
                      });
                    }}
                    placeholder="Enter bullet achievements..."
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none leading-relaxed"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 4: Education */}
      {currentStep === 4 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Education & Degrees</h3>
              <p className="text-xs text-slate-500 mt-0.5">Institutions, degrees, and academic honors.</p>
            </div>
            <button
              onClick={() => {
                updateField(p => ({
                  ...p,
                  education: [
                    ...p.education,
                    {
                      id: `edu-${Date.now()}`,
                      institution: 'University Name',
                      degree: 'Bachelor of Science',
                      fieldOfStudy: 'Computer Science',
                      educationLevel: 'Bachelor',
                      startDate: '2016-09',
                      endDate: '2020-05',
                      isCurrentlyStudying: false,
                      achievements: [],
                      coursework: []
                    }
                  ]
                }));
              }}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Degree</span>
            </button>
          </div>

          <div className="space-y-4">
            {resumeData.education.map((edu, idx) => (
              <div key={edu.id || idx} className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Credential #{idx + 1}</span>
                  <button
                    onClick={() => {
                      updateField(p => ({
                        ...p,
                        education: p.education.filter((_, i) => i !== idx)
                      }));
                    }}
                    className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Institution</label>
                    <input
                      type="text"
                      value={edu.institution || ''}
                      placeholder="e.g. Stanford University"
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].institution = val;
                          return { ...p, education: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Degree</label>
                    <input
                      type="text"
                      value={edu.degree || ''}
                      placeholder="e.g. Bachelor of Technology"
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].degree = val;
                          return { ...p, education: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Field of Study</label>
                    <input
                      type="text"
                      value={edu.fieldOfStudy || ''}
                      placeholder="e.g. Computer Science"
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].fieldOfStudy = val;
                          return { ...p, education: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start Date</label>
                    <MonthYearPicker
                      value={edu.startDate || ''}
                      placeholder="YYYY-MM"
                      onChange={(val) => {
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].startDate = val;
                          return { ...p, education: copy };
                        });
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">End Date</label>
                    <MonthYearPicker
                      disabled={Boolean(edu.isCurrentlyStudying)}
                      value={edu.isCurrentlyStudying ? 'Present' : edu.endDate || ''}
                      placeholder="YYYY-MM"
                      onChange={(val) => {
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].endDate = val;
                          copy[idx].isCurrentlyStudying = val.trim().toLowerCase() === 'present';
                          return { ...p, education: copy };
                        });
                      }}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      type="checkbox"
                      id={`edu-curr-${idx}`}
                      checked={Boolean(edu.isCurrentlyStudying)}
                      onChange={e => {
                        const checked = e.target.checked;
                        updateField(p => {
                          const copy = [...p.education];
                          copy[idx].isCurrentlyStudying = checked;
                          if (checked) copy[idx].endDate = 'Present';
                          return { ...p, education: copy };
                        });
                      }}
                      className="rounded text-[#0284c7] focus:ring-sky-500 cursor-pointer"
                    />
                    <label htmlFor={`edu-curr-${idx}`} className="text-xs text-slate-700 font-medium cursor-pointer">
                      Currently studying here
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 5: Projects */}
      {currentStep === 5 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Key Projects</h3>
              <p className="text-xs text-slate-500 mt-0.5">Showcase open-source repositories and high-impact systems.</p>
            </div>
            <button
              onClick={() => {
                updateField(p => ({
                  ...p,
                  projects: [
                    ...p.projects,
                    {
                      id: `proj-${Date.now()}`,
                      title: 'New Project',
                      description: 'Architected scalable software platform...',
                      role: 'Lead Architect',
                      isOngoing: false,
                      technologies: ['TypeScript', 'React'],
                      domain: [],
                      responsibilities: [],
                      achievements: []
                    }
                  ]
                }));
              }}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Project</span>
            </button>
          </div>

          <div className="space-y-4">
            {resumeData.projects.map((proj, idx) => (
              <div key={proj.id || idx} className="p-5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Project #{idx + 1}</span>
                  <button
                    onClick={() => {
                      updateField(p => ({
                        ...p,
                        projects: p.projects.filter((_, i) => i !== idx)
                      }));
                    }}
                    className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Remove</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Project Title</label>
                    <input
                      type="text"
                      value={proj.title || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.projects];
                          copy[idx].title = val;
                          return { ...p, projects: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Repository / Demo URL</label>
                    <input
                      type="text"
                      value={proj.githubUrl || proj.liveUrl || ''}
                      placeholder="https://github.com/..."
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.projects];
                          copy[idx].githubUrl = val;
                          return { ...p, projects: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={proj.description || ''}
                    onChange={e => {
                      const val = e.target.value;
                      updateField(p => {
                        const copy = [...p.projects];
                        copy[idx].description = val;
                        return { ...p, projects: copy };
                      });
                    }}
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 6: Certifications */}
      {currentStep === 6 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Certifications & Accreditations</h3>
              <p className="text-xs text-slate-500 mt-0.5">Verified industry licenses and cloud credentials.</p>
            </div>
            <button
              onClick={() => {
                updateField(p => ({
                  ...p,
                  certifications: [
                    ...p.certifications,
                    {
                      id: `cert-${Date.now()}`,
                      name: 'Cloud Certification',
                      issuingOrganization: 'AWS / GCP / CNCF',
                      issueDate: '2023-01',
                      skills: []
                    }
                  ]
                }));
              }}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add Certification</span>
            </button>
          </div>

          <div className="space-y-4">
            {resumeData.certifications.map((cert, idx) => (
              <div key={cert.id || idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Certificate Name</label>
                    <input
                      type="text"
                      value={cert.name || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.certifications];
                          copy[idx].name = val;
                          return { ...p, certifications: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Issuer</label>
                    <input
                      type="text"
                      value={cert.issuingOrganization || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateField(p => {
                          const copy = [...p.certifications];
                          copy[idx].issuingOrganization = val;
                          return { ...p, certifications: copy };
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  onClick={() => {
                    updateField(p => ({
                      ...p,
                      certifications: p.certifications.filter((_, i) => i !== idx)
                    }));
                  }}
                  className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 7: Additional sections */}
      {currentStep === 7 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          {(resumeData.metadata?.warnings || []).some((w) => /additional sections|courses|section heading/i.test(w)) && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex gap-2 text-xs text-amber-900">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-semibold">Parser section notes</p>
                <ul className="mt-1 list-disc list-inside space-y-0.5 text-amber-800">
                  {(resumeData.metadata?.warnings || [])
                    .filter((w) => /additional sections|courses|section heading|custom/i.test(w))
                    .map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                </ul>
              </div>
            </div>
          )}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Additional sections</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Courses, publications, volunteer work, and other headings from your PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateField((prev) => ({
                ...prev,
                customSections: [
                  ...(prev.customSections || []),
                  { id: `custom-${Date.now()}`, title: 'Courses', items: [''], content: '' },
                ],
              }))}
              className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              <span>Add section</span>
            </button>
          </div>
          {(resumeData.customSections || []).length === 0 ? (
            <p className="text-xs text-slate-500">
              No extra sections detected. Add one if the parser misplaced content (for example a Courses block under education).
            </p>
          ) : (
            <div className="space-y-4">
              {(resumeData.customSections || []).map((section, idx) => {
                const useProse = Boolean(section.content?.trim()) && (!section.items || section.items.length === 0);
                return (
                  <div key={section.id || idx} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={section.title || ''}
                        onChange={(event) => updateField((prev) => {
                          const copy = [...(prev.customSections || [])];
                          copy[idx] = { ...copy[idx], title: event.target.value };
                          return { ...prev, customSections: copy };
                        })}
                        className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                        placeholder="Section title"
                      />
                      <button
                        type="button"
                        onClick={() => updateField((prev) => ({
                          ...prev,
                          customSections: (prev.customSections || []).filter((_, i) => i !== idx),
                        }))}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {useProse ? (
                      <textarea
                        rows={5}
                        value={section.content || ''}
                        onChange={(event) => updateField((prev) => {
                          const copy = [...(prev.customSections || [])];
                          copy[idx] = { ...copy[idx], content: event.target.value };
                          return { ...prev, customSections: copy };
                        })}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                        placeholder="Paragraph content"
                      />
                    ) : (
                      <textarea
                        rows={6}
                        value={(section.items || []).join('\n')}
                        onChange={(event) => updateField((prev) => {
                          const lines = event.target.value.split('\n').map((line) => line.replace(/^[•●\-]\s*/, '').trim());
                          const copy = [...(prev.customSections || [])];
                          copy[idx] = { ...copy[idx], items: lines, content: '' };
                          return { ...prev, customSections: copy };
                        })}
                        className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
                        placeholder="One bullet per line"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STEP 8: Achievements, Languages & Finalize */}
      {currentStep === 8 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Resume achievements</h3>
              <button
                type="button"
                onClick={() => updateField((prev) => ({
                  ...prev,
                  achievements: [
                    ...prev.achievements,
                    { id: `ach-${Date.now()}`, title: '', description: '', date: '', organization: '' },
                  ],
                }))}
                className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus size={14} />
                <span>Add achievement</span>
              </button>
            </div>
            <div className="space-y-3 mt-3">
              {resumeData.achievements.length === 0 && (
                <p className="text-xs text-slate-500">No resume-level achievements yet.</p>
              )}
              {resumeData.achievements.map((item, idx) => (
                <div key={item.id || idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={item.title || ''}
                      placeholder="Title"
                      onChange={(event) => updateField((prev) => {
                        const copy = [...prev.achievements];
                        copy[idx] = { ...copy[idx], title: event.target.value };
                        return { ...prev, achievements: copy };
                      })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={item.organization || ''}
                      placeholder="Organization"
                      onChange={(event) => updateField((prev) => {
                        const copy = [...prev.achievements];
                        copy[idx] = { ...copy[idx], organization: event.target.value };
                        return { ...prev, achievements: copy };
                      })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={item.description || ''}
                    placeholder="Description"
                    onChange={(event) => updateField((prev) => {
                      const copy = [...prev.achievements];
                      copy[idx] = { ...copy[idx], description: event.target.value };
                      return { ...prev, achievements: copy };
                    })}
                    className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.date || ''}
                      placeholder="Date"
                      onChange={(event) => updateField((prev) => {
                        const copy = [...prev.achievements];
                        copy[idx] = { ...copy[idx], date: event.target.value };
                        return { ...prev, achievements: copy };
                      })}
                      className="w-40 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => updateField((prev) => ({
                        ...prev,
                        achievements: prev.achievements.filter((_, i) => i !== idx),
                      }))}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">Languages & Spoken Fluency</h3>
              <button
                type="button"
                onClick={() => updateField((prev) => ({
                  ...prev,
                  languages: [
                    ...prev.languages,
                    { id: `lang-${Date.now()}`, language: '', proficiency: 'Professional' },
                  ],
                }))}
                className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus size={14} />
                <span>Add language</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {resumeData.languages.length === 0 && (
                <p className="text-xs text-slate-500 sm:col-span-2">No languages yet.</p>
              )}
              {resumeData.languages.map((l, idx) => (
                <div key={l.id || idx} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2">
                  <input
                    type="text"
                    value={l.language || ''}
                    placeholder="Language"
                    onChange={(event) => updateField((prev) => {
                      const copy = [...prev.languages];
                      copy[idx] = { ...copy[idx], language: event.target.value };
                      return { ...prev, languages: copy };
                    })}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <GlideSelect
                    options={[
                      { value: 'Native', label: 'Native' },
                      { value: 'Fluent', label: 'Fluent' },
                      { value: 'Professional', label: 'Professional' },
                      { value: 'Intermediate', label: 'Intermediate' },
                      { value: 'Basic', label: 'Basic' }
                    ]}
                    value={l.proficiency || 'Professional'}
                    onChange={(val) => updateField((prev) => {
                      const copy = [...prev.languages];
                      copy[idx] = { ...copy[idx], proficiency: val as typeof l.proficiency };
                      return { ...prev, languages: copy };
                    })}
                    menuWidth={150}
                    size="sm"
                  />
                  <button
                    type="button"
                    onClick={() => updateField((prev) => ({
                      ...prev,
                      languages: prev.languages.filter((_, i) => i !== idx),
                    }))}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-base font-bold text-slate-900 mb-2">Read-Only Parser Metadata</h3>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs font-mono text-slate-600 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-slate-400 block text-[10px]">PARSER</span>
                <span className="font-semibold text-slate-800">{resumeData.metadata?.parserVersion || 'unknown'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">TEXT EXTRACTION</span>
                <span className="font-semibold text-slate-800">{extractionStatus}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">STRUCTURAL REVIEW</span>
                <span className="font-semibold text-slate-800">{needsStructuralReview ? 'Required' : 'Not required'}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Experience level</h3>
            <p className="text-xs text-slate-600">
              Recommended level: {resumeData.metadata?.recommendedExperienceLevel || 'not available'}.
              {typeof resumeData.metadata?.recommendedExperienceYears === 'number' ? ` ${resumeData.metadata.recommendedExperienceYears} years from dated professional employment.` : ''}
              {resumeData.metadata?.datesMissing ? ' We could not read dates for one or more jobs, so months of experience may show as zero. Add dates or choose your level manually.' : ''}
            </p>
            {resumeData.metadata?.recommendedExperienceLevel === 'entry' &&
              typeof resumeData.metadata?.recommendedExperienceYears === 'number' &&
              resumeData.metadata.recommendedExperienceYears > 0 && (
              <p className="text-xs text-sky-800 bg-sky-50 border border-sky-100 rounded-lg px-3 py-2">
                You have about {resumeData.metadata.recommendedExperienceYears.toFixed(1)} years of professional work on record.
                Entry is recommended so work experience counts fully in ATS.
              </p>
            )}
            <GlideSelect
              options={[
                { value: '', label: 'Select a level' },
                { value: 'fresher', label: 'Fresher' },
                { value: 'entry', label: 'Entry' },
                { value: 'experienced', label: 'Experienced' },
                { value: 'senior', label: 'Senior' }
              ]}
              value={experienceLevel}
              onChange={(val) => setExperienceLevel(val)}
              placeholder="Select a level"
              menuWidth={200}
              size="md"
            />
            {confirmError && (
              <p className="text-xs text-rose-700">{confirmError} The ATS score was not calculated.</p>
            )}
          </div>

          {submitSuccess && (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <h4 className="text-sm font-bold">Resume verified</h4>
                  <p className="text-xs text-emerald-700 mt-0.5 font-medium">
                    Check my ATS score
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => navigateTo('ats-score', { resumeId })}
                  className="px-5 py-2.5 bg-[#0284C7] hover:bg-[#0275B1] text-white text-xs font-bold rounded-xl shadow-xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck size={16} />
                  <span>Check My ATS Score</span>
                  <ChevronRight size={15} />
                </button>
                <button
                  onClick={() => navigateTo('builder', { resumeId })}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Open Builder</span>
                </button>
                {confirmedScore !== null && (
                  <button
                    onClick={() => navigateTo('recommendations', { resumeId })}
                    className="px-4 py-2.5 bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-50 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    View Matched Jobs
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Step Navigation Bar */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-200">
        <button
          disabled={currentStep === 1}
          onClick={() => setCurrentStep(prev => Math.max(1, prev - 1))}
          className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl disabled:opacity-40 disabled:pointer-events-none transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <ChevronLeft size={16} />
          <span>Previous Step</span>
        </button>

        <div className="flex items-center gap-2">
          {currentStep < 8 ? (
            <button
              onClick={() => setCurrentStep(prev => Math.min(8, prev + 1))}
              className="px-5 py-2 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span>Next: {STEP_DEFINITIONS[currentStep].label.split('&')[0]}</span>
              <ChevronRight size={16} />
            </button>
          ) : (
            <button
              disabled={isSubmitting}
              onClick={handleFinalize}
              className="px-6 py-2.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-[#0275B1] rounded-xl shadow-sm transition-colors flex items-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <span>Calculating ATS Score...</span>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Check My ATS Score</span>
                  <ChevronRight size={16} />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
