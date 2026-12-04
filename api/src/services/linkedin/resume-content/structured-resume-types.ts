export interface SourceEvidence {
  sourceText: string;
  pageNumber?: number;
  section?: string;
  confidence: number; // 0-100
}

export interface SocialLink {
  platform: string; // 'LinkedIn' | 'GitHub' | 'Portfolio' | 'Twitter' | 'Other'
  url: string;
}

export interface PersonalInfo {
  name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  links: SocialLink[];
  evidence?: SourceEvidence;
}

export interface WorkExperienceItem {
  company: string;
  role: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  location: string | null;
  highlights: string[];
  evidence: SourceEvidence;
}

export interface EducationItem {
  institution: string;
  degree: string | null;
  fieldOfStudy: string | null;
  startDate: string | null;
  endDate: string | null;
  gpa: string | null;
  evidence: SourceEvidence;
}

export interface CategorizedSkills {
  languages: string[];
  frontend: string[];
  backendAndDatabases: string[];
  cloudAndDevOps: string[];
  toolsAndPlatforms: string[];
  softSkills: string[];
  domainSpecialties: string[];
}

export interface SkillsData {
  categorized: CategorizedSkills;
  all: string[];
  evidence: Record<string, SourceEvidence>;
}

export interface ProjectItem {
  name: string;
  description: string | null;
  technologies: string[];
  link: string | null;
  evidence: SourceEvidence;
}

export interface CertificationItem {
  name: string;
  issuer: string | null;
  date: string | null;
  evidence: SourceEvidence;
}

export interface AchievementItem {
  title: string;
  description: string | null;
  evidence: SourceEvidence;
}

export interface StructuredResumeData {
  personalInfo: PersonalInfo;
  summary: string | null;
  experience: WorkExperienceItem[];
  education: EducationItem[];
  skills: SkillsData;
  projects: ProjectItem[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  warnings: string[];
  confidenceScore: number;
  schemaVersion: string;
}

export interface SectionSegment {
  name: string;
  titleRaw: string;
  startLine: number;
  endLine: number;
  lines: string[];
  rawText: string;
  pageNumber: number;
}

