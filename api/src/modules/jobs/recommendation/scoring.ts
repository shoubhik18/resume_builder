import { getCanonicalTechnology, normalizeTechnologyName } from "../pipeline/normalizers/utils/technology.utils.js";

import type { Skills } from "../resumes/schemas/canonicalResume.schema.js";

/**
 * Recommendation score: explicit skill overlap first, embedding similarity
 * second.
 *
 *   skill coverage = matched job skills / min(job skills, 8)
 *   semantic fit   = calibrated, weighted section similarity (0-1)
 *
 *   >= 1 matched skill:            40 + 60 * (0.7 * coverage + 0.3 * fit)   ->  40..100
 *   overlap can't be measured      60 * fit                                 ->   0..60
 *     (job lists no technical skills, or the resume lists none)
 *   job lists skills, none match:  30 * fit                                 ->   0..30
 *
 * The bands guarantee that a job sharing none of the resume's skills never
 * ranks above one that shares any.
 */

// ---------------------------------------------------------------------------
// Skill overlap
// ---------------------------------------------------------------------------

/** Above this many listed skills, coverage is measured against this many. */
export const SKILL_COVERAGE_CAP = 8;

/**
 * Comparison key: the alias table's canonical name ("node js" -> "Node.js",
 * "LLM" -> "Large Language Model"), falling back to the singular form for
 * plurals the table doesn't list, then lowercased without separators.
 */
export function skillKey(skill: string): string {
  const trimmed = skill.trim();
  let name = normalizeTechnologyName(trimmed);
  if (!getCanonicalTechnology(trimmed) && /[^s]s$/i.test(trimmed)) {
    const singular = getCanonicalTechnology(trimmed.slice(0, -1));
    if (singular) name = singular;
  }
  return name.toLowerCase().replace(/[\s._-]+/g, "");
}

/** Technical skills of a 13-bucket skills object (soft skills excluded), deduplicated by skillKey. */
export function technicalSkills(skills: Partial<Skills> | null | undefined, extra: readonly string[] = []): string[] {
  const buckets = Object.entries(skills ?? {})
    .filter(([bucket]) => bucket !== "softSkills")
    .flatMap(([, values]) => (Array.isArray(values) ? values : []));
  return uniqueSkills([...buckets, ...extra]);
}

function uniqueSkills(values: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const name = String(value ?? "").trim();
    if (!name) continue;
    const key = skillKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

export interface SkillOverlap {
  /** Job skills the resume has, in the job's order. */
  matched: string[];
  /** Job skills the resume lacks, in the job's order. */
  missing: string[];
  /** Number of distinct technical skills the job lists. */
  required: number;
  /** 0-1: matched / min(required, SKILL_COVERAGE_CAP). */
  coverage: number;
}

export function skillOverlap(resumeSkills: readonly string[], jobSkills: readonly string[]): SkillOverlap {
  const have = new Set(resumeSkills.map(skillKey));
  const required = uniqueSkills(jobSkills);
  const matched = required.filter((skill) => have.has(skillKey(skill)));
  const missing = required.filter((skill) => !have.has(skillKey(skill)));
  const coverage = required.length === 0 ? 0 : Math.min(1, matched.length / Math.min(required.length, SKILL_COVERAGE_CAP));
  return { matched, missing, required: required.length, coverage };
}

// ---------------------------------------------------------------------------
// Semantic fit
// ---------------------------------------------------------------------------

/**
 * Raw cosine similarities between resume and job section embeddings sit
 * in a narrow band (about 0.55 for unrelated text to 0.80+ for a close fit).
 * This window is stretched to 0-1 so the fit actually separates jobs.
 */
export const SIMILARITY_RANGE = { low: 0.55, high: 0.8 } as const;

export function calibrateSimilarity(raw: number): number {
  const { low, high } = SIMILARITY_RANGE;
  return Math.min(1, Math.max(0, (raw - low) / (high - low)));
}

export type ResumeChunkType =
  | "SUMMARY"
  | "SKILLS"
  | "EXPERIENCE"
  | "PROJECT"
  | "EDUCATION"
  | "CERTIFICATION"
  | "ACHIEVEMENT"
  | "LANGUAGE";

export type JobChunkType = "JOB_SUMMARY" | "REQUIREMENTS" | "SKILLS" | "RESPONSIBILITIES";

/** Which job sections each resume section is compared with. */
export const SECTION_TARGETS: Record<ResumeChunkType, JobChunkType[]> = {
  SUMMARY: ["JOB_SUMMARY", "RESPONSIBILITIES"],
  EXPERIENCE: ["RESPONSIBILITIES", "REQUIREMENTS", "JOB_SUMMARY"],
  PROJECT: ["RESPONSIBILITIES", "REQUIREMENTS"],
  EDUCATION: ["REQUIREMENTS"],
  CERTIFICATION: ["REQUIREMENTS"],
  LANGUAGE: ["REQUIREMENTS"],
  ACHIEVEMENT: ["RESPONSIBILITIES"],
  SKILLS: ["SKILLS", "REQUIREMENTS"],
};

/**
 * Weight of each section in the semantic fit, rescaled over the sections the
 * resume has. Summary and experience carry the fit; education says little
 * (most degrees read alike to the model). Skills are measured explicitly, so
 * their embedding only counts when the resume has no other section.
 */
export const SEMANTIC_WEIGHTS: Partial<Record<ResumeChunkType, number>> = {
  SUMMARY: 35,
  EXPERIENCE: 35,
  PROJECT: 15,
  EDUCATION: 5,
  CERTIFICATION: 5,
  ACHIEVEMENT: 3,
  LANGUAGE: 2,
};

/** Best raw similarity per resume section for one job (missing = no comparable job section). */
export type SectionSimilarities = Partial<Record<ResumeChunkType, number>>;

export function semanticFit(similarities: SectionSimilarities, resumeSections: ReadonlySet<ResumeChunkType>): number {
  let weight = 0;
  let weighted = 0;
  for (const section of resumeSections) {
    const sectionWeight = SEMANTIC_WEIGHTS[section];
    if (!sectionWeight) continue;
    weight += sectionWeight;
    weighted += sectionWeight * calibrateSimilarity(similarities[section] ?? 0);
  }
  if (weight > 0) return weighted / weight;
  return resumeSections.has("SKILLS") ? calibrateSimilarity(similarities.SKILLS ?? 0) : 0;
}

// ---------------------------------------------------------------------------
// Hybrid score
// ---------------------------------------------------------------------------

export type MatchBand = "skills_matched" | "skills_unknown" | "no_skill_match";

export const SCORE_BANDS = {
  skills_matched: { floor: 40, span: 60 },
  skills_unknown: { floor: 0, span: 60 },
  no_skill_match: { floor: 0, span: 30 },
} as const;

/** Within the matched band: share of skill coverage vs semantic fit. */
export const MATCHED_SKILL_SHARE = 0.7;

export interface HybridScore {
  /** 0-100 */
  score: number;
  band: MatchBand;
  skillCoverage: number;
  semanticFit: number;
}

export function hybridScore(input: { overlap: SkillOverlap; semanticFit: number; resumeSkillCount: number }): HybridScore {
  const { overlap, resumeSkillCount } = input;
  const fit = Math.min(1, Math.max(0, input.semanticFit));

  let band: MatchBand;
  let value: number;
  if (overlap.matched.length > 0) {
    band = "skills_matched";
    value = MATCHED_SKILL_SHARE * overlap.coverage + (1 - MATCHED_SKILL_SHARE) * fit;
  } else if (overlap.required === 0 || resumeSkillCount === 0) {
    band = "skills_unknown";
    value = fit;
  } else {
    band = "no_skill_match";
    value = fit;
  }

  const { floor, span } = SCORE_BANDS[band];
  return { score: Math.round(floor + span * value), band, skillCoverage: overlap.coverage, semanticFit: fit };
}

/** Short, user-facing reasons for a score. */
export function matchReasons(overlap: SkillOverlap, scored: HybridScore): string[] {
  const reasons: string[] = [];
  if (overlap.required === 0) {
    reasons.push("The job lists no specific technical skills");
  } else if (overlap.matched.length > 0) {
    reasons.push(`Matches ${overlap.matched.length} of ${overlap.required} listed skills`);
  } else {
    reasons.push(`None of the job's ${overlap.required} listed skills are on your resume`);
  }
  if (scored.semanticFit >= 0.6) reasons.push("Your summary and experience closely fit the role");
  else if (scored.semanticFit >= 0.3) reasons.push("Your summary and experience partly fit the role");
  else reasons.push("Your summary and experience are a weak fit for the role");
  return reasons;
}
