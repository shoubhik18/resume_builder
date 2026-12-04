import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useApp } from '@/context';
import { BuilderResume, SectionKey } from '@/types/resume';
import {
  apiGetResume,
  apiUpdateResume,
  applyCreatedIds,
  apiApplyTemplate,
  apiGetStoredAnalysis,
  apiSyncBuilderResume,
  apiExtractJdFile,
  apiDownloadResumeDocx,
  isServerResumeId,
  StoredAnalysis,
  type AtsRewrite,
  type AtsRewriteSection,
} from '@/services/api';
import { applyRewrite, rewriteSectionFor } from '@/lib/resume/ats-rewrites';
import { isInternshipEntry } from '@/lib/resume/internship';
import { AtsRewritePanel } from './AtsRewritePanel';
import { TEMPLATES, DEFAULT_SECTION_TITLES } from '@/lib/templates';
import { A4_WIDTH_PX, A4_HEIGHT_PX, A4_PAGE_GAP_PX } from '@/lib/resume/page-layout';
import { exportResumePdf, renderPdfBlobToPages, type PdfPreviewPage } from '@/lib/resume/pdf';
import { splitBulletLines } from '@/lib/resume/skill-categories';
import { FontPicker } from './FontPicker';
import { ColorPalettePicker } from './ColorPalettePicker';
import { GlideSelect } from '@/components/common/GlideSelect';
import {
  User,
  FileText,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Cpu,
  Award,
  Globe,
  Trophy,
  Heart,
  Users,
  Building2,
  Calendar,
  MapPin,
  GripVertical,
  Edit2,
  Check,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Lightbulb,
  Palette,
  ShieldCheck,
  LayoutTemplate,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  X,
  Maximize2,
  FileUp,
  ArrowLeft,
  Loader2,
  Undo2,
  Redo2
} from 'lucide-react';

interface Props {
  resumeId: string;
}

const SECTION_CONFIG: Record<string, { label: string; icon: React.ComponentType<{ size?: number; className?: string }>; requiredFor?: Array<'fresher' | 'entry' | 'experienced' | 'senior'>; optional?: boolean }> = {
  personal: { label: 'Contact Information', icon: User, requiredFor: ['fresher', 'entry', 'experienced', 'senior'] },
  summary: { label: 'Professional Summary', icon: FileText, requiredFor: ['fresher', 'entry', 'experienced', 'senior'] },
  experience: { label: 'Professional Experience', icon: Briefcase, requiredFor: ['entry', 'experienced', 'senior'] },
  internships: { label: 'Internships', icon: Briefcase, optional: true },
  education: { label: 'Education', icon: GraduationCap, requiredFor: ['fresher', 'entry', 'experienced', 'senior'] },
  skills: { label: 'Skills', icon: Cpu, requiredFor: ['fresher', 'entry', 'experienced', 'senior'] },
  projects: { label: 'Projects', icon: FolderGit2, requiredFor: ['fresher', 'entry', 'experienced', 'senior'] },
  certifications: { label: 'Certifications', icon: Award, optional: true },
  languages: { label: 'Languages', icon: Globe, optional: true },
  achievements: { label: 'Achievements & Awards', icon: Trophy, optional: true },
  interests: { label: 'Interests', icon: Heart, optional: true },
  references: { label: 'References', icon: Users, optional: true },
  leadership: { label: 'Leadership Experience', icon: Users, optional: true },
  volunteer: { label: 'Volunteer Experience', icon: Heart, optional: true },
  publications: { label: 'Publications', icon: FileText, optional: true },
};

const COLOR_SWATCHES = [
  '#0284C7', // Sky Blue
  '#0F172A', // Slate / Obsidian
  '#1E3A8A', // Deep Navy
  '#047857', // Emerald
  '#6D28D9', // Violet
  '#B45309', // Amber
  '#BE123C', // Crimson / Rose
  '#0E7490', // Cyan
  '#334155'  // Cool Charcoal
];

const KEYWORD_STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'you', 'your', 'our', 'are', 'this', 'that', 'from', 'will', 'have', 'has']);

function jobDescriptionKeywords(resume: BuilderResume, jobDescription: string) {
  const words = jobDescription.toLowerCase().match(/[a-z][a-z0-9+.#]{2,}/g) || [];
  const unique = Array.from(new Set(words)).filter((word) => !KEYWORD_STOP_WORDS.has(word)).slice(0, 40);
  const haystack = JSON.stringify({
    summary: resume.summary,
    experience: resume.experience,
    skills: resume.skills,
    projects: resume.projects,
  }).toLowerCase();
  return {
    keywordHits: unique.filter((word) => haystack.includes(word)),
    keywordMisses: unique.filter((word) => !haystack.includes(word)),
  };
}

const FONT_FAMILIES = [
  'Plus Jakarta Sans',
  'Inter',
  'Outfit',
  'DM Sans',
  'Playfair Display',
  'JetBrains Mono',
  'Roboto'
];

function formatFriendlyAtsIssue(issue: { code?: string; title?: string; recommendation?: string; description?: string; section?: string }) {
  const raw = issue.recommendation || issue.description || issue.title || '';
  if (!raw.startsWith('Add the missing criterion:')) {
    return raw;
  }
  const criterion = raw.replace(/^Add the missing criterion:\s*/i, '').replace(/\.$/, '').trim();

  const FRIENDLY_MAP: Record<string, string> = {
    'Location': 'Add your current location (City, State / Country) in contact details to improve local matching.',
    'Two or more key skills': 'Mention 2 or more of your core technical skills in your summary statement.',
    '12th or diploma institution': 'Include your 12th standard, intermediate, or diploma institution name.',
    '12th or diploma years': 'Add completion or graduation years for 12th / diploma education.',
    '12th or diploma CGPA': 'Include your 12th standard or diploma grade / percentage.',
    '10th school': 'Add your 10th standard / secondary school name.',
    '10th years': 'Specify your 10th standard completion year.',
    '10th CGPA': 'Include your 10th board grade or percentage.',
    'programming_languages': 'List your primary programming languages (e.g. TypeScript, Python, JavaScript, Java).',
    'frameworks': 'Add web or backend frameworks you use (e.g. React, Next.js, Node.js, Express).',
    'databases': 'List databases and storage systems (e.g. PostgreSQL, MongoDB, Redis).',
    'cloud': 'Add cloud platforms or DevOps tools (e.g. AWS, Docker, Kubernetes, CI/CD).',
    'tools': 'Mention developer tools and utilities (e.g. Git, Postman, Linux).',
    'core_concepts': 'Add core computer science concepts (e.g. REST APIs, System Design, Data Structures).',
    'testing': 'Include automated testing frameworks (e.g. Jest, Vitest, Cypress).',
    'soft_skills': 'Highlight key communication and teamwork strengths.',
    'Name and 2–4 bullets': 'Provide a clear project title with 2–4 descriptive bullet points.',
    'Link': 'Add a GitHub repository or live demo link to your projects.',
    '3–5 bullets': 'Aim for 3–5 concise, high-impact bullet points describing this job role.',
    'Technologies': 'Specify the tech stack, languages, and tools utilized in this position.',
    'Count': issue.section === 'certificates' ? 'Add relevant professional certifications to demonstrate specialized expertise.' : 'Include at least 2–3 notable technical projects to showcase hands-on experience.',
    'Name': issue.section === 'certificates' ? 'Specify the official title of the certification.' : 'Provide a clear, descriptive project or institution name.',
    'Issued by': 'Specify the issuing organization or authority (e.g. AWS, Coursera, Google).',
    'Date': 'Include the month and year the certification was earned.',
    'Action verbs': 'Begin bullet points with strong action verbs (e.g. "Architected", "Engineered", "Implemented").',
    'Result or impact': 'Highlight measurable outcomes, numbers, or performance impact achieved.',
    'Numbers or results': 'Quantify accomplishments with business metrics, percentages, or cost/time savings.',
    'Job title': 'Specify your exact job title or role for each position.',
    'Company': 'Include the official company or organization name.',
    'Dates': 'Add clear start and end employment dates (e.g. "Jan 2023 – Present").',
    'Leadership or ownership': 'Demonstrate technical ownership, initiative, or peer mentorship.',
    'Summary present': 'Add a concise professional summary highlighting your key qualifications.',
    'Summary length of 30–80 words': 'Keep your summary concise between 30 and 80 words for optimal ATS scoring.',
    'Target role': 'Specify your target job role or specialty in the summary.',
    'Recent degree': 'Specify your degree title or major (e.g. B.Tech in Computer Science).',
    'Recent college': 'Include the full name of your university or college.',
    'Recent education years': 'Specify your graduation start and end years.',
  };

  if (FRIENDLY_MAP[criterion]) {
    return FRIENDLY_MAP[criterion];
  }

  const cleanLabel = criterion.replace(/_/g, ' ');
  return `Consider adding ${cleanLabel.toLowerCase()} to strengthen your ${issue.section || 'resume'} section.`;
}

function normalizeAtsSection(sec?: string): string {
  const s = (sec || 'other').toLowerCase();
  if (s === 'personal') return 'contact';
  if (s === 'experience') return 'work';
  if (s === 'internships') return 'internship';
  if (s === 'certifications') return 'certificates';
  return s;
}

export const ResumeBuilder: React.FC<Props> = ({ resumeId }) => {
  const { navigateTo, addNotification, setIsSidebarCollapsed } = useApp();

  useEffect(() => {
    setIsSidebarCollapsed(true);
    return () => {
      setIsSidebarCollapsed(false);
    };
  }, [setIsSidebarCollapsed]);

  const handleBack = () => {
    setIsSidebarCollapsed(false);
    // Prefer resumes list over home — matches prior navigation fix
    navigateTo('resumes');
  };

  const [resume, setResume] = useState<BuilderResume | null>(null);
  const [storedAts, setStoredAts] = useState<StoredAnalysis>({ score: null, scoreStatus: 'awaiting_confirmation', sectionScores: [], issues: [], error: null });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<SectionKey>('personal');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('saved');
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'customize' | 'ats' | 'templates'>('none');
  const [jobDescriptionInput, setJobDescriptionInput] = useState('');
  const [isExtractingJd, setIsExtractingJd] = useState(false);
  const [previewScale, setPreviewScale] = useState(0.72);
  const [previewPageCount, setPreviewPageCount] = useState(1);
  const [previewCurrentPage, setPreviewCurrentPage] = useState(1);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [previewPages, setPreviewPages] = useState<PdfPreviewPage[]>([]);
  const [isPreviewRendering, setIsPreviewRendering] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewBlobRef = useRef<Blob | null>(null);
  const previewBlobKeyRef = useRef<string | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const previewGenRef = useRef(0);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null);

  const handleResumeMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || !previewScrollRef.current) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: previewScrollRef.current.scrollLeft,
      scrollTop: previewScrollRef.current.scrollTop,
    };
  };

  useEffect(() => {
    if (!isPanning) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!panStartRef.current || !previewScrollRef.current) return;
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      previewScrollRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
      previewScrollRef.current.scrollTop = panStartRef.current.scrollTop - dy;
    };

    const handleMouseUp = () => {
      setIsPanning(false);
      panStartRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isPanning]);
  const [skillDrafts, setSkillDrafts] = useState<Record<string, string>>({});
  const [draggedSectionIndex, setDraggedSectionIndex] = useState<number | null>(null);
  const [dragOverSectionIndex, setDragOverSectionIndex] = useState<number | null>(null);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');
  const [showAddSectionMenu, setShowAddSectionMenu] = useState<boolean>(false);
  const [customSectionInput, setCustomSectionInput] = useState<string>('');
  const [templateFilter, setTemplateFilter] = useState<'all' | 'ats' | 'two-column'>('all');

  const currentSectionIssues = useMemo(() => {
    const targetSec = normalizeAtsSection(activeSection);
    return storedAts.issues.filter(issue => normalizeAtsSection(issue.section) === targetSec);
  }, [storedAts.issues, activeSection]);

  // Draggable Split-Pane State (Form Editor Width vs Live Preview Width)
  const [editorWidth, setEditorWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('resume_builder_editor_width');
      return saved ? Math.max(340, Math.min(840, Number(saved))) : 480;
    } catch {
      return 480;
    }
  });
  const [isDraggingSplitter, setIsDraggingSplitter] = useState<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const dragStartWidthRef = useRef<number>(480);

  const handleSplitterMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingSplitter(true);
    dragStartXRef.current = e.clientX;
    dragStartWidthRef.current = editorWidth;
  };

  useEffect(() => {
    if (!isDraggingSplitter) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - dragStartXRef.current;
      const newWidth = Math.max(320, Math.min(840, dragStartWidthRef.current + delta));
      setEditorWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsDraggingSplitter(false);
      try {
        localStorage.setItem('resume_builder_editor_width', String(editorWidth));
      } catch { }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingSplitter, editorWidth]);

  const refreshStoredAnalysis = async (id: string) => {
    const analysis = await apiGetStoredAnalysis(id);
    setStoredAts(analysis);
  };

  useEffect(() => {
    if (!resumeId) return;
    refreshStoredAnalysis(resumeId);
  }, [resumeId]);

  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autosaveRetryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autosaveInFlightRef = useRef(false);
  const pendingAutosaveRef = useRef<BuilderResume | null>(null);
  const jdFileInputRef = useRef<HTMLInputElement | null>(null);
  const editorScrollRef = useRef<HTMLDivElement | null>(null);

  const handleJdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsExtractingJd(true);
    try {
      const { text, title, error } = await apiExtractJdFile(file);
      if (error || !text) {
        addNotification('JD Upload Error', error || 'Could not parse JD file. You can paste the text manually.', 'error');
      } else {
        setJobDescriptionInput(text);
        addNotification(
          'Job Description Loaded',
          `Parsed ${title ? `"${title}"` : file.name} (${text.length} characters) for ATS keyword alignment.`,
          'success'
        );
      }
    } catch (err: any) {
      addNotification('JD Upload Error', err?.message || 'Failed to upload JD', 'error');
    } finally {
      setIsExtractingJd(false);
      if (jdFileInputRef.current) jdFileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function loadResume() {
      setLoadError(null);
      if (!isServerResumeId(resumeId)) {
        setResume(null);
        setLoadError('This resume id is a local draft, not a backend resume. Create a blank resume or upload a PDF first.');
        return;
      }
      const { resume: backendData, error } = await apiGetResume(resumeId);
      if (!isMounted) return;
      if (backendData) {
        const normalizedProjects = (backendData.projects || []).map(p => {
          let bullets = splitBulletLines(p.bullets || []);
          let desc = (p.description || '').trim();
          if (bullets.length === 0 && desc) {
            bullets = splitBulletLines([desc]);
            desc = '';
          } else if (bullets.length > 0) {
            desc = '';
          }
          return {
            ...p,
            description: desc,
            bullets: bullets.length > 0 ? bullets : [''],
          };
        });

        const normalizedExperience = (backendData.experience || []).map(e => ({
          ...e,
          bullets: splitBulletLines(e.bullets || []).length > 0 ? splitBulletLines(e.bullets || []) : [''],
        }));

        setResume({
          ...backendData,
          projects: normalizedProjects,
          experience: normalizedExperience,
        });
      } else {
        setResume(null);
        setLoadError(error || 'This resume could not be loaded.');
      }
    }

    loadResume();

    // Check if user came from Job Recommendations with target JD
    try {
      const pendingJd = sessionStorage.getItem('gethired_tailor_jd');
      if (pendingJd) {
        setJobDescriptionInput(pendingJd);
        sessionStorage.removeItem('gethired_tailor_jd');
        const roleTitle = sessionStorage.getItem('gethired_tailor_role') || 'Target Role';
        sessionStorage.removeItem('gethired_tailor_role');
      }
    } catch { }

    return () => { isMounted = false; };
  }, [resumeId]);

  const handleAddKeywordToSkills = (keyword: string) => {
    updateResume(prev => {
      const skillsCopy = [...prev.skills];
      if (skillsCopy.length === 0) {
        skillsCopy.push({ id: `skill-${Date.now()}`, name: 'Core Skills', skills: [keyword] });
      } else {
        const first = { ...skillsCopy[0] };
        if (!first.skills.some(s => s.toLowerCase() === keyword.toLowerCase())) {
          first.skills = [...first.skills, keyword];
          skillsCopy[0] = first;
        }
      }
      return { ...prev, skills: skillsCopy };
    });
    addNotification('Skill Added', `Added "${keyword}" to Core Competencies.`, 'success');
  };

  // Handle autosave with debounce — one save at a time, skip ATS refresh, back off on 429
  const flushAutosave = async (snapshot: BuilderResume) => {
    if (autosaveInFlightRef.current) {
      pendingAutosaveRef.current = snapshot;
      return;
    }
    autosaveInFlightRef.current = true;
    setSaveStatus('saving');
    setSaveError(null);
    try {
      const result = await apiUpdateResume(snapshot.id, snapshot);
      if (!result.success || !result.resume) {
        const rateLimited = /too many requests|rate.?limit/i.test(result.error || '');
        setSaveStatus('error');
        setSaveError(
          rateLimited
            ? 'Saving too quickly — will retry shortly.'
            : result.error || 'This section was not saved.'
        );
        if (rateLimited) {
          if (autosaveRetryTimerRef.current) clearTimeout(autosaveRetryTimerRef.current);
          autosaveRetryTimerRef.current = setTimeout(() => {
            const latest = pendingAutosaveRef.current || snapshot;
            pendingAutosaveRef.current = null;
            void flushAutosave(latest);
          }, 4000);
        }
        return;
      }
      // Keep the text on screen. Only swap in ids for rows created during this save.
      const replacements = result.replacements || [];
      if (replacements.length) {
        if (pendingAutosaveRef.current) {
          pendingAutosaveRef.current = applyCreatedIds(pendingAutosaveRef.current, replacements);
        }
        setResume((current) => (current ? applyCreatedIds(current, replacements) : current));
      }
      setSaveStatus('saved');
      setSaveError(null);
    } finally {
      autosaveInFlightRef.current = false;
      const queued = pendingAutosaveRef.current;
      if (queued) {
        pendingAutosaveRef.current = null;
        if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = setTimeout(() => {
          void flushAutosave(queued);
        }, 1200);
      }
    }
  };

  const flushPendingSave = async () => {
    if (!resume) return;
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const snapshot = pendingAutosaveRef.current || resume;
    pendingAutosaveRef.current = null;
    await flushAutosave(snapshot);
    const started = Date.now();
    while ((autosaveInFlightRef.current || pendingAutosaveRef.current) && Date.now() - started < 12000) {
      if (pendingAutosaveRef.current && !autosaveInFlightRef.current) {
        const queued = pendingAutosaveRef.current;
        pendingAutosaveRef.current = null;
        await flushAutosave(queued);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    if (isServerResumeId(resume.id)) {
      await apiSyncBuilderResume(resume.id);
      await refreshStoredAnalysis(resume.id);
    }
  };

  const openAiAssistant = async () => {
    if (!resume) return;
    await flushPendingSave();
    navigateTo('ai-assistant', { resumeId: resume.id });
  };

  const bulletKeyRef = useRef<Record<string, string[]>>({});
  const ensureBulletKeys = (ownerId: string, count: number) => {
    const list = bulletKeyRef.current[ownerId] || (bulletKeyRef.current[ownerId] = []);
    while (list.length < count) list.push(`${ownerId}-${list.length}-${Math.random().toString(36).slice(2, 8)}`);
    return list;
  };
  const dropBulletKey = (ownerId: string, index: number) => {
    bulletKeyRef.current[ownerId]?.splice(index, 1);
  };
  const handleReplaceRewrite = (section: AtsRewriteSection, rewrite: AtsRewrite): boolean => {
    if (!resume) return false;
    const next = applyRewrite(resume, section, rewrite);
    if (!next) return false;
    const owner = section === 'projects' ? `proj:${rewrite.id}` : section === 'summary' ? '' : `exp:${rewrite.id}`;
    if (owner) {
      bulletKeyRef.current[owner] = rewrite.suggested.map(
        (_, i) => `${owner}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      );
    }
    updateResume(() => next);
    void (async () => {
      await flushAutosave(next);
      if (isServerResumeId(next.id)) {
        await apiSyncBuilderResume(next.id);
        await refreshStoredAnalysis(next.id);
      }
    })();
    return true;
  };
  const pushBulletKey = (ownerId: string) => {
    const list = bulletKeyRef.current[ownerId] || (bulletKeyRef.current[ownerId] = []);
    list.push(`${ownerId}-${Math.random().toString(36).slice(2, 10)}`);
  };
  const expandBulletKey = (ownerId: string, index: number, count: number) => {
    const list = bulletKeyRef.current[ownerId] || (bulletKeyRef.current[ownerId] = []);
    const fresh = Array.from({ length: count }, () => `${ownerId}-${Math.random().toString(36).slice(2, 10)}`);
    list.splice(index, 1, ...fresh);
  };

  const pastRef = useRef<BuilderResume[]>([]);
  const futureRef = useRef<BuilderResume[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const lastHistoryPushTimeRef = useRef<number>(0);

  const updateResume = (updater: (prev: BuilderResume) => BuilderResume) => {
    setResume((prev) => {
      if (!prev) return prev;
      const updated = updater(prev);
      if (updated === prev) return prev;

      const now = Date.now();
      if (now - lastHistoryPushTimeRef.current > 600 || pastRef.current.length === 0) {
        pastRef.current.push(prev);
        if (pastRef.current.length > 50) {
          pastRef.current.shift();
        }
        lastHistoryPushTimeRef.current = now;
      }
      futureRef.current = [];
      setCanUndo(true);
      setCanRedo(false);

      setSaveStatus('saving');
      setSaveError(null);
      pendingAutosaveRef.current = updated;

      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        const snapshot = pendingAutosaveRef.current || updated;
        pendingAutosaveRef.current = null;
        void flushAutosave(snapshot);
      }, 1800);

      return updated;
    });
  };

  const commitSkillGroup = (groupId: string, raw: string, nextDraft?: string) => {
    const list = raw.split(',').map((skill) => skill.trim()).filter(Boolean);
    updateResume((prev) => {
      const current = prev.skills.find((group) => group.id === groupId);
      if (!current) return prev;
      if (current.skills.length === list.length && current.skills.every((skill, index) => skill === list[index])) {
        return prev;
      }
      return {
        ...prev,
        skills: prev.skills.map((group) => (group.id === groupId ? { ...group, skills: list } : group)),
      };
    });
    setSkillDrafts((prev) => {
      if (nextDraft === undefined) {
        if (!(groupId in prev)) return prev;
        const next = { ...prev };
        delete next[groupId];
        return next;
      }
      if (prev[groupId] === nextDraft) return prev;
      return { ...prev, [groupId]: nextDraft };
    });
  };

  const handleUndo = useCallback(() => {
    if (pastRef.current.length === 0 || !resume) return;
    const previous = pastRef.current.pop()!;
    futureRef.current.push(resume);
    if (futureRef.current.length > 50) {
      futureRef.current.shift();
    }
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(true);
    setResume(previous);
    lastHistoryPushTimeRef.current = 0;

    setSaveStatus('saving');
    setSaveError(null);
    pendingAutosaveRef.current = previous;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      void flushAutosave(previous);
    }, 1200);
  }, [resume]);

  const handleRedo = useCallback(() => {
    if (futureRef.current.length === 0 || !resume) return;
    const next = futureRef.current.pop()!;
    pastRef.current.push(resume);
    if (pastRef.current.length > 50) {
      pastRef.current.shift();
    }
    setCanUndo(true);
    setCanRedo(futureRef.current.length > 0);
    setResume(next);
    lastHistoryPushTimeRef.current = 0;

    setSaveStatus('saving');
    setSaveError(null);
    pendingAutosaveRef.current = next;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      void flushAutosave(next);
    }, 1200);
  }, [resume]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea') return;
        e.preventDefault();
        handleUndo();
      } else if ((key === 'y' && !e.shiftKey) || (key === 'z' && e.shiftKey)) {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        if (activeTag === 'input' || activeTag === 'textarea') return;
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Section Navigation (Next / Previous)
  const sectionNav = useMemo(() => {
    if (!resume || !resume.sectionOrder) {
      return {
        next: null as SectionKey | null,
        prev: null as SectionKey | null,
        nextTitle: '',
        prevTitle: '',
        isLast: false,
        isFirst: true,
        currentIndex: 0,
        totalSections: 0
      };
    }
    const currentIdx = resume.sectionOrder.indexOf(activeSection);
    const nextKey = currentIdx !== -1 && currentIdx < resume.sectionOrder.length - 1
      ? resume.sectionOrder[currentIdx + 1]
      : null;
    const prevKey = currentIdx > 0
      ? resume.sectionOrder[currentIdx - 1]
      : null;

    const getTitle = (key: SectionKey | null) => {
      if (!key) return '';
      return (
        resume.sectionTitles?.[key] ||
        DEFAULT_SECTION_TITLES[key] ||
        SECTION_CONFIG[key]?.label ||
        (typeof key === 'string' && key.startsWith('custom-')
          ? (resume.customSections?.find(c => c.id === key)?.title || 'Custom Section')
          : key)
      );
    };

    return {
      next: nextKey,
      prev: prevKey,
      nextTitle: getTitle(nextKey),
      prevTitle: getTitle(prevKey),
      isLast: currentIdx === resume.sectionOrder.length - 1,
      isFirst: currentIdx === 0,
      currentIndex: Math.max(0, currentIdx),
      totalSections: resume.sectionOrder.length
    };
  }, [activeSection, resume]);

  // Set document title dynamically on print so the browser defaults the PDF filename to the candidate name
  useEffect(() => {
    const handleBeforePrint = () => {
      const candidateName = resume?.personal?.fullName || resume?.title || 'Resume';
      const cleanTitle = `${candidateName} - Resume`.trim();
      document.title = cleanTitle;
    };

    const handleAfterPrint = () => {
      document.title = 'Get Hired | AI-Powered Enterprise Career Platform';
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [resume?.personal?.fullName, resume?.title]);

  const handleNextSection = async () => {
    if (sectionNav.next) {
      setActiveSection(sectionNav.next);
      if (editorScrollRef.current) {
        editorScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }
    if (!resume) return;
    await flushPendingSave();
    navigateTo('review', { resumeId: resume.id });
  };

  const handlePrevSection = () => {
    if (sectionNav.prev) {
      setActiveSection(sectionNav.prev);
      if (editorScrollRef.current) {
        editorScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  // Preview = same vector PDF as Download (debounced react-pdf → PDF.js canvases)
  useEffect(() => {
    if (!resume) return;
    const gen = ++previewGenRef.current;
    const blobKey = `${resume.templateId}|${resume.theme?.primaryColor || ''}|${resume.theme?.fontFamily || ''}|${resume.theme?.fontSize || ''}|${resume.theme?.lineHeight || ''}|${resume.theme?.sectionSpacing || ''}|${resume.theme?.margin || ''}|${resume.theme?.sidebarWidth || ''}`;
    // Invalidate cached download blob immediately so Download never serves a prior template
    previewBlobRef.current = null;
    previewBlobKeyRef.current = null;
    setIsPreviewRendering(true);
    setPreviewError(null);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { blob, pageCount, error } = await exportResumePdf(resume, 'preview.pdf');
          if (gen !== previewGenRef.current) return;
          if (error || !blob) {
            setPreviewError(error || 'Could not render preview PDF.');
            setPreviewPages([]);
            setPreviewPageCount(1);
            previewBlobRef.current = null;
            previewBlobKeyRef.current = null;
            return;
          }
          previewBlobRef.current = blob;
          previewBlobKeyRef.current = blobKey;
          const rendered = await renderPdfBlobToPages(blob, 1.4);
          if (gen !== previewGenRef.current) return;
          setPreviewPages(rendered.pages);
          const nextCount = Math.max(1, rendered.pageCount || pageCount || 1);
          setPreviewPageCount(nextCount);
          setPreviewCurrentPage((prev) => Math.min(Math.max(1, prev), nextCount));
        } catch (err: any) {
          if (gen !== previewGenRef.current) return;
          setPreviewError(err?.message || 'Failed to render PDF preview.');
          setPreviewPages([]);
          previewBlobRef.current = null;
          previewBlobKeyRef.current = null;
        } finally {
          if (gen === previewGenRef.current) setIsPreviewRendering(false);
        }
      })();
    }, 400);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    resume,
    resume?.templateId,
    resume?.theme?.fontFamily,
    resume?.theme?.fontSize,
    resume?.theme?.lineHeight,
    resume?.theme?.sectionSpacing,
    resume?.theme?.margin,
    resume?.theme?.primaryColor,
    resume?.theme?.sidebarWidth,
    resume?.sectionOrder,
    resume?.hiddenSections,
    resume?.customSections,
    resume?.projects,
    resume?.experience,
    resume?.education,
    resume?.summary,
    resume?.skills,
    resume?.personal,
    resume?.sectionTitles,
  ]);

  if (!resume) {
    return (
      <div className="p-8 text-sm text-slate-700">
        {loadError || 'Loading this resume...'}
      </div>
    );
  }

  const keywordResult = jobDescriptionKeywords(resume, jobDescriptionInput);
  const confirmedAtsScore = storedAts.scoreStatus === 'confirmed' && typeof storedAts.score === 'number' ? storedAts.score : null;
  const scoreLabel = storedAts.scoreStatus === 'unavailable' ? 'Score unavailable' : confirmedAtsScore === null ? 'Confirmation required' : `${confirmedAtsScore}`;

  // Section reordering
  const moveSection = (key: SectionKey, direction: 'up' | 'down') => {
    const order = [...resume.sectionOrder];
    const idx = order.indexOf(key);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= order.length) return;

    const temp = order[idx];
    order[idx] = order[targetIdx];
    order[targetIdx] = temp;

    updateResume(prev => ({ ...prev, sectionOrder: order }));
  };

  // Section drag-and-drop reordering
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedSectionIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSectionIndex !== index) {
      setDragOverSectionIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedSectionIndex === null || draggedSectionIndex === targetIndex) {
      setDraggedSectionIndex(null);
      setDragOverSectionIndex(null);
      return;
    }
    const newOrder = [...resume.sectionOrder];
    const [moved] = newOrder.splice(draggedSectionIndex, 1);
    newOrder.splice(targetIndex, 0, moved);
    updateResume(prev => ({ ...prev, sectionOrder: newOrder }));
    setDraggedSectionIndex(null);
    setDragOverSectionIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedSectionIndex(null);
    setDragOverSectionIndex(null);
  };

  // Section renaming handlers
  const handleStartRename = (key: string, currentTitle: string) => {
    setRenamingKey(key);
    setRenameValue(currentTitle);
  };

  const handleSaveRename = (key: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      updateResume(prev => {
        const nextTitles = { ...(prev.sectionTitles || {}), [key]: trimmed };
        let nextCustom = prev.customSections;
        if (key.startsWith('custom-')) {
          nextCustom = (prev.customSections || []).map(cs => cs.id === key ? { ...cs, title: trimmed } : cs);
        }
        return {
          ...prev,
          sectionTitles: nextTitles,
          customSections: nextCustom
        };
      });
      addNotification('Section Renamed', `Section heading updated to "${trimmed}".`, 'success');
    }
    setRenamingKey(null);
  };

  // Section remove handler
  const handleRemoveSection = (key: string) => {
    if (key === 'personal') return;
    const title = resume.sectionTitles?.[key] || DEFAULT_SECTION_TITLES[key] || SECTION_CONFIG[key]?.label || key;
    updateResume(prev => ({
      ...prev,
      sectionOrder: prev.sectionOrder.filter(k => k !== key),
      hiddenSections: (prev.hiddenSections || []).filter(k => k !== key),
      customSections: prev.customSections?.filter(cs => cs.id !== key)
    }));
    if (activeSection === key) {
      setActiveSection('personal');
    }
    addNotification('Section Removed', `"${title}" has been removed from your resume.`, 'info');
  };

  const isCustomEditableSection = (key: string) =>
    key.startsWith('custom-') || key === 'leadership' || key === 'volunteer' || key === 'publications';

  // Add standard section
  const handleAddStandardSection = (key: SectionKey) => {
    if (resume.sectionOrder.includes(key)) return;
    const title = resume.sectionTitles?.[key] || DEFAULT_SECTION_TITLES[key] || SECTION_CONFIG[key]?.label || key;
    updateResume(prev => {
      const next: BuilderResume = {
        ...prev,
        sectionOrder: [...prev.sectionOrder, key],
        hiddenSections: (prev.hiddenSections || []).filter(k => k !== key),
      };
      if (isCustomEditableSection(String(key)) && !(prev.customSections || []).some((section) => section.id === key)) {
        next.customSections = [
          ...(prev.customSections || []),
          { id: String(key), title, content: '', items: [] },
        ];
      }
      return next;
    });
    setActiveSection(key);
    setShowAddSectionMenu(false);
    addNotification('Section Added', `"${title}" has been added to your resume.`, 'success');
  };

  // Add custom section
  const handleAddCustomSection = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customSectionInput.trim();
    if (!trimmed) return;
    const newId = `custom-${Date.now()}`;
    updateResume(prev => ({
      ...prev,
      sectionOrder: [...prev.sectionOrder, newId],
      sectionTitles: {
        ...(prev.sectionTitles || {}),
        [newId]: trimmed
      },
      customSections: [
        ...(prev.customSections || []),
        { id: newId, title: trimmed, content: '', items: [] }
      ]
    }));
    setActiveSection(newId);
    setCustomSectionInput('');
    setShowAddSectionMenu(false);
    addNotification('Custom Section Added', `"${trimmed}" section added to your resume.`, 'success');
  };

  // Vector PDF from resume JSON (@react-pdf/renderer) — selectable text, native page breaks
  const handleDownloadDocx = async () => {
    if (!resume || isDownloadingDocx) return;
    if (!isServerResumeId(resume.id)) {
      addNotification('Save Required', 'Save this resume to the server before downloading Word format.', 'warning');
      return;
    }
    setIsDownloadingDocx(true);
    try {
      await apiUpdateResume(resume.id, resume);
      const { blob, fileName, error } = await apiDownloadResumeDocx(resume.id);
      if (error || !blob) {
        addNotification('Word Download Failed', error || 'Could not generate DOCX.', 'error');
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName || `${resume.title || 'resume'}.docx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      addNotification('Word Downloaded', 'Resume saved as Microsoft Word (.docx).', 'success');
    } catch (err: any) {
      addNotification('Word Download Failed', err?.message || 'Unexpected error.', 'error');
    } finally {
      setIsDownloadingDocx(false);
    }
  };

  const handlePrintDownload = async () => {
    if (!resume || isDownloadingPdf) return;

    setActiveDrawer('none');
    setIsDownloadingPdf(true);

    try {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      if (autosaveRetryTimerRef.current) {
        clearTimeout(autosaveRetryTimerRef.current);
        autosaveRetryTimerRef.current = null;
      }

      const fileName = `${(resume.title || resume.personal?.fullName || 'resume').replace(/[^\w\-]+/g, '_')}.pdf`;
      const blobKey = `${resume.templateId}|${resume.theme?.primaryColor || ''}|${resume.theme?.fontFamily || ''}|${resume.theme?.fontSize || ''}|${resume.theme?.lineHeight || ''}|${resume.theme?.sectionSpacing || ''}|${resume.theme?.margin || ''}|${resume.theme?.sidebarWidth || ''}`;
      // Reuse preview blob only when it matches the current template/theme
      let blob =
        previewBlobKeyRef.current === blobKey && !isPreviewRendering
          ? previewBlobRef.current
          : null;
      let pageCount = previewPageCount;
      let exportName = fileName.toLowerCase().endsWith('.pdf') ? fileName : `${fileName}.pdf`;

      if (!blob) {
        const exported = await exportResumePdf(resume, fileName);
        if (exported.error || !exported.blob) {
          addNotification('PDF Download Failed', exported.error || 'Could not generate PDF.', 'error');
          return;
        }
        blob = exported.blob;
        pageCount = exported.pageCount;
        exportName = exported.fileName || exportName;
        previewBlobRef.current = blob;
        previewBlobKeyRef.current = blobKey;
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = exportName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      addNotification(
        'PDF Downloaded',
        `Saved ${pageCount} page${pageCount === 1 ? '' : 's'} with selectable text.`,
        'success'
      );
    } catch (err: any) {
      addNotification('PDF Download Failed', err?.message || 'Unexpected error generating PDF.', 'error');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] bg-[#F8FAFC] overflow-hidden select-none print:h-auto print:min-h-0 print:overflow-visible print:bg-white print:block">
      {/* Top Builder Control Bar */}
      <div className="h-13 bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0 z-10 no-print overflow-x-auto">
        {/* Left: Back to resumes + Resume Title & Save Indicator */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleBack}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition-all cursor-pointer group shrink-0"
            title="Back to My Resumes"
            aria-label="Back to My Resumes"
          >
            <ArrowLeft size={16} className="group-hover:-translate-x-0.5 transition-transform" />
          </button>

          <div className="h-4 w-px bg-slate-200" />

          <input
            type="text"
            value={resume.title}
            onChange={e => updateResume(prev => ({ ...prev, title: e.target.value }))}
            className="font-bold text-sm text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-[#0284C7] focus:outline-none px-1 py-0.5 max-w-xs truncate"
          />

          <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono">
            <span
              className={`w-2 h-2 rounded-full ${saveStatus === 'saving'
                ? 'bg-amber-400 animate-ping'
                : saveStatus === 'saved'
                  ? 'bg-emerald-500'
                  : 'bg-slate-400'
                }`}
            />
            <span className="text-[11px] capitalize">{saveStatus === 'error' ? 'Not saved' : saveStatus}</span>
            {saveError && <span className="text-[11px] text-rose-600">{saveError}</span>}
          </div>

          <button
            type="button"
            onClick={() => { void openAiAssistant(); }}
            disabled={!isServerResumeId(resumeId)}
            className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 text-slate-700 border border-slate-200 hover:bg-slate-50"
          >
            <Sparkles size={14} />
            <span>AI Assistant</span>
          </button>
        </div>

        {/* Right Tools: Template Switcher, Customize, Undo/Redo, Download */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveDrawer(prev => (prev === 'templates' ? 'none' : 'templates'))}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${activeDrawer === 'templates'
              ? 'bg-sky-50 text-[#0284C7] border border-sky-200'
              : 'text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            title="Switch template design"
          >
            <LayoutTemplate size={14} className="text-slate-500" />
            <span>Template:</span>
            <span className="font-bold text-slate-800 capitalize">{resume.templateId}</span>
          </button>

          <button
            onClick={() => setActiveDrawer(prev => (prev === 'customize' ? 'none' : 'customize'))}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${activeDrawer === 'customize'
              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
              : 'text-slate-600 hover:bg-slate-100'
              }`}
          >
            <Palette size={14} />
            <span>Customize</span>
          </button>

          <div className="h-5 w-[1px] bg-slate-200 mx-0.5" />

          {/* Undo & Redo */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/90 disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs disabled:shadow-none"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/90 disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs disabled:shadow-none"
              title="Redo (Ctrl+Y or Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              <Redo2 size={15} />
            </button>
          </div>

          <div className="h-5 w-[1px] bg-slate-200 mx-0.5" />

          <button
            type="button"
            onClick={() => { void handlePrintDownload(); }}
            disabled={isDownloadingPdf}
            className="px-3.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download size={14} />
            <span>{isDownloadingPdf ? 'Downloading…' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => { void handleDownloadDocx(); }}
            disabled={isDownloadingDocx}
            className="px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed text-slate-800 text-xs font-bold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Download ATS-friendly Word document"
          >
            <FileText size={14} />
            <span>{isDownloadingDocx ? 'Preparing…' : 'Download Word'}</span>
          </button>
        </div>
      </div>

      {/* 3-Column Studio Workspace */}
      <div className={`flex-1 flex overflow-hidden relative print:overflow-visible print:block ${isDraggingSplitter ? 'select-none cursor-col-resize' : ''}`}>
        {/* Left Column: Sections List (240px) */}
        <div className="w-60 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 overflow-y-auto no-print">
          <div className="p-3 space-y-1">
            <div className="flex items-center justify-between px-2 py-1 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Resume Sections
              </span>
              <span className="text-[9px] text-indigo-600 font-semibold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100">
                Drag to Reorder
              </span>
            </div>

            {resume.sectionOrder.map((key, idx) => {
              const conf = SECTION_CONFIG[key] || {
                label: typeof key === 'string' && key.startsWith('custom-')
                  ? (resume.customSections?.find(c => c.id === key)?.title || 'Custom Section')
                  : key,
                icon: FolderGit2,
                optional: true as boolean | undefined,
                requiredFor: undefined as Array<'fresher' | 'entry' | 'experienced' | 'senior'> | undefined,
              };
              const Icon = conf.icon;
              const title = resume.sectionTitles?.[key] || DEFAULT_SECTION_TITLES[key] || conf.label;
              const isActive = activeSection === key;
              const isDragging = draggedSectionIndex === idx;
              const isDragOver = dragOverSectionIndex === idx && draggedSectionIndex !== idx;
              const isEditing = renamingKey === key;
              const level = resume.experienceLevel || null;
              const requiredFor = conf.requiredFor;
              const isRequired = Boolean(requiredFor && level && requiredFor.includes(level));

              return (
                <div
                  key={key}
                  draggable={!isEditing}
                  onDragStart={e => handleDragStart(e, idx)}
                  onDragOver={e => handleDragOver(e, idx)}
                  onDrop={e => handleDrop(e, idx)}
                  onDragEnd={handleDragEnd}
                  onClick={() => !isEditing && setActiveSection(key)}
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-all select-none cursor-pointer border ${isDragging
                    ? 'opacity-40 scale-[0.98] border-dashed border-indigo-400 bg-indigo-50/50'
                    : isDragOver
                      ? 'border-indigo-400 bg-indigo-50/90 shadow-xs ring-1 ring-indigo-300'
                      : isActive
                        ? 'bg-indigo-50/90 text-indigo-900 font-semibold border-indigo-100 shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-50 border-transparent'
                    }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={e => {
                        e.preventDefault();
                        handleSaveRename(key);
                      }}
                      onClick={e => e.stopPropagation()}
                      className="flex items-center gap-1 w-full"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameValue}
                        onChange={e => setRenameValue(e.target.value)}
                        className="w-full px-2 py-0.5 text-xs font-semibold text-slate-900 bg-white border border-indigo-500 rounded focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer shrink-0"
                        title="Save title"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingKey(null)}
                        className="p-1 text-slate-400 hover:bg-slate-100 rounded cursor-pointer shrink-0"
                        title="Cancel"
                      >
                        <X size={12} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 truncate flex-1 min-w-0 mr-1">
                        <div
                          className="cursor-grab active:cursor-grabbing text-slate-300 group-hover:text-slate-500 hover:text-slate-700 transition-colors shrink-0"
                          title="Drag to reorder section"
                        >
                          <GripVertical size={13} />
                        </div>
                        <Icon size={14} className={isActive ? 'text-indigo-600 shrink-0' : 'text-slate-400 shrink-0'} />
                        <span className="truncate" title={title}>
                          {title}
                          {isRequired && <span className="text-rose-500 font-semibold">*</span>}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleStartRename(key, title);
                          }}
                          title="Rename section heading"
                          className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors cursor-pointer"
                        >
                          <Edit2 size={11} />
                        </button>
                        {key !== 'personal' && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              handleRemoveSection(key);
                            }}
                            title="Remove section from resume"
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Add Section Button & Menu */}
            <div className="pt-2 relative">
              <button
                type="button"
                onClick={() => setShowAddSectionMenu(prev => !prev)}
                className="w-full py-1.5 px-3 border border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/50 hover:bg-indigo-50 text-indigo-700 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus size={13} />
                <span>Add Section</span>
              </button>

              {showAddSectionMenu && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setShowAddSectionMenu(false)}
                  />
                  <div className="absolute left-0 right-0 bottom-full mb-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-xl p-2.5 z-40 space-y-2.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5 px-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Add to Resume
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddSectionMenu(false)}
                        className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>

                    {/* Available Standard Sections */}
                    {(() => {
                      const availableStandard = (Object.keys(SECTION_CONFIG) as SectionKey[]).filter(
                        k => !resume.sectionOrder.includes(k)
                      );

                      if (availableStandard.length === 0) return null;

                      return (
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider px-1">
                            Standard Sections
                          </div>
                          {availableStandard.map(sKey => {
                            const sConf = SECTION_CONFIG[sKey];
                            const SIcon = sConf.icon;
                            return (
                              <button
                                key={sKey}
                                type="button"
                                onClick={() => handleAddStandardSection(sKey)}
                                className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-900 rounded-lg transition-colors text-left cursor-pointer"
                              >
                                <Plus size={11} className="text-indigo-600 shrink-0" />
                                <SIcon size={13} className="text-slate-400 shrink-0" />
                                <span className="truncate">{sConf.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Add Custom Section */}
                    <div className="pt-2 border-t border-slate-100">
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider px-1 mb-1">
                        Custom Section
                      </div>
                      <form onSubmit={handleAddCustomSection} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="e.g. Volunteer, Patents..."
                          value={customSectionInput}
                          onChange={e => setCustomSectionInput(e.target.value)}
                          className="flex-1 min-w-0 px-2 py-1 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={!customSectionInput.trim()}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-md text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          Add
                        </button>
                      </form>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="p-3 border-t border-slate-100 bg-slate-50/50">
            <button
              onClick={() => {
                if (storedAts.scoreStatus !== 'confirmed') return;
                navigateTo('recommendations', { resumeId: resume.id });
              }}
              disabled={storedAts.scoreStatus !== 'confirmed'}
              className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Briefcase size={13} />
              <span>Find Matching Jobs</span>
            </button>
          </div>
        </div>

        {/* Center Column: Section Editor Form */}
        <div
          style={{ width: `${editorWidth}px` }}
          className="bg-white flex flex-col shrink-0 select-text relative border-r border-slate-200 h-full overflow-hidden no-print"
        >
          {/* Section Header */}
          <div className="p-5 pb-3 border-b border-slate-100 shrink-0 bg-white">
            <div className="flex items-center justify-between">
              <div className="flex-1 mr-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7] block mb-0.5">
                  Editing Section
                </span>
                {activeSection === 'personal' ? (
                  <h3 className="font-extrabold text-base text-slate-900">
                    Personal Information
                  </h3>
                ) : (
                  <div className="relative group/title inline-block w-full">
                    <input
                      type="text"
                      value={resume.sectionTitles?.[activeSection] ?? DEFAULT_SECTION_TITLES[activeSection] ?? SECTION_CONFIG[activeSection]?.label ?? ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateResume(prev => ({
                          ...prev,
                          sectionTitles: {
                            ...(prev.sectionTitles || {}),
                            [activeSection]: val
                          }
                        }));
                      }}
                      placeholder={DEFAULT_SECTION_TITLES[activeSection] || SECTION_CONFIG[activeSection]?.label}
                      className="font-extrabold text-base text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-300 focus:border-[#0284C7] rounded-lg px-2 py-0.5 -ml-2 focus:outline-none transition-all w-full cursor-text"
                      title="Click to rename section heading"
                    />
                    <span className="text-[10px] text-slate-400 block -mt-0.5 ml-0.5">
                      Click heading to edit name in template
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0 bg-slate-50 border border-slate-200/60 px-2.5 py-1 rounded-full text-[11px] text-slate-500 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span>Autosaves</span>
              </div>
            </div>
          </div>

          {/* Scrollable Form Body with Section ATS & Weight Optimization */}
          <div ref={editorScrollRef} className="flex-1 overflow-y-auto p-5 space-y-5">

            {/* Form switch by section */}
            {activeSection === 'personal' && (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={resume.personal.fullName}
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, fullName: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Professional Title</label>
                  <input
                    type="text"
                    value={resume.personal.jobTitle}
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, jobTitle: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={resume.personal.email}
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, email: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={resume.personal.phone}
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, phone: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Location (City, State)</label>
                  <input
                    type="text"
                    value={resume.personal.location}
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, location: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">LinkedIn</label>
                  <input
                    type="text"
                    value={resume.personal.linkedin}
                    placeholder="linkedin.com/in/username"
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, linkedin: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">GitHub</label>
                  <input
                    type="text"
                    value={resume.personal.github}
                    placeholder="github.com/username"
                    onChange={e => updateResume(prev => ({ ...prev, personal: { ...prev.personal, github: e.target.value } }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeSection === 'summary' && (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Professional Executive Summary (ATS recommends ≥40 characters)
                </label>
                <textarea
                  rows={7}
                  value={resume.summary}
                  onChange={e => updateResume(prev => ({ ...prev, summary: e.target.value }))}
                  className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0284C7] leading-relaxed"
                />
                <div className="text-[11px] text-slate-400 text-right">
                  {resume.summary.length} characters
                </div>
              </div>
            )}

            {(activeSection === 'experience' || activeSection === 'internships') && (
              <div className="space-y-4">
                {activeSection === 'experience' && resume.experienceLevel === 'fresher' && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                    {(resume.experience || []).some((exp) => !isInternshipEntry(exp))
                      ? 'Your job experience counts toward the Experience section in ATS scoring.'
                      : 'Professional experience is optional for fresher resumes. Internships and projects can demonstrate experience.'}
                  </p>
                )}
                {activeSection === 'experience' && resume.experienceLevel && resume.experienceLevel !== 'fresher' && (
                  <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    Professional experience is required for {resume.experienceLevel} resumes. Incomplete drafts can still be saved.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const isIntern = activeSection === 'internships';
                    updateResume(prev => ({
                      ...prev,
                      experience: [
                        ...prev.experience,
                        {
                          id: `exp-${Date.now()}`,
                          jobTitle: '',
                          company: '',
                          location: '',
                          startDate: '',
                          endDate: 'Present',
                          isCurrent: true,
                          employmentType: isIntern ? 'Internship' : 'Full-time',
                          description: '',
                          bullets: ['']
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2.5 bg-gradient-to-r from-indigo-50 to-indigo-100/60 hover:from-indigo-100 hover:to-indigo-200/80 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                >
                  <Plus size={15} />
                  <span>{activeSection === 'internships' ? 'Add Internship' : 'Add Work Experience'}</span>
                </button>

                {resume.experience
                  .map((exp, idx) => ({ exp, idx }))
                  .filter(({ exp }) => (activeSection === 'internships') === isInternshipEntry(exp))
                  .map(({ exp, idx }) => (
                    <div
                      key={exp.id}
                      className="bg-white border border-slate-200/90 hover:border-indigo-200 rounded-2xl p-5 shadow-xs transition-all space-y-4"
                    >
                      {/* Card Header */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                            <Briefcase size={16} />
                          </div>
                          <div>
                            <div className="font-bold text-sm text-slate-800 leading-tight">
                              {exp.jobTitle || `Position #${idx + 1}`}
                            </div>
                            <div className="text-[11px] text-slate-400 font-medium">
                              {exp.company || 'Company'} {exp.startDate || exp.endDate ? `• ${exp.startDate || 'Start'} – ${exp.endDate || 'Present'}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateResume(p => ({ ...p, experience: p.experience.filter((_, i) => i !== idx) }))}
                          className="px-2.5 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>

                      {/* Primary Fields (Stacked One After Another) */}
                      <div className="space-y-3">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                            <Briefcase size={12} className="text-slate-400" />
                            Job Title
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Senior Role"
                            value={exp.jobTitle}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].jobTitle = val;
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 mb-1 block">Employment type</label>
                          <select
                            value={exp.employmentType || 'Full-time'}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].employmentType = val;
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                          >
                            {['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance'].map((type) => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                            <Building2 size={12} className="text-slate-400" />
                            Company / Organization
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Company Name"
                            value={exp.company}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].company = val;
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                            <Calendar size={12} className="text-slate-400" />
                            Start Date
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 2023-01"
                            value={exp.startDate}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].startDate = val;
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                              <Calendar size={12} className="text-slate-400" />
                              End Date
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                updateResume(p => {
                                  const c = [...p.experience];
                                  const isPres = c[idx].endDate?.trim().toLowerCase() === 'present';
                                  c[idx].endDate = isPres ? '' : 'Present';
                                  c[idx].isCurrent = !isPres;
                                  return { ...p, experience: c };
                                });
                              }}
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded cursor-pointer transition-colors ${exp.endDate?.trim().toLowerCase() === 'present'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                                }`}
                            >
                              {exp.endDate?.trim().toLowerCase() === 'present' ? '✓ Present' : 'Set Present'}
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="e.g. Present"
                            value={exp.endDate}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].endDate = val;
                                c[idx].isCurrent = val.trim().toLowerCase() === 'present';
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                            <MapPin size={12} className="text-slate-400" />
                            Location
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. City, State"
                            value={exp.location}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].location = val;
                                return { ...p, experience: c };
                              });
                            }}
                            className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                          />
                        </div>
                      </div>

                      {/* Bullet Achievements List */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Sparkles size={13} className="text-indigo-600" />
                              Bullet Achievements
                            </label>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Include metrics & % for ATS score (e.g. increased conversions by 35%).
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              pushBulletKey(`exp:${exp.id}`);
                              updateResume(p => {
                                const c = [...p.experience];
                                c[idx].bullets = [...(c[idx].bullets || []), ''];
                                return { ...p, experience: c };
                              });
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-lg flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                          >
                            <Plus size={12} />
                            <span>Add Bullet</span>
                          </button>
                        </div>

                        <div className="space-y-2 mt-2">
                          {(exp.bullets && exp.bullets.length > 0 ? exp.bullets : ['']).map((bullet, bIdx) => (
                            <div key={ensureBulletKeys(`exp:${exp.id}`, (exp.bullets && exp.bullets.length > 0 ? exp.bullets : ['']).length)[bIdx]} className="flex items-start gap-2 group">
                              <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-3 shrink-0" />
                              <textarea
                                rows={2}
                                value={bullet}
                                onChange={e => {
                                  const val = e.target.value;
                                  if (val.includes('\n') || /[•●\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]\s+/.test(val)) {
                                    const splitLines = splitBulletLines([val]);
                                    if (splitLines.length > 1) {
                                      expandBulletKey(`exp:${exp.id}`, bIdx, splitLines.length);
                                      updateResume(p => {
                                        const c = [...p.experience];
                                        const curBullets = [...(c[idx].bullets || [])];
                                        curBullets.splice(bIdx, 1, ...splitLines);
                                        c[idx].bullets = curBullets;
                                        return { ...p, experience: c };
                                      });
                                      return;
                                    }
                                  }
                                  updateResume(p => {
                                    const c = [...p.experience];
                                    const b = [...(c[idx].bullets || [])];
                                    b[bIdx] = val;
                                    c[idx].bullets = b;
                                    return { ...p, experience: c };
                                  });
                                }}
                                placeholder="Spearheaded strategic technical initiatives delivering measurable business impact..."
                                className="flex-1 p-2.5 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl leading-relaxed text-slate-800 placeholder:text-slate-400 transition-all outline-none resize-y"
                              />
                              {(exp.bullets || []).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    dropBulletKey(`exp:${exp.id}`, bIdx);
                                    updateResume(p => {
                                      const c = [...p.experience];
                                      c[idx].bullets = (c[idx].bullets || []).filter((_, i) => i !== bIdx);
                                      return { ...p, experience: c };
                                    });
                                  }}
                                  title="Delete bullet"
                                  className="opacity-50 group-hover:opacity-100 text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-all cursor-pointer mt-1"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {activeSection === 'skills' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      skills: [
                        ...prev.skills,
                        {
                          id: `grp-${Date.now()}`,
                          name: 'Specialized Domain',
                          skills: ['Skill 1', 'Skill 2']
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2.5 bg-gradient-to-r from-indigo-50 to-indigo-100/60 hover:from-indigo-100 hover:to-indigo-200/80 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                >
                  <Plus size={15} />
                  <span>Add Skill Group</span>
                </button>

                {resume.skills.map((grp, idx) => (
                  <div key={grp.id} className="bg-white border border-slate-200/90 hover:border-indigo-200 rounded-2xl p-4 shadow-xs transition-all space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2 flex-1 mr-3">
                        <Cpu size={14} className="text-indigo-600" />
                        <input
                          type="text"
                          value={grp.name}
                          placeholder="Category (e.g. Frontend, Backend, Tools)"
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.skills];
                              c[idx].name = val;
                              return { ...p, skills: c };
                            });
                          }}
                          className="font-bold text-xs text-slate-800 bg-transparent border-b border-dashed border-slate-300 hover:border-indigo-400 focus:border-indigo-600 px-1 py-0.5 outline-none flex-1"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => updateResume(p => ({ ...p, skills: p.skills.filter((_, i) => i !== idx) }))}
                        className="px-2 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Comma-separated skills (press comma or enter)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. React, TypeScript, Tailwind CSS, Next.js"
                        value={skillDrafts[grp.id] ?? grp.skills.join(', ')}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.endsWith(',')) {
                            const list = val.split(',').map((skill) => skill.trim()).filter(Boolean);
                            commitSkillGroup(grp.id, val, list.length ? `${list.join(', ')}, ` : '');
                            return;
                          }
                          setSkillDrafts((prev) => ({ ...prev, [grp.id]: val }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter' && e.key !== ',') return;
                          e.preventDefault();
                          const raw = skillDrafts[grp.id] ?? grp.skills.join(', ');
                          const list = raw.split(',').map((skill) => skill.trim()).filter(Boolean);
                          commitSkillGroup(grp.id, raw, list.length ? `${list.join(', ')}, ` : '');
                        }}
                        onBlur={() => {
                          commitSkillGroup(grp.id, skillDrafts[grp.id] ?? grp.skills.join(', '));
                        }}
                        className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                      />
                      {grp.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {grp.skills.map((s, sIdx) => (
                            <span
                              key={sIdx}
                              className="bg-indigo-50 text-indigo-700 text-[10px] font-semibold px-2 py-0.5 rounded-md border border-indigo-100 flex items-center gap-1"
                            >
                              <span>{s}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = grp.skills.filter((_, i) => i !== sIdx);
                                  updateResume((p) => {
                                    const c = [...p.skills];
                                    c[idx] = { ...c[idx], skills: updated };
                                    return { ...p, skills: c };
                                  });
                                  setSkillDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[grp.id];
                                    return next;
                                  });
                                }}
                                className="text-indigo-400 hover:text-indigo-700 cursor-pointer ml-0.5"
                                title="Remove skill"
                              >
                                &times;
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeSection === 'education' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      education: [
                        ...prev.education,
                        {
                          id: `edu-${Date.now()}`,
                          institution: '',
                          degree: '',
                          fieldOfStudy: '',
                          startDate: '',
                          endDate: '',
                          isCurrent: false,
                          details: ''
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2.5 bg-gradient-to-r from-indigo-50 to-indigo-100/60 hover:from-indigo-100 hover:to-indigo-200/80 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                >
                  <Plus size={15} />
                  <span>Add Education</span>
                </button>

                {resume.education.map((edu, idx) => (
                  <div
                    key={edu.id}
                    className="bg-white border border-slate-200/90 hover:border-indigo-200 rounded-2xl p-5 shadow-xs transition-all space-y-4"
                  >
                    {/* Card Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                          <GraduationCap size={16} />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-slate-800 leading-tight">
                            {edu.degree ? `${edu.degree}${edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}` : `Degree #${idx + 1}`}
                          </div>
                          <div className="text-[11px] text-slate-400 font-medium">
                            {edu.institution || 'Institution'} {edu.startDate || edu.endDate ? `• ${edu.startDate || ''} – ${edu.endDate || ''}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateResume(p => ({ ...p, education: p.education.filter((_, i) => i !== idx) }))}
                        className="px-2.5 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    </div>

                    {/* Education Fields (Stacked One After Another) */}
                    <div className="space-y-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                          <GraduationCap size={12} className="text-slate-400" />
                          Degree
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Bachelor of Science"
                          value={edu.degree}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.education];
                              c[idx].degree = val;
                              return { ...p, education: c };
                            });
                          }}
                          className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                          <Briefcase size={12} className="text-slate-400" />
                          Field of Study / Major
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Computer Science"
                          value={edu.fieldOfStudy}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.education];
                              c[idx].fieldOfStudy = val;
                              return { ...p, education: c };
                            });
                          }}
                          className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                          <Building2 size={12} className="text-slate-400" />
                          Institution / University
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Stanford University"
                          value={edu.institution}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.education];
                              c[idx].institution = val;
                              return { ...p, education: c };
                            });
                          }}
                          className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                          <Calendar size={12} className="text-slate-400" />
                          Start Date
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 2019"
                          value={edu.startDate}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.education];
                              c[idx].startDate = val;
                              return { ...p, education: c };
                            });
                          }}
                          className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                          <Calendar size={12} className="text-slate-400" />
                          End Date / Graduation
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 2023"
                          value={edu.endDate}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.education];
                              c[idx].endDate = val;
                              return { ...p, education: c };
                            });
                          }}
                          className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5 mb-1">
                        <Award size={12} className="text-slate-400" />
                        Academic Honors, GPA, or Relevant Coursework
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. GPA 3.9/4.0 · Dean's List · Distributed Systems, Algorithms"
                        value={edu.details || ''}
                        onChange={e => {
                          const val = e.target.value;
                          updateResume(p => {
                            const c = [...p.education];
                            c[idx].details = val;
                            return { ...p, education: c };
                          });
                        }}
                        className="w-full px-3 py-2 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl font-medium text-slate-800 placeholder:text-slate-400 transition-all outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Custom Section Form */}
            {typeof activeSection === 'string' && isCustomEditableSection(activeSection) && (() => {
              const currentCustom = (resume.customSections || []).find(c => c.id === activeSection);
              const currentTitle = resume.sectionTitles?.[activeSection] || currentCustom?.title || 'Custom Section';

              return (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Section Overview / Description
                    </label>
                    <textarea
                      rows={4}
                      value={currentCustom?.content || ''}
                      onChange={e => {
                        const val = e.target.value;
                        updateResume(prev => ({
                          ...prev,
                          customSections: (prev.customSections || []).map(cs =>
                            cs.id === activeSection ? { ...cs, content: val } : cs
                          )
                        }));
                      }}
                      placeholder={`Write description or summary for ${currentTitle}...`}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7] leading-relaxed"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-700">
                        Key Highlights / Bullets
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          pushBulletKey(`custom:${activeSection}`);
                          updateResume(prev => ({
                            ...prev,
                            customSections: (prev.customSections || []).map(cs =>
                              cs.id === activeSection ? { ...cs, items: [...(cs.items || []), ''] } : cs
                            )
                          }));
                        }}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} />
                        <span>Add Bullet</span>
                      </button>
                    </div>

                    {currentCustom?.items && currentCustom.items.length > 0 ? (
                      currentCustom.items.map((bullet, bIdx) => (
                        <div key={ensureBulletKeys(`custom:${activeSection}`, currentCustom.items.length)[bIdx]} className="flex items-center gap-1.5">
                          <span className="text-slate-400 font-bold">•</span>
                          <input
                            type="text"
                            value={bullet}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(prev => ({
                                ...prev,
                                customSections: (prev.customSections || []).map(cs => {
                                  if (cs.id !== activeSection) return cs;
                                  const nextItems = [...(cs.items || [])];
                                  nextItems[bIdx] = val;
                                  return { ...cs, items: nextItems };
                                })
                              }));
                            }}
                            placeholder="Highlight, publication citation, award detail..."
                            className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0284C7]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              dropBulletKey(`custom:${activeSection}`, bIdx);
                              updateResume(prev => ({
                                ...prev,
                                customSections: (prev.customSections || []).map(cs => {
                                  if (cs.id !== activeSection) return cs;
                                  const nextItems = (cs.items || []).filter((_, i) => i !== bIdx);
                                  return { ...cs, items: nextItems };
                                })
                              }));
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Remove bullet"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))
                    ) : (
                      <p className="text-slate-400 italic text-xs">No bullet points added yet. Click &quot;Add Bullet&quot; above.</p>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Certifications Editor */}
            {activeSection === 'certifications' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      certifications: [
                        ...prev.certifications,
                        {
                          id: `cert-${Date.now()}`,
                          name: '',
                          issuer: '',
                          date: '',
                          link: ''
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Certification</span>
                </button>

                {resume.certifications.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-slate-50/50">
                    <Award size={32} className="mx-auto text-indigo-300" />
                    <p className="text-xs font-semibold text-slate-700">No certifications added yet</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Click &quot;Add Certification&quot; above to add your AWS, Google, Microsoft, Scrum, or professional credentials.
                    </p>
                  </div>
                ) : (
                  resume.certifications.map((cert, idx) => (
                    <div key={cert.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-700">
                          {cert.name || `Certification #${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateResume(p => ({ ...p, certifications: p.certifications.filter((_, i) => i !== idx) }))}
                          className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Certification Name</label>
                          <input
                            type="text"
                            placeholder="e.g. AWS Solutions Architect"
                            value={cert.name}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.certifications];
                                c[idx].name = val;
                                return { ...p, certifications: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Issuing Organization</label>
                          <input
                            type="text"
                            placeholder="e.g. Amazon Web Services"
                            value={cert.issuer}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.certifications];
                                c[idx].issuer = val;
                                return { ...p, certifications: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Issue Date / Year</label>
                          <input
                            type="text"
                            placeholder="e.g. 2024 or May 2023"
                            value={cert.date}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.certifications];
                                c[idx].date = val;
                                return { ...p, certifications: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Verification URL / ID (optional)</label>
                          <input
                            type="text"
                            placeholder="https://credly.com/..."
                            value={cert.link}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.certifications];
                                c[idx].link = val;
                                return { ...p, certifications: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Projects Editor */}
            {activeSection === 'projects' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      projects: [
                        ...prev.projects,
                        {
                          id: `proj-${Date.now()}`,
                          title: '',
                          role: '',
                          organization: '',
                          link: '',
                          startDate: '',
                          endDate: '',
                          isOngoing: false,
                          description: '',
                          bullets: [''],
                          technologies: []
                        }
                      ]
                    }));
                  }}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Project</span>
                </button>

                {resume.projects.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-slate-50/50">
                    <FolderGit2 size={32} className="mx-auto text-indigo-300" />
                    <p className="text-xs font-semibold text-slate-700">No projects added yet</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Click &quot;Add Project&quot; to showcase your software applications, systems, and open-source contributions.
                    </p>
                  </div>
                ) : (
                  resume.projects.map((proj, idx) => (
                    <div key={proj.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-700">
                          {proj.title || `Project #${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateResume(p => ({ ...p, projects: p.projects.filter((_, i) => i !== idx) }))}
                          className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Project Title</label>
                          <input
                            type="text"
                            value={proj.title}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.projects];
                                c[idx].title = val;
                                return { ...p, projects: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Role / Context</label>
                          <input
                            type="text"
                            placeholder="e.g. Lead Developer"
                            value={proj.role}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.projects];
                                c[idx].role = val;
                                return { ...p, projects: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Dates</label>
                          <input
                            type="text"
                            value={`${proj.startDate} - ${proj.endDate}`}
                            onChange={e => {
                              const [s, en] = e.target.value.split('-').map(x => x.trim());
                              updateResume(p => {
                                const c = [...p.projects];
                                c[idx].startDate = s || '';
                                c[idx].endDate = en || '';
                                return { ...p, projects: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Project URL / GitHub</label>
                          <input
                            type="text"
                            placeholder="github.com/..."
                            value={proj.link}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.projects];
                                c[idx].link = val;
                                return { ...p, projects: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Technologies (comma-separated)</label>
                        <input
                          type="text"
                          value={(proj.technologies || []).join(', ')}
                          onChange={e => {
                            const arr = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                            updateResume(p => {
                              const c = [...p.projects];
                              c[idx].technologies = arr;
                              return { ...p, projects: c };
                            });
                          }}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                        />
                      </div>

                      {/* Bullet Achievements List (same as Professional Experience) */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                              <Sparkles size={13} className="text-indigo-600" />
                              Bullet Achievements
                            </label>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Include metrics & % for ATS score (e.g. increased conversions by 35%).
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              pushBulletKey(`proj:${proj.id}`);
                              updateResume(p => {
                                const c = [...p.projects];
                                const curBullets = c[idx].bullets && c[idx].bullets.length > 0 ? [...c[idx].bullets] : (c[idx].description ? [c[idx].description] : ['']);
                                c[idx].bullets = [...curBullets, ''];
                                c[idx].description = '';
                                return { ...p, projects: c };
                              });
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-lg flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                          >
                            <Plus size={12} />
                            <span>Add Bullet</span>
                          </button>
                        </div>

                        <div className="space-y-2 mt-2">
                          {(
                            (proj.bullets && proj.bullets.length > 0)
                              ? proj.bullets
                              : (proj.description ? [proj.description] : [''])
                          ).map((bullet, bIdx, shown) => (
                            <div key={ensureBulletKeys(`proj:${proj.id}`, shown.length)[bIdx]} className="flex items-start gap-2 group">
                              <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-3 shrink-0" />
                              <textarea
                                rows={2}
                                value={bullet.replace(/^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]+\s*/, '')}
                                onChange={e => {
                                  const val = e.target.value;
                                  if (val.includes('\n') || /[•●\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]\s+/.test(val)) {
                                    const splitLines = splitBulletLines([val]);
                                    if (splitLines.length > 1) {
                                      expandBulletKey(`proj:${proj.id}`, bIdx, splitLines.length);
                                      updateResume(p => {
                                        const c = [...p.projects];
                                        const rawBullets = c[idx].bullets && c[idx].bullets.length > 0 ? [...c[idx].bullets] : [''];
                                        rawBullets.splice(bIdx, 1, ...splitLines);
                                        c[idx].bullets = rawBullets;
                                        c[idx].description = '';
                                        return { ...p, projects: c };
                                      });
                                      return;
                                    }
                                  }
                                  updateResume(p => {
                                    const c = [...p.projects];
                                    const rawBullets = c[idx].bullets && c[idx].bullets.length > 0 ? [...c[idx].bullets] : (c[idx].description ? [c[idx].description] : ['']);
                                    const b = [...rawBullets];
                                    b[bIdx] = val;
                                    c[idx].bullets = b;
                                    c[idx].description = '';
                                    return { ...p, projects: c };
                                  });
                                }}
                                placeholder="Architected and deployed full-stack features delivering measurable impact..."
                                className="flex-1 p-2.5 text-xs bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100/60 rounded-xl leading-relaxed text-slate-800 placeholder:text-slate-400 transition-all outline-none resize-y"
                              />
                              {(
                                (proj.bullets && proj.bullets.length > 0)
                                  ? proj.bullets
                                  : (proj.description ? [proj.description] : [''])
                              ).length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    dropBulletKey(`proj:${proj.id}`, bIdx);
                                    updateResume(p => {
                                      const c = [...p.projects];
                                      const rawBullets = c[idx].bullets && c[idx].bullets.length > 0 ? [...c[idx].bullets] : (c[idx].description ? [c[idx].description] : ['']);
                                      c[idx].bullets = rawBullets.filter((_, i) => i !== bIdx);
                                      c[idx].description = '';
                                      return { ...p, projects: c };
                                    });
                                  }}
                                  title="Delete bullet"
                                  className="opacity-50 group-hover:opacity-100 text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition-all cursor-pointer mt-1"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Languages Editor */}
            {activeSection === 'languages' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      languages: [
                        ...prev.languages,
                        { id: `lang-${Date.now()}`, language: '', proficiency: 'Full Professional' }
                      ]
                    }));
                  }}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Language</span>
                </button>

                {resume.languages.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-slate-50/50">
                    <Globe size={32} className="mx-auto text-indigo-300" />
                    <p className="text-xs font-semibold text-slate-700">No languages added yet</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Add spoken and written languages along with your fluency level.
                    </p>
                  </div>
                ) : (
                  resume.languages.map((lang, idx) => (
                    <div key={lang.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Language (e.g. English, French, Spanish)"
                        value={lang.language}
                        onChange={e => {
                          const val = e.target.value;
                          updateResume(p => {
                            const c = [...p.languages];
                            c[idx].language = val;
                            return { ...p, languages: c };
                          });
                        }}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                      />
                      <select
                        value={lang.proficiency}
                        onChange={e => {
                          const val = e.target.value;
                          updateResume(p => {
                            const c = [...p.languages];
                            c[idx].proficiency = val;
                            return { ...p, languages: c };
                          });
                        }}
                        className="w-44 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                      >
                        <option value="Native">Native / Bilingual</option>
                        <option value="Fluent">Fluent</option>
                        <option value="Full Professional">Full Professional</option>
                        <option value="Professional Working">Professional Working</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Elementary">Elementary</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => updateResume(p => ({ ...p, languages: p.languages.filter((_, i) => i !== idx) }))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        title="Delete language"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Key Achievements Editor */}
            {activeSection === 'achievements' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      achievements: [
                        ...prev.achievements,
                        { id: `ach-${Date.now()}`, title: '', date: '', description: '' }
                      ]
                    }));
                  }}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Achievement</span>
                </button>

                {resume.achievements.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-slate-50/50">
                    <Trophy size={32} className="mx-auto text-indigo-300" />
                    <p className="text-xs font-semibold text-slate-700">No achievements added yet</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Add honors, awards, hackathon victories, patents, or notable business milestones.
                    </p>
                  </div>
                ) : (
                  resume.achievements.map((ach, idx) => (
                    <div key={ach.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-700">
                          {ach.title || `Achievement #${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateResume(p => ({ ...p, achievements: p.achievements.filter((_, i) => i !== idx) }))}
                          className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Award / Honor Title</label>
                          <input
                            type="text"
                            placeholder="e.g. 1st Place - FinTech Hackathon"
                            value={ach.title}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.achievements];
                                c[idx].title = val;
                                return { ...p, achievements: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Date / Year</label>
                          <input
                            type="text"
                            placeholder="e.g. 2024"
                            value={ach.date}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.achievements];
                                c[idx].date = val;
                                return { ...p, achievements: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Details & Impact</label>
                        <textarea
                          rows={2}
                          value={ach.description}
                          onChange={e => {
                            const val = e.target.value;
                            updateResume(p => {
                              const c = [...p.achievements];
                              c[idx].description = val;
                              return { ...p, achievements: c };
                            });
                          }}
                          placeholder="Selected out of 300+ submissions for novel architecture..."
                          className="w-full p-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* References Editor */}
            {activeSection === 'references' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    updateResume(prev => ({
                      ...prev,
                      references: [
                        ...prev.references,
                        { id: `ref-${Date.now()}`, name: '', jobTitle: '', company: '', email: '', phone: '' }
                      ]
                    }));
                  }}
                  className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Add Reference</span>
                </button>

                {resume.references.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-slate-50/50">
                    <Users size={32} className="mx-auto text-indigo-300" />
                    <p className="text-xs font-semibold text-slate-700">No references added yet</p>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Add former managers, senior architects, or colleagues who can recommend your work.
                    </p>
                  </div>
                ) : (
                  resume.references.map((ref, idx) => (
                    <div key={ref.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-700">
                          {ref.name || `Reference #${idx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateResume(p => ({ ...p, references: p.references.filter((_, i) => i !== idx) }))}
                          className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Full Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Jane Smith"
                            value={ref.name}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.references];
                                c[idx].name = val;
                                return { ...p, references: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Role & Company</label>
                          <input
                            type="text"
                            placeholder="Director of Engineering, Tech Corp"
                            value={`${ref.jobTitle}${ref.company ? ` - ${ref.company}` : ''}`}
                            onChange={e => {
                              const [jt, comp] = e.target.value.split('-').map(s => s.trim());
                              updateResume(p => {
                                const c = [...p.references];
                                c[idx].jobTitle = jt || '';
                                c[idx].company = comp || '';
                                return { ...p, references: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Email</label>
                          <input
                            type="email"
                            placeholder="jane.smith@company.com"
                            value={ref.email}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.references];
                                c[idx].email = val;
                                return { ...p, references: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Phone (optional)</label>
                          <input
                            type="text"
                            placeholder="+1 (555) 000-0000"
                            value={ref.phone}
                            onChange={e => {
                              const val = e.target.value;
                              updateResume(p => {
                                const c = [...p.references];
                                c[idx].phone = val;
                                return { ...p, references: c };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Interests Editor */}
            {activeSection === 'interests' && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Personal Interests & Hobbies
                </label>
                <textarea
                  rows={4}
                  value={resume.interests}
                  onChange={e => updateResume(prev => ({ ...prev, interests: e.target.value }))}
                  placeholder="e.g. Open Source, Cloud Architecture, Competitive Chess, Marathon Running, Photography"
                  className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 leading-relaxed"
                />
                <p className="text-[11px] text-slate-400">
                  Briefly list interests or volunteer passions outside of work.
                </p>
              </div>
            )}

            {storedAts.scoreStatus === 'confirmed' && currentSectionIssues.length > 0 && (
              <div className="mt-8 pt-5 border-t border-slate-200">
                <div className="p-4 rounded-xl border border-sky-100 bg-sky-50/50 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-[#0284c7]" />
                    <h4 className="text-xs font-bold text-slate-800 tracking-tight">
                      Suggestions for {SECTION_CONFIG[activeSection]?.label || activeSection}
                    </h4>
                  </div>
                  <div className="space-y-1.5">
                    {currentSectionIssues.map((issue, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-white rounded-lg border border-slate-200/80 shadow-2xs flex items-start gap-2 text-xs text-slate-700 leading-relaxed"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0284c7] mt-1.5 shrink-0" />
                        <span className="flex-1 min-w-0">{formatFriendlyAtsIssue(issue)}</span>
                      </div>
                    ))}
                  </div>
                  {rewriteSectionFor(activeSection) && (
                    <AtsRewritePanel
                      key={activeSection}
                      resumeId={resume.id}
                      resume={resume}
                      section={rewriteSectionFor(activeSection)!}
                      issues={currentSectionIssues}
                      jobDescription={jobDescriptionInput}
                      onReplace={(rewrite) => handleReplaceRewrite(rewriteSectionFor(activeSection)!, rewrite)}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 p-3 px-4 bg-white border-t border-slate-200 flex items-center justify-end">
            <button
              type="button"
              onClick={handleNextSection}
              className={`px-4 py-1.5 text-xs font-bold text-white rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors ${
                sectionNav.next
                  ? 'bg-[#0284C7] hover:bg-[#0369a1]'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <span>{sectionNav.next ? `Next: ${sectionNav.nextTitle}` : 'Verify Resume'}</span>
              {sectionNav.next ? <ChevronRight size={14} /> : <CheckCircle2 size={14} />}
            </button>
          </div>
        </div>
        {/* DRAGGABLE SPLITTER / RESIZER (Adjust Editor vs Preview Width) */}
        <div
          onMouseDown={handleSplitterMouseDown}
          className={`relative z-20 w-2.5 -mx-1 flex items-center justify-center cursor-col-resize select-none group transition-colors shrink-0 no-print ${isDraggingSplitter ? 'bg-indigo-500/10' : 'hover:bg-indigo-500/10'
            }`}
          title="Drag left or right to adjust Editor vs Preview width"
        >
          {/* Vertical dividing line */}
          <div className={`w-[1px] h-full transition-colors ${isDraggingSplitter ? 'bg-indigo-500' : 'bg-slate-200 group-hover:bg-indigo-400'
            }`} />

          {/* Slim, Minimal Grab Notch */}
          <div className={`absolute top-1/2 -translate-y-1/2 w-1 h-7 rounded-full transition-all ${isDraggingSplitter
            ? 'bg-indigo-600 scale-y-110 shadow-sm'
            : 'bg-slate-300 group-hover:bg-indigo-500 group-hover:scale-y-110'
            }`} />

          {/* Width Tooltip during drag */}
          {isDraggingSplitter && (
            <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-slate-900/90 backdrop-blur-xs text-white text-[10px] font-mono px-2 py-0.5 rounded shadow-sm whitespace-nowrap pointer-events-none">
              {Math.round(editorWidth)}px
            </div>
          )}
        </div>

        {/* Right Column: Docs-style stacked A4 pages */}
        <div className="flex-1 relative overflow-hidden flex flex-col h-full bg-slate-200/70">
          {/* Zoom + page indicator */}
          <div className="absolute top-4 right-6 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-1 flex items-center gap-1 shadow-md text-xs no-print">
            <button
              type="button"
              onClick={() => setPreviewScale(prev => Math.max(0.4, prev - 0.08))}
              className="px-2 py-0.5 text-slate-600 hover:text-slate-900 font-bold"
            >
              -
            </button>
            <span className="font-mono text-[11px] text-slate-700 px-1">
              {Math.round(previewScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setPreviewScale(prev => Math.min(1.1, prev + 0.08))}
              className="px-2 py-0.5 text-slate-600 hover:text-slate-900 font-bold"
            >
              +
            </button>
            <span className="mx-1 h-3 w-px bg-slate-200" />
            <span className="font-mono text-[11px] text-slate-600 px-1.5 whitespace-nowrap">
              Page {Math.min(previewCurrentPage, previewPageCount)} of {previewPageCount}
            </span>
          </div>

          <div
            ref={previewScrollRef}
            className="flex-1 p-6 overflow-auto flex items-start justify-center"
            onScroll={(event) => {
              if (previewPageCount <= 1) {
                setPreviewCurrentPage(1);
                return;
              }
              const scaledPage = (A4_HEIGHT_PX + A4_PAGE_GAP_PX) * previewScale;
              const page = Math.min(
                previewPageCount,
                Math.max(1, Math.floor(event.currentTarget.scrollTop / Math.max(scaledPage, 1)) + 1)
              );
              setPreviewCurrentPage(page);
            }}
          >

          {/* Vector PDF preview (same bytes as Download) */}
          <div
            id="resume-printable-area"
            onMouseDown={handleResumeMouseDown}
            style={{
              width: `${A4_WIDTH_PX}px`,
              transform: `scale(${previewScale})`,
              transformOrigin: 'top center',
            }}
            className={`transition-transform duration-150 shrink-0 print:border-none print:shadow-none print:rounded-none print:m-0 print:w-full print:min-h-0 print:h-auto print:static print:p-0 print:transform-none select-none cursor-grab active:cursor-grabbing ${
              isPanning ? '!cursor-grabbing' : ''
            }`}
          >
            {isPreviewRendering && previewPages.length === 0 ? (
              <div
                className="bg-white shadow-2xl rounded-sm border border-slate-300 flex items-center justify-center gap-2 text-slate-500 text-sm"
                style={{ width: `${A4_WIDTH_PX}px`, height: `${A4_HEIGHT_PX}px` }}
              >
                <Loader2 size={18} className="animate-spin" />
                Rendering PDF preview…
              </div>
            ) : null}

            {previewError && previewPages.length === 0 ? (
              <div
                className="bg-white shadow-2xl rounded-sm border border-rose-200 flex items-center justify-center p-8 text-center text-sm text-rose-700"
                style={{ width: `${A4_WIDTH_PX}px`, height: `${A4_HEIGHT_PX}px` }}
              >
                {previewError}
              </div>
            ) : null}

            {previewPages.map((page, pageIndex) => (
              <div
                key={`pdf-page-${page.pageNumber}`}
                className="resume-preview-page bg-white shadow-2xl rounded-sm border border-slate-300 relative overflow-hidden select-none cursor-grab active:cursor-grabbing"
                style={{
                  width: `${A4_WIDTH_PX}px`,
                  height: `${A4_HEIGHT_PX}px`,
                  marginBottom: pageIndex < previewPages.length - 1 ? A4_PAGE_GAP_PX : 0,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={page.dataUrl}
                  alt={`Resume page ${page.pageNumber}`}
                  width={A4_WIDTH_PX}
                  height={A4_HEIGHT_PX}
                  className="block w-full h-full object-contain bg-white pointer-events-none select-none"
                  draggable={false}
                />
              </div>
            ))}

            {isPreviewRendering && previewPages.length > 0 ? (
              <div className="absolute top-4 left-4 z-10 bg-white/90 border border-slate-200 rounded-lg px-2 py-1 text-[11px] text-slate-600 flex items-center gap-1.5 shadow-sm no-print">
                <Loader2 size={12} className="animate-spin" />
                Updating…
              </div>
            ) : null}
          </div>
        </div>
      </div>

        {/* CUSTOMIZE DRAWER */}
        {activeDrawer === 'customize' && (
          <div className="absolute top-0 right-0 bottom-0 w-96 max-w-full bg-white border-l border-slate-200 shadow-2xl z-30 p-5 overflow-y-auto space-y-5 animate-in slide-in-from-right duration-150 no-print">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Palette size={16} className="text-indigo-600" />
                <h3 className="font-bold text-sm text-slate-900">Customize Theme</h3>
              </div>
              <button
                onClick={() => setActiveDrawer('none')}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Typography */}
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">Typography Font</label>
              <FontPicker
                value={resume.theme.fontFamily}
                onChange={val => {
                  updateResume(p => ({ ...p, theme: { ...p.theme, fontFamily: val } }));
                }}
              />

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Font Size</span>
                  <span className="font-mono">{resume.theme.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={11}
                  max={18}
                  step={1}
                  value={resume.theme.fontSize}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateResume(p => ({ ...p, theme: { ...p.theme, fontSize: val } }));
                  }}
                  className="w-full cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Line Height</span>
                  <span className="font-mono">{resume.theme.lineHeight}</span>
                </div>
                <input
                  type="range"
                  min={1.2}
                  max={1.8}
                  step={0.05}
                  value={resume.theme.lineHeight}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateResume(p => ({ ...p, theme: { ...p.theme, lineHeight: val } }));
                  }}
                  className="w-full cursor-pointer"
                />
              </div>
            </div>

            {/* Primary Color Palette Picker (Searchable, HEX & RGB) */}
            <div className="pt-2 border-t border-slate-100">
              <ColorPalettePicker
                value={resume.theme.primaryColor}
                onChange={val => {
                  updateResume(p => ({ ...p, theme: { ...p.theme, primaryColor: val } }));
                }}
              />
            </div>

            {/* Spacing & Margins */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Section Spacing</span>
                  <span className="font-mono">{resume.theme.sectionSpacing}px</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={28}
                  value={resume.theme.sectionSpacing}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateResume(p => ({ ...p, theme: { ...p.theme, sectionSpacing: val } }));
                  }}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Page Margin</span>
                  <span className="font-mono">{resume.theme.margin}px</span>
                </div>
                <input
                  type="range"
                  min={24}
                  max={64}
                  value={resume.theme.margin}
                  onChange={e => {
                    const val = Number(e.target.value);
                    updateResume(p => ({ ...p, theme: { ...p.theme, margin: val } }));
                  }}
                  className="w-full"
                />
              </div>

              {/* Column Width Ratio for 2-column templates */}
              {['adobe-express', 'venngage', 'resume-genius', 'creative-market', 'reactive-resume', 'livecareer-compact', 'modern', 'creative', 'aqua-header', 'blush-sidebar'].includes(resume.templateId) && (
                <div className="space-y-1 pt-2 border-t border-slate-100">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-700">Sidebar Column Width</span>
                    <span className="font-mono text-indigo-600 font-bold">
                      {resume.theme.sidebarWidth || (['modern', 'blush-sidebar'].includes(resume.templateId) ? 34 : 32)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={48}
                    value={resume.theme.sidebarWidth || (['modern', 'blush-sidebar'].includes(resume.templateId) ? 34 : 32)}
                    onChange={e => {
                      const val = Number(e.target.value);
                      updateResume(p => ({ ...p, theme: { ...p.theme, sidebarWidth: val } }));
                    }}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                  <span className="text-[10px] text-slate-400 block">
                    You can also drag the column divider line directly on the resume canvas!
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TEMPLATE PICKER MODAL */}
        {activeDrawer === 'templates' && (
          <div className="absolute top-0 right-0 bottom-0 w-96 max-w-full bg-white border-l border-slate-200 shadow-2xl z-30 p-5 overflow-y-auto space-y-4 animate-in slide-in-from-right duration-150 no-print">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Choose Template</h3>
                <p className="text-[10px] text-slate-500">Single-column designs guarantee 100% ATS parser fidelity</p>
              </div>
              <button
                onClick={() => setActiveDrawer('none')}
                className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
              <button
                type="button"
                onClick={() => setTemplateFilter('all')}
                className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${templateFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                All ({TEMPLATES.length})
              </button>
              <button
                type="button"
                onClick={() => setTemplateFilter('ats')}
                className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${templateFilter === 'ats'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  }`}
              >
                ✓ 100% ATS Proof
              </button>
              <button
                type="button"
                onClick={() => setTemplateFilter('two-column')}
                className={`text-[10px] px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${templateFilter === 'two-column'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100'
                  }`}
              >
                Creative / Two-Column
              </button>
            </div>

            <div className="space-y-3">
              {TEMPLATES.filter(t => {
                if (templateFilter === 'ats') {
                  return t.category === 'ATS-Friendly' || t.layout === 'Single-column';
                }
                if (templateFilter === 'two-column') {
                  return t.layout.includes('Two-column');
                }
                return true;
              }).map(t => {
                const isAts = t.category === 'ATS-Friendly' || t.layout === 'Single-column';
                return (
                  <div
                    key={t.id}
                    onClick={() => {
                      apiApplyTemplate(resume.id, t.id).then((result) => {
                        if (!result.success) {
                          setSaveStatus('error');
                          setSaveError(result.error || 'The template was not applied.');
                          return;
                        }
                        setResume((current) => current ? { ...current, templateId: t.id } : current);
                      });
                      setActiveDrawer('none');
                      addNotification('Template Changed', `Switched to "${t.name}".`, 'info');
                    }}
                    className={`p-3.5 rounded-xl border text-xs cursor-pointer transition-all ${resume.templateId === t.id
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
        )}
      </div>
    </div>
  );
};
