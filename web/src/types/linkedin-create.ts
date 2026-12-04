/** Typed shapes for resume LinkedIn optimization studio (matches API payload). */

export type CreateActiveSection =
  | 'headline'
  | 'about'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'certifications'
  | 'education';

export interface HeadlineVariant {
  type?: string;
  title?: string;
  text?: string;
  characterCount?: number;
  rationale?: string;
}

export interface HeadlineSection {
  variants?: HeadlineVariant[];
  keywordRationale?: string;
}

export interface AboutSection {
  conciseVariant?: string;
  detailedVariant?: string;
  missingInformationQuestions?: string[];
}

export interface SkillsSection {
  verifiedSkills?: Array<string | { skills?: string[] }>;
  suggestedSkillsToConsider?: string[];
}

export interface ExperienceBullet {
  actionVerb?: string;
  improved?: string;
  original?: string;
}

export interface ExperienceRole {
  role?: string;
  company?: string;
  dates?: string;
  improvedBullets?: ExperienceBullet[];
  missingMetricQuestions?: string[];
}

export interface ExperienceSection {
  roles?: ExperienceRole[];
}

export interface ProjectItem {
  name?: string;
  problem?: string;
  solution?: string;
  contribution?: string;
  technologies?: string[];
}

export interface ProjectsSection {
  projects?: ProjectItem[];
}

export interface EarnedCertification {
  name?: string;
  issuer?: string;
  date?: string;
}

export interface SuggestedCertification {
  name?: string;
  reason?: string;
}

export interface CertificationsSection {
  earnedCertifications?: EarnedCertification[];
  suggestedFutureCertifications?: SuggestedCertification[];
}

export interface EducationEntry {
  degree?: string;
  institution?: string;
  dates?: string;
  improvedDescription?: string;
}

export interface EducationSection {
  education?: EducationEntry[];
}

export interface LinkedInCreateOptimization {
  targetRole?: string;
  overallScore?: number;
  headline?: HeadlineSection;
  about?: AboutSection;
  skills?: SkillsSection;
  experience?: ExperienceSection;
  projects?: ProjectsSection;
  certifications?: CertificationsSection;
  education?: EducationSection;
  model?: string;
}