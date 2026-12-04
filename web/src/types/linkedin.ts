export interface Company {
  name?: string;
  link?: string;
  [key: string]: unknown;
}

export interface Position {
  title?: string;
  companyName?: string;
  companyUrl?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  description?: string;
  [key: string]: unknown;
}

export interface Education {
  schoolName?: string;
  degree?: string;
  fieldOfStudy?: string;
  startDate?: string;
  endDate?: string;
  [key: string]: unknown;
}

export interface LinkedinProfile {
  id: number;
  profileUrl: string;
  fullName: string | null;
  firstName: string | null;
  lastName: string | null;
  headline: string | null;
  summary: string | null;
  profilePictureUrl: string | null;
  backgroundPicture: string | null;
  location: string | null;
  country: string | null;
  industry: string | null;
  followersCount: number | null;
  connectionsCount: number | null;
  currentCompany: Company | null;
  positionHistory: Position[] | null;
  educationHistory: Education[] | null;
  skills: string[] | null;
  rawProfileData: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface CriterionEvidence {
  sourcePath: string;
  quote: string;
}

export interface CriterionResult {
  criterionId: string;
  criterionName: string;
  criterionWeight: number;
  score: number;
  weightedScore: number;
  evaluationSource: 'RULE_BASED' | 'LLM' | 'HYBRID';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  rationale: string;
  evidence: CriterionEvidence[];
  availability: string;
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
  weight: number;
  sectionScore: number;
  weightedContribution: number;
  availability: string;
  coverageScore: number;
  status: string;
  criteria: CriterionResult[];
  strengths: string[];
  weaknesses: string[];
  missingInformation: string[];
  recommendations: RecommendationItem[];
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
  scoreCategory: 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'NEEDS_IMPROVEMENT' | 'POOR' | 'PROVISIONAL';
  reportStatus: string;
  sections: SectionEvaluationResult[];
  topPriorities: RecommendationItem[];
  crossValidation?: {
    status: string;
    discrepancies: Array<{ field: string; issue: string; severity: 'HIGH' | 'MEDIUM' | 'LOW' }>;
  };
  optimizationMakeover?: ProfileOptimizationMakeover;
  createdAt: string;
}
