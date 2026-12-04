/**
 * Scoring Constants & Configurable Dynamic Weights
 *
 * Rules:
 * - Freshers/Entry-level: Professional Experience is N/A. Active sections sum to 92.
 * - Experienced: Active sections sum to 93.
 * - Active weights are proportionally re-normalized so they sum to exactly 100.
 */

export type CandidateType = "fresher" | "entry_level" | "experienced";

export interface AtsSectionWeights {
  contact: number;
  summary: number;
  skills: number;
  education: number;
  internship: number;
  experience: number;
  projects: number;
  certifications: number;
  achievements: number;
}

// Configurable Raw Weights (as specified by user requirement)
export const RAW_ATS_WEIGHTS: Record<"fresher" | "experienced", AtsSectionWeights> = {
  fresher: {
    projects: 25,
    skills: 20,
    education: 15,
    internship: 10,
    summary: 8,
    certifications: 5,
    contact: 4,
    achievements: 5,
    experience: 0, // N/A for freshers / entry-level
  },
  experienced: {
    experience: 30,
    projects: 18,
    skills: 15,
    summary: 8,
    education: 8,
    certifications: 5,
    internship: 0, // N/A for experienced candidates (evaluated on professional work experience)
    contact: 4,
    achievements: 4,
  },
};

/**
 * Proportionally re-normalizes active weights to sum to exactly 100.
 * Any N/A sections (or excluded sections) are excluded from the denominator.
 */
export function calculateNormalizedWeights(
  candidateType: CandidateType | boolean,
  excludedSections: (keyof AtsSectionWeights)[] = []
): { normalized: AtsSectionWeights; rawSum: number } {
  const isExp = candidateType === "experienced" || candidateType === false;
  const profileKey = isExp ? "experienced" : "fresher";
  const raw = { ...RAW_ATS_WEIGHTS[profileKey] };

  // For fresher/entry-level, experience is always N/A
  if (!isExp) {
    raw.experience = 0;
  }
  // For experienced, internship is always N/A unless candidate has one
  if (isExp && excludedSections.includes("internship")) {
    raw.internship = 0;
  }

  if (Array.isArray(excludedSections)) {
    for (const sec of excludedSections) {
      if (sec in raw) {
        raw[sec] = 0;
      }
    }
  }

  const rawSum = Object.values(raw).reduce((a, b) => a + b, 0);
  if (rawSum === 0) {
    return { normalized: raw, rawSum: 0 };
  }

  // Calculate normalized weights with integer rounding adjustments that sum to exactly 100
  const normalized: AtsSectionWeights = { ...raw };
  const keys = Object.keys(raw) as (keyof AtsSectionWeights)[];
  let runningSum = 0;

  keys.forEach((key) => {
    if (raw[key] > 0) {
      const scaled = Math.round((raw[key] / rawSum) * 100);
      normalized[key] = scaled;
      runningSum += scaled;
    } else {
      normalized[key] = 0;
    }
  });

  // Adjust any rounding diff to the largest weight section so total is exactly 100
  const diff = 100 - runningSum;
  if (diff !== 0) {
    const largestKey = keys.reduce((maxKey, currKey) =>
      normalized[currKey] > normalized[maxKey] ? currKey : maxKey, keys[0]);
    normalized[largestKey] += diff;
  }

  return { normalized, rawSum };
}

// JD Matching Weights (Total = 100)
export const JD_SCORE_WEIGHTS = {
  requiredTechnicalSkills: 25,
  professionalExperience: 20,
  responsibilities: 20,
  requiredExperienceLevel: 10,
  projectsPracticalExperience: 10,
  educationMatch: 5,
  preferredSkills: 5,
  softSkillsOther: 5,
} as const;
