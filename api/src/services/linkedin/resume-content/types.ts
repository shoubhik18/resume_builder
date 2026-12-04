export interface HeadlineVariant {
  title: string;
  type: "Role & Specialization" | "Value & Impact" | "Domain & Tech Keywords" | "Executive / Creative";
  rationale: string;
  characterCount: number;
}

export interface HeadlineOptimizationResult {
  score: number; // 0 - 100
  strengths: string[];
  issues: string[];
  keywordRationale: string;
  variants: HeadlineVariant[];
}

export interface AboutOptimizationResult {
  score: number; // 0 - 100
  strengths: string[];
  weaknesses: string[];
  conciseVariant: string; // 150-200 words
  detailedVariant: string; // 300-400 words
  missingInformationQuestions: string[];
}

export interface SkillCategoryGroup {
  category: string;
  skills: string[];
}

export interface SkillsOptimizationResult {
  verifiedSkills: SkillCategoryGroup[];
  suggestedSkillsToConsider: string[];
  normalizedAliases: Array<{ original: string; normalized: string }>;
  relevanceExplanation: string;
  duplicateWarnings: string[];
}

export interface OptimizedExperienceBullet {
  original?: string;
  improved: string;
  actionVerb: string;
  evidenceRef?: string;
}

export interface OptimizedExperienceItem {
  company: string;
  role: string;
  dates: string;
  analysis: string;
  improvedBullets: OptimizedExperienceBullet[];
  missingMetricQuestions: string[];
}

export interface ExperienceOptimizationResult {
  roles: OptimizedExperienceItem[];
}

export interface OptimizedProjectItem {
  name: string;
  problem: string;
  solution: string;
  contribution: string;
  technologies: string[];
  recommendedKeywords: string[];
  missingDetailsQuestions: string[];
}

export interface ProjectOptimizationResult {
  projects: OptimizedProjectItem[];
}

export interface OptimizedCertificationItem {
  name: string;
  issuer: string | null;
  date: string | null;
  credentialUrlPlaceholder?: string;
}

export interface CertificationOptimizationResult {
  earnedCertifications: OptimizedCertificationItem[];
  missingFieldAlerts: string[];
  suggestedFutureCertifications: Array<{ name: string; reason: string }>;
}

export interface OptimizedEducationItem {
  degree: string;
  institution: string;
  dates: string | null;
  improvedDescription: string | null;
  gpa: string | null;
  missingDetailsQuestions: string[];
}

export interface EducationOptimizationResult {
  education: OptimizedEducationItem[];
}

export interface FullLinkedInOptimization {
  targetRole: string;
  overallScore: number;
  headline: HeadlineOptimizationResult;
  about: AboutOptimizationResult;
  skills: SkillsOptimizationResult;
  experience: ExperienceOptimizationResult;
  projects: ProjectOptimizationResult;
  certifications: CertificationOptimizationResult;
  education: EducationOptimizationResult;
  model: string;
}

