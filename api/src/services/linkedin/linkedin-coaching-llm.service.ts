import { env } from "@/config/env";
import { chatLinkedInJson, parseJsonFromLlmContent } from "./linkedin-llm-chat";
import { buildCompactProfileJson } from "./linkedin-profile-llm-payload";
import { NormalizedProfile, RecommendationItem } from "./types/linkedin-scoring.types";
import { COACHING_PROMPT_VERSION } from "./config/scoring-constants";

export function isLinkedInCoachingEnabled(): boolean {
  const flag = process.env.LINKEDIN_COACHING_LLM?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "off") return false;
  if (flag === "true" || flag === "1" || flag === "on") return true;
  return Boolean(env.geminiApiKey || env.groqApiKey);
}

export interface CoachingLlmResult {
  topPriorities: RecommendationItem[];
  sectionCoaching?: Record<string, { strengths?: string[]; weaknesses?: string[] }>;
  promptVersion: string;
}

interface CoachingJsonShape {
  topPriorities?: Array<{
    recommendationId?: string;
    section?: string;
    priority?: string;
    issue?: string;
    reason?: string;
    suggestedAction?: string;
    proposedContent?: string;
  }>;
  sectionCoaching?: Record<string, { strengths?: string[]; weaknesses?: string[] }>;
}

function mapCoachingPriorities(raw: CoachingJsonShape["topPriorities"]): RecommendationItem[] {
  if (!raw?.length) return [];
  return raw.slice(0, 8).map((r, i) => ({
    recommendationId: r.recommendationId || `COACH-${i + 1}`,
    section: r.section || "general",
    priority: (["HIGH", "MEDIUM", "LOW"].includes((r.priority || "").toUpperCase())
      ? r.priority!.toUpperCase()
      : "MEDIUM") as RecommendationItem["priority"],
    issue: r.issue || "Profile improvement opportunity",
    reason: r.reason || "",
    suggestedAction: r.suggestedAction || "",
    evidence: [],
    proposedContent: r.proposedContent,
    requiresUserConfirmation: true,
  }));
}

export async function fetchLinkedInCoachingTips(
  profile: NormalizedProfile,
  targetJobRole: string,
  careerLevel: string
): Promise<CoachingLlmResult | null> {
  if (!isLinkedInCoachingEnabled()) return null;

  const compact = buildCompactProfileJson(profile, targetJobRole, careerLevel);

  const system = `You are a LinkedIn profile coach. Respond with JSON only.
Do NOT invent profile facts. Use only the supplied profile data.
Do NOT assign numeric scores or change section scores.
Output actionable coaching priorities for the target role.`;

  const user = JSON.stringify(
    {
      coachingPromptVersion: COACHING_PROMPT_VERSION,
      profile: compact,
      outputSchema: {
        topPriorities: [
          {
            recommendationId: "COACH-1",
            section: "headline",
            priority: "HIGH",
            issue: "short issue",
            reason: "why it matters",
            suggestedAction: "specific action",
            proposedContent: "optional copy snippet",
          },
        ],
        sectionCoaching: {
          headline: { strengths: ["..."], weaknesses: ["..."] },
        },
      },
    },
    null,
    2
  );

  const raw = await chatLinkedInJson({ system, user: user, temperature: 0.2 });
  if (!raw) return null;

  const parsed = parseJsonFromLlmContent<CoachingJsonShape>(raw);
  if (!parsed?.topPriorities?.length) return null;

  return {
    topPriorities: mapCoachingPriorities(parsed.topPriorities),
    sectionCoaching: parsed.sectionCoaching,
    promptVersion: COACHING_PROMPT_VERSION,
  };
}

export function mergeSectionCoaching(
  sections: Array<{ sectionId: string; strengths: string[]; weaknesses: string[] }>,
  sectionCoaching?: Record<string, { strengths?: string[]; weaknesses?: string[] }>
): void {
  if (!sectionCoaching) return;
  for (const sec of sections) {
    const coach = sectionCoaching[sec.sectionId];
    if (!coach) continue;
    if (coach.strengths?.length) {
      sec.strengths = [...new Set([...coach.strengths, ...sec.strengths])].slice(0, 4);
    }
    if (coach.weaknesses?.length) {
      sec.weaknesses = [...new Set([...coach.weaknesses, ...sec.weaknesses])].slice(0, 4);
    }
  }
}