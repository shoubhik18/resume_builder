/**
 * AtsAgent
 *
 * Wraps the canonical ATS scorer and perfect-score analyser.
 * Provides a clean agent interface with validated input/output.
 * All scoring is DETERMINISTIC - no LLM involved in score calculation.
 * Grok may be used by ai-perfect-score for qualitative insights only.
 */

import { CanonicalResume } from "@/services/resume/canonical-resume";
import { awaitingConfirmation } from "@/services/ats/four-level-scorer";
import { analyzeResumeForPerfectScore, PerfectScoreResult } from "@/services/ai/ai-perfect-score";

export interface AtsAgentInput {
  canonical: CanonicalResume;
  /** If true, run the Grok-powered perfect score analysis (slower, optional) */
  includePerfectScore?: boolean;
}

export interface AtsAgentOutput {
  overallScore: null;
  scoreStatus: "awaiting_confirmation";
  recommendedExperienceLevel: string;
  recommendedExperienceYears: number;
  datesMissing: boolean;
  perfectScore?: PerfectScoreResult;
}

/**
 * Run the ATS Agent on a validated canonical resume.
 * Score is calculated deterministically; never from LLM output.
 */
export async function runAtsAgent(input: AtsAgentInput): Promise<AtsAgentOutput> {
  const { canonical, includePerfectScore = true } = input;

  // Deterministic scoring — must not use AI for the number
  const pending = awaitingConfirmation(canonical);
  let perfectScoreResult: PerfectScoreResult | undefined;
  if (includePerfectScore) {
    try {
      perfectScoreResult = await analyzeResumeForPerfectScore(canonical);
    } catch (err: any) {
      console.warn("[AtsAgent] Perfect score analysis failed (non-critical):", err?.message || err);
    }
  }

  const output: AtsAgentOutput = {
    overallScore: null,
    scoreStatus: pending.scoreStatus,
    recommendedExperienceLevel: pending.recommendedExperienceLevel,
    recommendedExperienceYears: pending.recommendedExperienceYears,
    datesMissing: pending.recommendation.missingDates,
    perfectScore: perfectScoreResult,
  };

  console.log(
    `[AtsAgent] recommendation=${pending.recommendedExperienceLevel} ` +
    `perfectScore=${perfectScoreResult ? "computed" : "skipped"}`
  );

  return output;
}

/**
 * Sanitise section scores keys for consistent frontend display
 */
export function sanitizeSectionScores(raw: Record<string, any> | undefined | null) {
  if (!raw || typeof raw !== "object") return raw;
  const canonicalOrder = ["contact", "summary", "experience", "internship", "education", "skills", "projects", "certifications", "achievements"];
  const result: Record<string, any> = {};

  for (const key of canonicalOrder) {
    if (raw[key]) {
      result[key] = raw[key];
    } else if (key === "experience" && (raw.workExperience || raw.professionalExperience || raw.professional_experience)) {
      result.experience = raw.workExperience || raw.professionalExperience || raw.professional_experience;
    } else if (key === "internship" && (raw.internships || raw.internship_experience)) {
      result.internship = raw.internships || raw.internship_experience;
    } else if (key === "contact" && (raw.personal || raw.contact_information)) {
      result.contact = raw.personal || raw.contact_information;
    }
  }

  return result;
}
