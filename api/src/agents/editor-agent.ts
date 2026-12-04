/**
 * EditorAgent
 *
 * Generates professional, accurate resume improvement suggestions using Grok.
 * Returns structured alternatives for user review - never auto-saves.
 * Falls back to rule-based enhancement when Grok is unavailable.
 * Always passes context (resume + job description when available).
 */

import { z } from "zod";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import { callGrokJSON, isGrokConfigured } from "@/services/ai/grok-client";

// ─── Types ────────────────────────────────────────────────────────────────────

export type EditorInstruction =
  | "improve_summary"
  | "improve_project"
  | "improve_experience"
  | "improve_skills"
  | "grammar_correction"
  | "concise_rewrite"
  | "job_tailoring"
  | "alternative_version";

export interface EditorAgentInput {
  /** The specific text the user selected to improve */
  selectedText: string;
  /** What kind of improvement to make */
  instruction: EditorInstruction;
  /** The section context (e.g. "professional_summary", "projects[0]") */
  sectionContext: string;
  /** Full canonical resume for evidence validation */
  canonical: CanonicalResume;
  /** Optional job description for tailoring */
  jobDescription?: string | null;
  /** Optional user free-text instruction */
  userNote?: string | null;
}

export interface EditorSuggestion {
  /** Original text (unchanged) */
  original: string;
  /** The improved version */
  suggested: string;
  /** Brief explanation of what was improved */
  rationale: string;
  /** List of factual claims the user should verify before accepting */
  factualWarnings: string[];
  /** Confidence of the suggestion */
  confidence: "high" | "medium" | "low";
}

export interface EditorAgentOutput {
  /** Primary suggestion */
  primary: EditorSuggestion;
  /** Up to 2 alternative suggestions */
  alternatives: EditorSuggestion[];
  /** Section the edit targets */
  sectionContext: string;
  /** Whether this output needs guardrail review */
  requiresGuardrailCheck: boolean;
}

// ─── Zod schema for Grok output ────────────────────────────────────────────────

const editorOutputSchema = z.object({
  primary: z.object({
    original: z.string(),
    suggested: z.string(),
    rationale: z.string(),
    factualWarnings: z.array(z.string()),
    confidence: z.enum(["high", "medium", "low"]),
  }),
  alternatives: z.array(z.object({
    original: z.string(),
    suggested: z.string(),
    rationale: z.string(),
    factualWarnings: z.array(z.string()),
    confidence: z.enum(["high", "medium", "low"]),
  })).default([]),
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const WEAK_TO_STRONG: [RegExp, string][] = [
  [/\bwas responsible for\b/gi, "spearheaded"],
  [/\bworked on\b/gi, "engineered"],
  [/\bhelped with\b/gi, "collaborated on"],
  [/\bassisted in\b/gi, "facilitated"],
  [/\bduties included\b/gi, "delivered"],
  [/\bhandled\b/gi, "orchestrated"],
  [/\bparticipated in\b/gi, "contributed to"],
  [/\btook care of\b/gi, "managed"],
  [/\bworked with\b/gi, "leveraged"],
  [/\bfamiliar with\b/gi, "experienced in"],
  [/\bgood at\b/gi, "skilled in"],
];

function ruleBasedEnhance(input: EditorAgentInput): EditorSuggestion {
  let base = input.selectedText.trim();
  for (const [pattern, replacement] of WEAK_TO_STRONG) {
    base = base.replace(pattern, replacement);
  }
  base = base.replace(/\s{2,}/g, " ").trim();

  return {
    original: input.selectedText,
    suggested: base !== input.selectedText ? base : `${base} (Please review and tailor this to your specific achievements.)`,
    rationale: "Applied strong action verb replacements and removed passive phrasing.",
    factualWarnings: [
      "Verify all facts, metrics, technologies, and company names accurately reflect your experience before accepting.",
    ],
    confidence: "low",
  };
}

function buildResumeContext(canonical: CanonicalResume): string {
  const parts: string[] = [];

  const name = canonical.contact_information?.full_name?.value;
  if (name) parts.push(`Candidate: ${name}`);

  const summary = canonical.professional_summary?.raw_text;
  if (summary) parts.push(`Summary: ${summary.slice(0, 300)}`);

  const skills = canonical.skills?.normalized?.slice(0, 20).join(", ");
  if (skills) parts.push(`Skills: ${skills}`);

  const exp = (canonical.professional_experience || []).slice(0, 2).map(
    (e) => `${e.job_title} at ${e.company} (${e.dates || ""})`
  ).join("; ");
  if (exp) parts.push(`Experience: ${exp}`);

  const projs = (canonical.projects || []).slice(0, 3).map(
    (p) => `${p.name} [${(p.technologies || []).slice(0, 4).join(", ")}]`
  ).join("; ");
  if (projs) parts.push(`Projects: ${projs}`);

  return parts.join("\n");
}

function instructionToPrompt(instruction: EditorInstruction): string {
  const map: Record<EditorInstruction, string> = {
    improve_summary: "Rewrite the professional summary to be more impactful, specific, and ATS-optimized. Use a 3-sentence structure: (1) role/identity hook, (2) core technical expertise, (3) value proposition.",
    improve_project: "Rewrite the project description to clearly convey the problem solved, technologies used, candidate contribution, and measurable outcome.",
    improve_experience: "Rewrite this experience bullet to start with a strong action verb, quantify impact where supported by evidence, and remove passive phrasing.",
    improve_skills: "Reorganize and present the skills section more clearly and professionally.",
    grammar_correction: "Fix grammar, spelling, and punctuation without changing factual meaning.",
    concise_rewrite: "Rewrite more concisely while preserving all key facts and technical details.",
    job_tailoring: "Tailor the content to better align with the job description, using matching keywords where factually supported.",
    alternative_version: "Provide a meaningfully different phrasing that preserves all facts.",
  };
  return map[instruction];
}

// ─── Main Function ────────────────────────────────────────────────────────────

export async function runEditorAgent(input: EditorAgentInput): Promise<EditorAgentOutput> {
  if (!isGrokConfigured()) {
    console.info("[EditorAgent] Grok not configured — using rule-based enhancement.");
    const suggestion = ruleBasedEnhance(input);
    return {
      primary: suggestion,
      alternatives: [],
      sectionContext: input.sectionContext,
      requiresGuardrailCheck: false,
    };
  }

  const systemPrompt = `You are an expert career consultant and ATS resume optimisation specialist.
Your task is to improve resume content while STRICTLY obeying these rules:
1. NEVER invent technologies, employers, degrees, certifications, or metrics not in the original text or resume context.
2. NEVER change dates, company names, or job titles.
3. NEVER add performance metrics (%, $, user counts) that are not already stated.
4. DO use strong action verbs. Replace passive phrasing.
5. DO keep content factually accurate and evidence-based.
6. The "suggested" field must be meaningfully different from the original.
7. Return ONLY valid JSON matching the exact schema - no markdown, no commentary.

Output Schema:
{
  "primary": { "original": string, "suggested": string, "rationale": string, "factualWarnings": string[], "confidence": "high"|"medium"|"low" },
  "alternatives": [same structure, max 2 items]
}`;

  const resumeContext = buildResumeContext(input.canonical);
  const jdContext = input.jobDescription
    ? `\n\nJob Description Context (for tailoring):\n${input.jobDescription.slice(0, 1500)}`
    : "";
  const userNote = input.userNote ? `\n\nUser instruction: ${input.userNote}` : "";

  const userPrompt = `Instruction: ${instructionToPrompt(input.instruction)}

Section being edited: ${input.sectionContext}

Original text to improve:
"""
${input.selectedText}
"""

Resume context (for factual validation - do NOT invent anything beyond this):
${resumeContext}${jdContext}${userNote}

Generate the improved version(s). Remember: if a fact is not in the resume context, do NOT add it.`;

  try {
    const result = await callGrokJSON(systemPrompt, userPrompt, editorOutputSchema, {
      skipCache: true,
      timeoutMs: 60000,
    });

    // Ensure original field is preserved correctly
    const primary: EditorSuggestion = {
      original: input.selectedText,
      suggested: result.primary.suggested,
      rationale: result.primary.rationale,
      factualWarnings: result.primary.factualWarnings.length > 0
        ? result.primary.factualWarnings
        : ["Please verify all facts before accepting this suggestion."],
      confidence: result.primary.confidence,
    };

    const alternatives: EditorSuggestion[] = (result.alternatives || []).map((alt) => ({
      original: input.selectedText,
      suggested: alt.suggested,
      rationale: alt.rationale,
      factualWarnings: alt.factualWarnings.length > 0
        ? alt.factualWarnings
        : ["Please verify all facts before accepting this suggestion."],
      confidence: alt.confidence,
    }));

    console.log(
      `[EditorAgent] Generated suggestion for section=${input.sectionContext} ` +
      `instruction=${input.instruction} alternatives=${alternatives.length}`
    );

    return {
      primary,
      alternatives,
      sectionContext: input.sectionContext,
      requiresGuardrailCheck: true,
    };
  } catch (err: any) {
    console.warn("[EditorAgent] Grok call failed, using rule-based fallback:", err?.message);
    const suggestion = ruleBasedEnhance(input);
    return {
      primary: suggestion,
      alternatives: [],
      sectionContext: input.sectionContext,
      requiresGuardrailCheck: false,
    };
  }
}
