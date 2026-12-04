/**
 * Core type definitions for ResumeEnhance
 * Preserves the canonical API schema, Builder schema, and recommendation models.
 */

export type AppRole = 'USER' | 'RECRUITER' | 'ADMIN';

export interface CurrentUserProfile {
  id: string;
  clerkUserId: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
  role: AppRole;
}

export type SkillCategory =
  | 'languages'
  | 'frontend'
  | 'backend'
  | 'database'
  | 'cloud'
  | 'devops'
  | 'testing'
  | 'ai'
  | 'operatingSystems'
  | 'mobile'
  | 'tools'
  | 'softSkills'
  | 'miscellaneous';

export interface CanonicalResume {
  personal: {
    fullName: string;
    firstName: string;
    lastName: string;
    jobTitle?: string;
    email?: string;
    phone?: string;
    location?: { city?: string; state?: string; country?: string };
    linkedIn?: string;
    github?: string;
    portfolio?: string;
    website?: string;
    leetcode?: string;
    hackerrank?: string;
    codeforces?: string;
    codechef?: string;
    stackoverflow?: string;
  };
  summary: string;
  skills: {
    languages: string[];
    frontend: string[];
    backend: string[];
    database: string[];
    cloud: string[];
    devops: string[];
    testing: string[];
    ai: string[];
    operatingSystems: string[];
    mobile: string[];
    tools: string[];
    softSkills: string[];
    miscellaneous: string[];
  };
  experience: Array<{
    id?: string;
    company: string;
    jobTitle: string;
    employmentType: 'Full-time' | 'Part-time' | 'Internship' | 'Contract' | 'Freelance' | 'Temporary' | 'Apprenticeship' | 'Volunteer' | 'Self-employed' | 'Other';
    location?: { city?: string; state?: string; country?: string };
    startDate: string;
    endDate?: string;
    isCurrent: boolean;
    description: string;
    responsibilities: string[];
    achievements: string[];
    technologies: string[];
    domain: string[];
  }>;
  education: Array<{
    id?: string;
    institution: string;
    degree: string;
    fieldOfStudy?: string;
    educationLevel: 'High School' | 'Diploma' | 'Associate' | 'Bachelor' | 'Master' | 'Doctorate' | 'Certification' | 'Other';
    startDate?: string;
    endDate?: string;
    isCurrentlyStudying: boolean;
    grade?: { value?: string; type?: 'CGPA' | 'Percentage' | 'GPA' | 'Grade' | 'Other'; maxValue?: number };
    location?: { city?: string; state?: string; country?: string };
    achievements: string[];
    coursework: string[];
  }>;
  projects: Array<{
    id?: string;
    title: string;
    description: string;
    role?: string;
    organization?: string;
    startDate?: string;
    endDate?: string;
    isOngoing: boolean;
    technologies: string[];
    domain: string[];
    responsibilities: string[];
    achievements: string[];
    githubUrl?: string;
    liveUrl?: string;
    demoUrl?: string;
  }>;
  certifications: Array<{
    id?: string;
    name: string;
    issuingOrganization: string;
    issueDate?: string;
    expiryDate?: string;
    credentialId?: string;
    credentialUrl?: string;
    skills: string[];
  }>;
  achievements: Array<{
    id?: string;
    title: string;
    description?: string;
    date?: string;
    organization?: string;
  }>;
  languages: Array<{
    id?: string;
    language: string;
    proficiency: 'Native' | 'Fluent' | 'Professional' | 'Intermediate' | 'Basic';
  }>;
  customSections?: BuilderCustomSection[];
  metadata: {
    parserVersion: string;
    extractedAt: string;
    sourceFileName?: string;
    extractionStatus?: 'complete' | 'partial' | 'empty' | 'suspiciously_short';
    needsReview?: boolean;
    warnings?: string[];
    scoreStatus?: string | null;
    recommendedExperienceLevel?: string | null;
    recommendedExperienceYears?: number | null;
    datesMissing?: boolean;
  };
}

export type SectionKey =
  | 'personal'
  | 'summary'
  | 'experience'
  | 'education'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'languages'
  | 'achievements'
  | 'interests'
  | 'references'
  | (string & {});

export interface BuilderCustomSection {
  id: string;
  title: string;
  content?: string;
  items?: string[];
}

export interface ResumeTheme {
  fontFamily: string;
  fontSize: number; // 9 - 20 px
  lineHeight: number; // 1.2 - 1.8
  primaryColor: string; // Hex color
  sectionSpacing: number; // 8 - 28 px
  margin: number; // 24 - 64 px
  sidebarWidth?: number; // 20 - 50 percentage for two-column templates
}

export interface BuilderSkillGroup {
  id: string;
  name: string;
  skills: string[];
}

export interface BuilderResume {
  id: string;
  atsScore?: number | null;
  experienceLevel?: 'fresher' | 'entry' | 'experienced' | 'senior' | null;
  recommendedExperienceLevel?: 'fresher' | 'entry' | 'experienced' | 'senior' | null;
  recommendedExperienceYears?: number | null;
  scoreStatus?: 'awaiting_confirmation' | 'confirmed' | null;
  aiEvaluation?: 'available' | 'unavailable' | null;
  previousConfirmedScore?: number | null;
  previousExperienceLevel?: 'fresher' | 'entry' | 'experienced' | 'senior' | null;
  title: string;
  templateId: string;
  createdAt: number;
  updatedAt: number;
  sourceType?: 'built' | 'uploaded';
  theme: ResumeTheme;
  sectionOrder: SectionKey[];
  hiddenSections: SectionKey[];
  sectionTitles?: Partial<Record<SectionKey, string>>;
  customSections?: BuilderCustomSection[];
  personal: {
    fullName: string;
    jobTitle: string;
    email: string;
    phone: string;
    location: string;
    website: string;
    linkedin: string;
    github: string;
    photoUrl?: string;
  };
  summary: string;
  experience: Array<{
    id: string;
    jobTitle: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    employmentType?: string;
    description: string;
    bullets: string[];
  }>;
  education: Array<{
    id: string;
    institution: string;
    degree: string;
    fieldOfStudy: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    details: string;
  }>;
  projects: Array<{
    id: string;
    title: string;
    role: string;
    link: string;
    startDate: string;
    endDate: string;
    isOngoing: boolean;
    description: string;
    bullets?: string[];
    technologies: string[];
    organization?: string;
  }>;
  skills: BuilderSkillGroup[];
  certifications: Array<{
    id: string;
    name: string;
    issuer: string;
    date: string;
    link: string;
  }>;
  languages: Array<{
    id: string;
    language: string;
    proficiency: string;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    date: string;
    description: string;
  }>;
  interests: string;
  references: Array<{
    id: string;
    name: string;
    jobTitle: string;
    company: string;
    email: string;
    phone: string;
  }>;
}

export interface TemplateMeta {
  id: string;
  name: string;
  category: 'Professional' | 'Creative' | 'Minimal' | 'Executive' | 'ATS-Friendly' | string;
  layout: 'Single-column' | 'Two-column (left sidebar)' | 'Two-column (right sidebar)' | string;
  badge?: string;
  bestFor?: string;
  notes?: string;
  atsRisk?: string;
  description: string;
  industries: string[];
  sections: string[];
  features: string[];
}

export interface ATSCheck {
  key: string;
  label: string;
  passed: boolean;
  weight: number;
  detail: string;
}

export interface ATSResult {
  score: number; // 0 - 100
  checks: ATSCheck[];
  totalWords: number;
  keywordHits: string[];
  keywordMisses: string[];
  missingSections: SectionKey[];
  filledSections: SectionKey[];
  suggestions: string[];
}

export interface RecommendationJob {
  id: string;
  jobId?: string;
  title: string;
  jobTitle?: string;
  company: string;
  companyName?: string;
  matchScore: number; // treated as 0-100 percentage
  score?: number;
  matchPercentage?: number;
  location?: string;
  jobType?: string;
  employmentType?: string;
  workMode?: 'On-site' | 'Remote' | 'Hybrid';
  summary?: string;
  shortSummary?: string;
  jobSummary?: string;
  url?: string;
  jobUrl?: string;
  originalJobUrl?: string;
  matchedSkills?: string[];
  missingSkills?: string[];
  matchReasons?: string[];
  compensation?: string;
  postedDate?: string;
  saved?: boolean;
  publisher?: string;
  platform?: string;
  /** How a scraped-job recommendation was scored. Absent on pasted job-description matches. */
  breakdown?: RecommendationBreakdown;
}

export type JobIngestionStatus = 'ok' | 'no_keys' | 'no_results' | 'rate_limited';

export interface RecommendationBreakdown {
  /** skills_matched: shares at least one skill; skills_unknown: job lists no skills; no_skill_match: shares none. */
  band: 'skills_matched' | 'skills_unknown' | 'no_skill_match';
  /** Share of the job's technical skills the resume has, 0-1. */
  skillCoverage: number;
  /** Semantic similarity of the resume to the job, 0-1. */
  semanticFit: number;
  /** Number of technical skills the job lists. */
  requiredSkills: number;
}

export interface JobListItem {
  id: string;
  title: string;
  company: string;
  location?: string;
  employmentType?: string;
  workMode?: string;
  jobLevel?: string;
  summary?: string;
  url?: string;
  /** The site the job was scraped from. */
  platform?: string;
  compensation?: string;
  /** ISO timestamp of when the job was scraped. */
  postedDate?: string;
  skills: string[];
}

export interface JobListPage {
  jobs: JobListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface JobDetail {
  id?: string;
  job?: {
    title?: string | null;
    department?: string | null;
    employmentType?: string | null;
    workMode?: string | null;
    jobLevel?: string | null;
    jobFunction?: string | null;
    /** Short display summary. */
    summary?: string | null;
    /** Full "about the job" text. */
    description?: string | null;
  };
  company?: {
    name?: string | null;
    website?: string | null;
    industry?: string | null;
    size?: string | null;
    description?: string | null;
  };
  location?: {
    city?: string | null;
    state?: string | null;
    country?: string | null;
    relocation?: boolean | null;
    visaSponsorship?: boolean | null;
    /** Further locations the job is offered in, after the primary one. */
    additional?: Array<{ city?: string | null; state?: string | null; country?: string | null }>;
  };
  requirements?: {
    minimumEducation?: string | null;
    preferredEducation?: string | null;
    minimumExperienceYears?: number | null;
    preferredExperienceYears?: number | null;
    requiredExperience?: string[];
    preferredExperience?: string[];
    certifications?: string[];
    languages?: string[];
    domainKnowledge?: string[];
  };
  skills?: Record<string, string[]>;
  responsibilities?: {
    primary?: string[];
    secondary?: string[];
    leadership?: string[];
    communication?: string[];
    other?: string[];
  };
  compensation?: {
    currency?: string;
    minimumSalary?: number | string;
    maximumSalary?: number | string;
    salaryPeriod?: string;
    bonus?: string | null;
    equity?: string | null;
  };
  benefits?: {
    benefits?: string[];
  };
  jobUrl?: string;
  createdAt?: string;
}

export interface AdminOverview {
  totalJobs: number;
  pendingJobs: number;
  completedJobs: number;
  failedJobs: number;
}

export interface AdminSource {
  source: string;
  count: number;
  /** Raw jobs from this source per pipeline status (queued and processing are still pending). */
  pending?: number;
  queued?: number;
  processing?: number;
  completed?: number;
  failed?: number;
}

export interface AdminRecentJob {
  id: string;
  jobTitle: string;
  companyName: string;
  platform: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED';
  scrapedAt: string;
}

export interface AdminUserItem {
  id: string;
  fullName: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  resumeCount: number;
}

export interface AdminUserDetail {
  id: string;
  fullName: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  resumes: {
    id: string;
    name: string;
    template: string;
    atsScore: number | null;
    createdAt: string;
    updatedAt: string;
  }[];
}
