import { z } from "zod";
import { callGrokJSON, isGrokConfigured } from "@/services/ai/grok-client";

export const CanonicalJdSchema = z.object({
  job_title: z.string().default("Target Role"),
  seniority: z.enum(["fresher", "entry_level", "mid_level", "senior", "lead", "not_specified"]).default("not_specified"),
  required_skills: z.array(z.string()).default([]),
  preferred_skills: z.array(z.string()).default([]),
  technical_requirements: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  experience_requirements: z.string().nullable().optional(),
  years_of_experience: z.number().nullable().optional(),
  education_requirements: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  frameworks: z.array(z.string()).default([]),
  domain: z.string().nullable().optional(),
  soft_skills: z.array(z.string()).default([]),
  other_requirements: z.array(z.string()).default([]),
});

export type CanonicalJobDescription = z.infer<typeof CanonicalJdSchema>;

const GROK_JD_SYSTEM_PROMPT = `You are a specialized Job Description Analyzer.
Extract all explicit and implicit requirements from the job description text into a clean, structured JSON document.

CRITICAL RULES:
1. Extract job title, target seniority (fresher, entry_level, mid_level, senior, lead, not_specified).
2. Distinguish REQUIRED skills from PREFERRED / NICE-TO-HAVE skills.
3. Normalize skill names cleanly (e.g. "React.js" -> "React", "Postgres" -> "PostgreSQL", "NodeJS" -> "Node.js").
4. Never merge different technologies: Java != JavaScript, AWS != Azure, React != React Native.
5. Extract minimum years of experience as an integer where specified (e.g., "3+ years" -> 3, "fresher / new grad" -> 0, not mentioned -> null).
6. Extract responsibilities, tools, frameworks, and education requirements.
7. Return strictly valid JSON conforming to the schema. No markdown, no scoring, no commentary.`;

function buildJdUserPrompt(jdText: string): string {
  return `Extract the job requirements from this job description:

--- JOB DESCRIPTION START ---
${jdText}
--- JOB DESCRIPTION END ---`;
}

/**
 * Fallback JD parser using regex/heuristics if Grok is unavailable
 */
export function parseJdFallback(jdText: string): CanonicalJobDescription {
  const lines = jdText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Extract job title from first 3 lines
  let jobTitle = "Target Position";
  for (const line of lines.slice(0, 3)) {
    if (/(engineer|developer|analyst|scientist|designer|manager|architect|intern)\b/i.test(line) && line.length < 80) {
      jobTitle = line.replace(/^[ΓÇó\-\*#\s]+/, "");
      break;
    }
  }

  // Detect seniority
  let seniority: CanonicalJobDescription["seniority"] = "not_specified";
  if (/\b(senior|sr\.?|lead|principal|staff)\b/i.test(jdText)) {
    seniority = "senior";
  } else if (/\b(fresher|intern|internship|graduate|trainee|entry[\s-]level|junior|jr\.?)\b/i.test(jdText)) {
    seniority = "fresher";
  }

  // Extract years of experience
  const expMatch = jdText.match(/(\d+)\s*(?:\+|-|\s*to\s*\d+)?\s*(?:years?|yrs?)(?:\s+of)?\s+experience/i);
  const years = expMatch ? parseInt(expMatch[1], 10) : null;

  // Simple keyword matching for fallback skills
  const commonTech = [
    "JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "React", "Node.js", "Express",
    "SQL", "PostgreSQL", "MongoDB", "MySQL", "Docker", "Kubernetes", "AWS", "Azure", "GCP",
    "Git", "REST APIs", "GraphQL", "HTML", "CSS", "TailwindCSS", "Next.js", "Redis"
  ];
  const foundTech = commonTech.filter((t) => {
    const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = /^[a-zA-Z0-9_]/.test(t) && /[a-zA-Z0-9_]$/.test(t)
      ? `\\b${escaped}\\b`
      : `(^|[^a-zA-Z0-9_#+])${escaped}(?=[^a-zA-Z0-9_#+]|$)`;
    try {
      return new RegExp(pattern, "i").test(jdText);
    } catch {
      return jdText.toLowerCase().includes(t.toLowerCase());
    }
  });

  return {
    job_title: jobTitle,
    seniority,
    required_skills: foundTech.slice(0, 10),
    preferred_skills: foundTech.slice(10),
    technical_requirements: foundTech,
    responsibilities: lines.filter((l) => /^[ΓÇó\-\*Γû¬Γû½]/.test(l)).slice(0, 10),
    experience_requirements: expMatch ? expMatch[0] : null,
    years_of_experience: years,
    education_requirements: ["Bachelor's degree in Computer Science or related field"],
    certifications: [],
    tools: foundTech.filter((t) => ["Docker", "Kubernetes", "Git", "AWS", "Azure", "GCP"].includes(t)),
    frameworks: foundTech.filter((t) => ["React", "Express", "Next.js"].includes(t)),
    domain: null,
    soft_skills: ["Communication", "Problem Solving", "Team Collaboration"],
    other_requirements: [],
  };
}

/**
 * Main Grok JD parser entrypoint
 */
export async function parseJdWithGrok(
  jdText: string
): Promise<{ parsedJd: CanonicalJobDescription; parserUsed: "grok" | "rule_fallback" }> {
  if (!isGrokConfigured()) {
    console.info("[GrokJDParser] Grok not configured. Using rule-based fallback.");
    return { parsedJd: parseJdFallback(jdText), parserUsed: "rule_fallback" };
  }

  try {
    const userPrompt = buildJdUserPrompt(jdText);
    const result = await callGrokJSON(GROK_JD_SYSTEM_PROMPT, userPrompt, CanonicalJdSchema);
    console.log(`[GrokJDParser] Parsed JD successfully: title="${result.job_title}" required_skills=${result.required_skills.length}`);
    return { parsedJd: result, parserUsed: "grok" };
  } catch (error: any) {
    console.error("[GrokJDParser] Grok JD parse failed. Falling back to rule parser. Error:", error?.message || error);
    return { parsedJd: parseJdFallback(jdText), parserUsed: "rule_fallback" };
  }
}
