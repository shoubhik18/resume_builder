import { createHash } from "crypto";
import { z } from "zod";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import { callGeminiJSON, isGeminiConfigured } from "@/services/ai/gemini-client";
import { callGroqJSON, isGroqConfigured } from "@/services/ai/groq-client";
import { ExperienceLevel, QUALITATIVE_PROMPT_VERSION } from "./four-level-spec";
import { listQualitativeChecks, QualitativeEvaluation, QualitativeJudgment } from "./four-level-scorer";

const judgmentSchema = z.object({
  judgments: z.array(z.object({
    id: z.string(),
    pass: z.boolean(),
    quote: z.string().max(240).optional().default(""),
  })).default([]),
});

export type QualitativeCaller = (systemPrompt: string, userPrompt: string) => Promise<unknown>;

const judgmentCache = new Map<string, QualitativeJudgment[]>();

function cacheKey(level: ExperienceLevel, ids: string[], excerptText: string): string {
  return createHash("sha256")
    .update(`${QUALITATIVE_PROMPT_VERSION}|${level}|${ids.join(",")}|${excerptText}`)
    .digest("hex");
}

function excerpt(canonical: CanonicalResume): string {
  return JSON.stringify({
    summary: canonical.professional_summary,
    projects: canonical.projects,
    internships: canonical.internship_experience,
    experience: canonical.professional_experience,
  });
}

function accept(raw: unknown, ids: string[]): QualitativeJudgment[] {
  const parsed = judgmentSchema.parse(raw);
  const allowed = new Set(ids);
  return parsed.judgments
    .filter((item) => allowed.has(item.id))
    .map((item) => ({ id: item.id, pass: item.pass, quote: item.quote }));
}

async function defaultGemini(systemPrompt: string, userPrompt: string): Promise<unknown> {
  if (!isGeminiConfigured()) throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  return callGeminiJSON(systemPrompt, userPrompt, judgmentSchema, { phase: "qualitative-ats" });
}

async function defaultGroq(systemPrompt: string, userPrompt: string): Promise<unknown> {
  if (!isGroqConfigured()) throw new Error("GROQ_API_KEY_NOT_CONFIGURED");
  return callGroqJSON(systemPrompt, userPrompt, judgmentSchema, { phase: "qualitative-ats" });
}

export async function evaluateQualitativeAts(
  canonical: CanonicalResume,
  level: ExperienceLevel,
  callers?: { gemini?: QualitativeCaller; groq?: QualitativeCaller }
): Promise<QualitativeEvaluation> {
  const ids = listQualitativeChecks(canonical, level);
  if (ids.length === 0) return { status: "available", judgments: [] };

  const systemPrompt = [
    "You judge resume evidence. Return JSON only.",
    "Each judgment is yes or no for the requested id.",
    "quote must be a short excerpt copied from the resume.",
    "Do not rewrite, replace, or add resume content.",
  ].join(" ");
  const resumeExcerpt = excerpt(canonical);
  const key = cacheKey(level, ids, resumeExcerpt);
  const cached = !callers ? judgmentCache.get(key) : undefined;
  if (cached) return { status: "available", judgments: cached };

  const userPrompt = JSON.stringify({
    checks: ids,
    instructions: {
      "summary.background": "Does the summary describe the candidate's background?",
      "summary.achievement": "Does the summary state an achievement?",
      "summary.no_filler": "Is the summary free of filler phrases?",
      action_verbs: "Does this entry use an action verb?",
      result: "Does this entry state a result or impact?",
      results: "Does this entry state a number or result?",
      leadership: "Does this job show leadership or ownership?",
    },
    resume: resumeExcerpt,
  });

  const gemini = callers?.gemini ?? defaultGemini;
  const groq = callers?.groq ?? defaultGroq;
  try {
    const judgments = accept(await gemini(systemPrompt, userPrompt), ids);
    judgmentCache.set(key, judgments);
    return { status: "available", judgments };
  } catch {
    try {
      const judgments = accept(await groq(systemPrompt, userPrompt), ids);
      judgmentCache.set(key, judgments);
      return { status: "available", judgments };
    } catch {
      return { status: "unavailable", judgments: [] };
    }
  }
}
