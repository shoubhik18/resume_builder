/** One scraped job in the job list. */
export interface JobSummary {
  id: string;
  title: string;
  company: string;
  location?: string;
  employmentType?: string;
  workMode?: string;
  jobLevel?: string;
  summary?: string;
  url?: string;
  platform?: string;
  compensation?: string;
  postedDate?: string;
  skills: string[];
}

export interface JobListResponse {
  jobs: JobSummary[];
  total: number;
  limit: number;
  offset: number;
}

/**
 * A recommended job, in the shape of the web app's RecommendationJob type
 * (matchScore is a 0-100 percentage).
 */
export interface RecommendationJob {
  id: string;
  jobId: string;
  title: string;
  company: string;
  location?: string;
  matchScore: number;
  employmentType?: string;
  jobType?: string;
  workMode?: "On-site" | "Remote" | "Hybrid";
  summary?: string;
  url?: string;
  matchedSkills: string[];
  missingSkills: string[];
  /** Short reasons for the score, e.g. "Matches 3 of 6 listed skills". */
  matchReasons: string[];
  /** How the score was made (see recommendation/scoring.ts). */
  breakdown: {
    band: "skills_matched" | "skills_unknown" | "no_skill_match";
    skillCoverage: number;
    semanticFit: number;
    requiredSkills: number;
  };
  compensation?: string;
  postedDate?: string;
  /** Board or aggregator surface (e.g. LinkedIn, Foundit, Adzuna). */
  publisher?: string;
  platform?: string;
}

export type IngestionStatus = "ok" | "no_keys" | "no_results" | "rate_limited";

export interface RecommendationsResponse {
  jobs: RecommendationJob[];
  total: number;
  ingestionStatus?: IngestionStatus;
  publishersUsed?: string[];
}
