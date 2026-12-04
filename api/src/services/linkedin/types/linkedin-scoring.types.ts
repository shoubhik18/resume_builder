import { ScoreCategory } from '../config/scoring-constants';

export type AvailabilityStatus =
  | 'PRESENT'
  | 'CONFIRMED_EMPTY'
  | 'NOT_RETURNED'
  | 'UNKNOWN'
  | 'NOT_APPLICABLE';

export interface CriterionEvidence {
  sourcePath: string;
  quote: string;
}

export interface CriterionResult {
  criterionId: string;
  criterionName: string;
  criterionWeight: number; // percentage within the section
  score: number; // 0 - 100
  weightedScore: number; // score * (weight / 100)
  evaluationSource: 'RULE_BASED' | 'LLM' | 'HYBRID';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  rationale: string;
  evidence: CriterionEvidence[];
  availability: AvailabilityStatus;
}

export interface RecommendationItem {
  recommendationId: string;
  section: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  issue: string;
  reason: string;
  suggestedAction: string;
  evidence: CriterionEvidence[];
  proposedContent?: string;
  requiresUserConfirmation: boolean;
}

export interface SectionEvaluationResult {
  sectionId: string;
  sectionName: string;
  weight: number; // percentage of overall profile
  sectionScore: number; // 0 - 100
  weightedContribution: number; // sectionScore * (weight / 100)
  availability: AvailabilityStatus;
  coverageScore: number; // 0 - 100
  status: ScoreCategory;
  criteria: CriterionResult[];
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  recommendations: RecommendationItem[];
}

export interface NormalizedExperience {
  title: string;
  companyName: string;
  companyUrl?: string;
  companyImage?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  employmentType?: string;
  description?: string;
}

export interface NormalizedEducation {
  schoolName: string;
  degree?: string;
  fieldOfStudy?: string;
  startDate?: string;
  endDate?: string;
  logo?: string;
  description?: string;
}

export interface NormalizedProject {
  title: string;
  subtitle?: string;
  description?: string;
  url?: string;
  startDate?: string;
  endDate?: string;
  contributors?: Array<{ name: string; url?: string; headline?: string }>;
}

export interface NormalizedCertification {
  name: string;
  issuer: string;
  issuedDate?: string;
  expirationDate?: string;
  credentialId?: string;
  credentialUrl?: string;
  issuerLogo?: string;
}

export interface NormalizedProfile {
  profileUrl: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  headline?: string;
  about?: string;
  location?: string;
  country?: string;
  industry?: string;
  followersCount?: number;
  connectionsCount?: number;
  profilePictureUrl?: string;
  backgroundPicture?: string;
  experiences: NormalizedExperience[];
  educations: NormalizedEducation[];
  skills: string[];
  projects: NormalizedProject[];
  certifications: NormalizedCertification[];
  publications: Array<{ title: string; publisher?: string; date?: string; url?: string; description?: string }>;
  languages: string[];
  volunteering: Array<{ role: string; organization?: string; description?: string }>;
  raw: Record<string, unknown>;
}

export interface ProfileOptimizationMakeover {
  headlines: {
    metricDriven: string;
    brandStory: string;
    keywordDense: string;
  };
  about: {
    executive: string;
    storyDriven: string;
    technicalProblemSolver: string;
  };
  experienceBullets: Array<{
    roleTitle: string;
    company: string;
    original?: string;
    enhancedBullets: string[];
  }>;
  seoKeywords: {
    targetRole: string;
    presentKeywords: string[];
    missingKeywords: string[];
    recommendedToInclude: string[];
  };
  generatedAt: string;
}

export interface ScoreReport {
  reportId: string;
  targetJobRole: string;
  careerLevel?: string;
  scoringProfile: string;
  scoringVersion: string;
  promptVersion: string;
  overallScore: number;
  dataCoverageScore: number;
  scoreCategory: ScoreCategory;
  reportStatus: 'COMPLETED' | 'FAILED' | 'PROVISIONAL';
  sections: SectionEvaluationResult[];
  topPriorities: RecommendationItem[];
  crossValidation?: {
    status: 'COMPLETED' | 'SKIPPED';
    discrepancies: Array<{ field: string; issue: string; severity: 'HIGH' | 'MEDIUM' | 'LOW' }>;
  };
  optimizationMakeover?: ProfileOptimizationMakeover;
  createdAt: string;
}
