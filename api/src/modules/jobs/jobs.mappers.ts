import type { CanonicalJob } from "./pipeline/schemas/canonicalJob.schema.js";
import { skillKey } from "./recommendation/scoring.js";
import type { RecommendedJob } from "./recommendation/services/recommendation.service.js";
import type { Skills } from "./resumes/schemas/canonicalResume.schema.js";

import type { JobSummary, RecommendationJob } from "./jobs.types";

const MAX_MISSING_SKILLS = 10;

export { skillKey };

/** All skills of a 13-bucket skills object, in bucket order, without duplicates. */
export function flattenSkills(skills: Partial<Skills> | null | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const bucket of Object.values(skills ?? {})) {
    if (!Array.isArray(bucket)) continue;
    for (const skill of bucket) {
      const name = String(skill ?? "").trim();
      const key = skillKey(name);
      if (!name || seen.has(key)) continue;
      seen.add(key);
      result.push(name);
    }
  }
  return result;
}

export function locationText(location: CanonicalJob["location"] | undefined): string | undefined {
  const text = [location?.city, location?.state, location?.country].filter(Boolean).join(", ");
  return text || undefined;
}

export function compensationText(compensation: CanonicalJob["compensation"] | undefined): string | undefined {
  const min = compensation?.minimumSalary;
  const max = compensation?.maximumSalary;
  if (min == null && max == null) return undefined;

  const format = (value: number) => value.toLocaleString("en-US");
  const range = min != null && max != null && min !== max ? `${format(min)} - ${format(max)}` : format((min ?? max)!);
  const currency = compensation?.currency ? `${compensation.currency} ` : "";
  const period = compensation?.salaryPeriod ? ` per ${String(compensation.salaryPeriod).toLowerCase()}` : "";
  return `${currency}${range}${period}`;
}

function workMode(value: string | undefined): RecommendationJob["workMode"] {
  return value === "On-site" || value === "Remote" || value === "Hybrid" ? value : undefined;
}

export interface JobListRow {
  id: string;
  canonical: unknown;
  jobUrl: string | null;
  platform: string | null;
  scrapedAt: Date | null;
}

export function toJobSummary(row: JobListRow): JobSummary {
  const canonical = row.canonical as CanonicalJob;
  return {
    id: row.id,
    title: canonical.job.title,
    company: canonical.company.name,
    location: locationText(canonical.location),
    employmentType: canonical.job.employmentType,
    workMode: canonical.job.workMode === "Unknown" ? undefined : canonical.job.workMode,
    jobLevel: canonical.job.jobLevel === "Other" ? undefined : canonical.job.jobLevel,
    summary: canonical.job.summary || undefined,
    url: row.jobUrl ?? undefined,
    platform: row.platform ?? undefined,
    compensation: compensationText(canonical.compensation),
    postedDate: row.scrapedAt?.toISOString(),
    skills: flattenSkills(canonical.skills),
  };
}

/** Maps a scored job (see recommendation/scoring.ts) to the web app's RecommendationJob. */
export function toRecommendationJob(recommended: RecommendedJob): RecommendationJob {
  const { canonical } = recommended;

  return {
    id: recommended.jobId,
    jobId: recommended.jobId,
    title: recommended.title,
    company: recommended.company,
    location: locationText(canonical.location),
    matchScore: recommended.matchPercentage,
    employmentType: canonical.job.employmentType,
    jobType: canonical.job.employmentType,
    workMode: workMode(canonical.job.workMode),
    summary: canonical.job.summary || undefined,
    url: recommended.jobUrl ?? undefined,
    matchedSkills: recommended.matchedSkills,
    missingSkills: recommended.missingSkills.slice(0, MAX_MISSING_SKILLS),
    matchReasons: recommended.matchReasons,
    breakdown: recommended.breakdown,
    compensation: compensationText(canonical.compensation),
    postedDate: recommended.postedAt?.toISOString(),
  };
}
