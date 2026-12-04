import { CriterionResult, NormalizedProfile, RecommendationItem } from "./types/linkedin-scoring.types";

export function recommendationsFromRuleCriteria(
  sectionId: string,
  criteria: CriterionResult[],
  targetRole: string,
  profile: NormalizedProfile
): RecommendationItem[] {
  const recs: RecommendationItem[] = [];

  for (const c of criteria) {
    if (c.availability === "NOT_APPLICABLE" || c.availability === "NOT_RETURNED") continue;
    if (c.score >= 65) continue;

    const priority: RecommendationItem["priority"] =
      c.score < 40 ? "HIGH" : c.score < 55 ? "MEDIUM" : "LOW";

    let proposedContent: string | undefined;
    if (sectionId === "headline" && profile.headline) {
      proposedContent = `${targetRole} | ${(profile.skills || []).slice(0, 3).join(" • ") || "Core technical skills"}`;
    }

    recs.push({
      recommendationId: `REC-${sectionId.toUpperCase()}-${c.criterionId}`,
      section: sectionId,
      priority,
      issue: c.criterionName,
      reason: c.rationale,
      suggestedAction: `Address "${c.criterionName}" to strengthen your profile for ${targetRole}.`,
      evidence: c.evidence.slice(0, 2),
      proposedContent,
      requiresUserConfirmation: true,
    });
  }

  return recs.slice(0, 4);
}