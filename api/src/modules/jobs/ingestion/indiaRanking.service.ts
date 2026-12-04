import { env } from "@/config/env";

import type { IngestedJobRow } from "../db/schema.js";
import type { RecommendationJob } from "../jobs.types.js";
import { compareJobsDateFirst } from "../recommendation/sortPostedDate.js";
import { hybridScore, matchReasons, skillOverlap } from "../recommendation/scoring.js";
import { resolveJobSkills } from "./skillExtract.js";

const MAX_RESULTS = 20;

export function rankIngestedListings(rows: IngestedJobRow[], resumeSkills: readonly string[]): RecommendationJob[] {
  return rows
    .map((row): RecommendationJob => {
      const jobSkills = resolveJobSkills(row.skills ?? [], row.description, resumeSkills);
      const overlap = skillOverlap(resumeSkills, jobSkills);
      const scored = hybridScore({
        overlap,
        semanticFit: 0,
        resumeSkillCount: resumeSkills.length,
      });

      let workMode: RecommendationJob["workMode"];
      const wm = (row.workMode ?? "").toLowerCase();
      if (wm.includes("remote")) workMode = "Remote";
      else if (wm.includes("hybrid")) workMode = "Hybrid";
      else if (wm.includes("on-site") || wm.includes("onsite")) workMode = "On-site";

      return {
        id: row.id,
        jobId: row.id,
        title: row.title,
        company: row.company,
        location: row.location ?? undefined,
        matchScore: scored.score,
        employmentType: row.employmentType ?? undefined,
        jobType: row.employmentType ?? undefined,
        workMode,
        summary: row.description.slice(0, 500) || undefined,
        url: row.applyUrl,
        publisher: row.publisher,
        platform: row.source,
        matchedSkills: overlap.matched,
        missingSkills: overlap.missing.slice(0, 10),
        matchReasons: matchReasons(overlap, scored),
        breakdown: {
          band: scored.band,
          skillCoverage: Number(scored.skillCoverage.toFixed(3)),
          semanticFit: scored.semanticFit,
          requiredSkills: overlap.required,
        },
        compensation: row.compensationText ?? undefined,
        postedDate: row.postedAt?.toISOString(),
      };
    })
    .filter((job) => job.matchedSkills.length >= env.jobMinMatchedSkills)
    .sort(compareJobsDateFirst)
    .slice(0, MAX_RESULTS);
}