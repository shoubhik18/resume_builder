import { z } from "zod";
import { isGrokConfigured, callGrokJSON } from "./grok-client";
import { getGeminiPrimaryModel } from "./gemini-client";

export const aiSuggestionSchema = z.object({
  original: z.string(),
  suggested: z.string(),
  rationale: z.string(),
  factualWarnings: z.array(z.string()),
});

export type AiSuggestion = z.infer<typeof aiSuggestionSchema>;

type SuggestionInput = {
  content: string;
  instruction: string;
};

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
  [/\bknowledgeable in\b/gi, "proficient in"],
  [/\bfamiliar with\b/gi, "experienced in"],
  [/\bgood at\b/gi, "skilled in"],
  [/\bhave experience in\b/gi, "bring hands-on experience in"],
  [/\bexperienced in developing\b/gi, "engineered"],
  [/\bprofessional experience in\b/gi, "expertise in"],
];

const FILLER_PATTERNS = [
  /\ba lot of\b/gi,
  /\bvarious kinds of\b/gi,
  /\bbasically\b/gi,
  /\bactually\b/gi,
  /\bquite\b/gi,
  /\bsomewhat\b/gi,
];

function extractKeyFacts(text: string) {
  const roleMatch = text.match(
    /\b(?:computer science|software|ai\/ml|data|full[\s-]?stack|backend|frontend|devops)[^.,]*/i
  );
  const companyMatch = text.match(
    /(?:at|with|for)\s+([A-Z][A-Za-z0-9\s&]{2,40}(?:Tech|Solutions|Inc|Ltd|Corp|Labs|Systems)?)/
  );
  const skillMatches =
    text.match(
      /\b(?:Python|Java(?:Script)?|TypeScript|React|Node\.?js|Django|Flask|Spring|SQL|MySQL|PostgreSQL|MongoDB|Redis|Docker|Kubernetes|AWS|GCP|Azure|Scikit-learn|Scikit|NumPy|Pandas|TensorFlow|PyTorch|LLM|RAG|REST|GraphQL|FastAPI|Next\.?js|Jupyter)\b/gi
    ) || [];
  const domainMatches =
    text.match(
      /\b(?:machine learning|deep learning|NLP|natural language|computer vision|data science|full[\s-]?stack|cloud|DevOps|distributed systems|microservices|AI\/ML|generative AI|LLM|RAG)\b/gi
    ) || [];
  return {
    role: roleMatch?.[0]?.trim(),
    company: companyMatch?.[1]?.trim(),
    skills: [...new Set(skillMatches.map((s) => s.trim()))].slice(0, 6),
    domains: [...new Set(domainMatches.map((d) => d.trim()))].slice(0, 3),
  };
}

function ruleBasedEnhance(content: string, _instruction: string): AiSuggestion {
  void _instruction;
  const facts = extractKeyFacts(content);

  // Apply weak→strong verb replacements
  let base = content.trim();
  for (const [pattern, replacement] of WEAK_TO_STRONG) {
    base = base.replace(pattern, replacement);
  }
  for (const p of FILLER_PATTERNS) {
    base = base.replace(p, "");
  }
  base = base.replace(/\s{2,}/g, " ").trim();

  // Build a restructured 3-sentence summary
  const roleDesc = facts.role
    ? facts.role.trim().replace(/^(a |an )/i, "")
    : "software engineer";
  const atCompany = facts.company ? ` at ${facts.company}` : "";
  const skillList =
    facts.skills.length > 0
      ? facts.skills.slice(0, 5).join(", ")
      : "full-stack technologies";
  const domainList =
    facts.domains.length > 0
      ? facts.domains.slice(0, 2).join(" and ")
      : "software development";

  // Sentence 1 — Who + Where (hook)
  const s1 = `Results-driven ${roleDesc}${atCompany} with a proven ability to design and ship scalable, production-grade solutions.`;

  // Sentence 2 — Core expertise
  const s2 = `Specializes in ${domainList}, with hands-on proficiency in ${skillList}.`;

  // Sentence 3 — Value prop (pulled from final sentence of original)
  const originalSentences = base.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 20);
  const lastSentence = originalSentences[originalSentences.length - 1]?.trim() ?? "";
  const s3 =
    lastSentence.length > 0
      ? lastSentence
      : "Passionate about applying AI-driven engineering practices to deliver measurable business outcomes.";

  const suggested = `${s1} ${s2} ${s3}`;

  return {
    original: content,
    suggested,
    rationale:
      "Restructured into a 3-sentence ATS-optimised format: opening hook → core expertise → value proposition. Replaced passive phrasing with strong action verbs and removed filler for maximum recruiter impact.",
    factualWarnings: [
      "Verify that the role title, company name, and all listed technologies accurately match your actual experience before accepting.",
    ],
  };
}

export async function generateSuggestion(input: SuggestionInput): Promise<AiSuggestion> {
  // 1. Primary: Try Grok if configured
  if (isGrokConfigured()) {
    try {
      const systemPrompt = `You are an expert career consultant and ATS resume optimization engine.
Rewrite the following resume content into a SIGNIFICANTLY IMPROVED version — it must be noticeably different and more impactful than the original. Follow these strict rules:
1. Use strong, specific action verbs. Replace all weak or passive phrasing.
2. Restructure into 3 punchy sentences: (a) Who + Where hook, (b) Core technical expertise, (c) Value proposition or impact.
3. Under NO circumstances invent metrics, employers, dates, credentials, or technologies not mentioned in the original.
4. The "suggested" field MUST be meaningfully different from the original — do NOT echo it back.
5. Return ONLY valid JSON with these exact keys:
  - "original": the exact original string (unchanged)
  - "suggested": the rewritten, improved text
  - "rationale": brief explanation of what was improved (1-2 sentences)
  - "factualWarnings": array of strings alerting the user to verify any phrasing`;

      const userPrompt = `Instruction: ${input.instruction}
Original Content:
"""
${input.content}
"""`;

      const result = await callGrokJSON(systemPrompt, userPrompt, aiSuggestionSchema, {
        timeoutMs: 45000,
        skipCache: true,
      });
      if (result) return result;
    } catch (grokError) {
      console.warn("[AI] Grok generation failed, checking Gemini fallback:", grokError);
    }
  }

  // 2. Secondary Fallback: Gemini if configured
  const apiKey = process.env.AI_PROVIDER_API_KEY || process.env.GEMINI_API_KEY;
  const model = getGeminiPrimaryModel();

  if (apiKey) {
    try {
      const prompt = `You are an expert career consultant and ATS resume optimization engine.
Rewrite the following resume content into a SIGNIFICANTLY IMPROVED version — it must be noticeably different and more impactful than the original. Follow these strict rules:
1. Use strong, specific action verbs. Replace all weak or passive phrasing.
2. Restructure into 3 punchy sentences: (a) Who + Where hook, (b) Core technical expertise, (c) Value proposition or impact.
3. Under NO circumstances invent metrics, employers, dates, credentials, or technologies not mentioned in the original.
4. The "suggested" field MUST be meaningfully different from the original — do NOT echo it back.
5. Return ONLY valid JSON with these exact keys:
  - "original": the exact original string (unchanged)
  - "suggested": the rewritten, improved text
  - "rationale": brief explanation of what was improved (1-2 sentences)
  - "factualWarnings": array of strings alerting the user to verify any phrasing

Instruction: ${input.instruction}
Original Content:
"""
${input.content}
"""`;

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          const validated = aiSuggestionSchema.safeParse(parsed);
          if (validated.success) {
            return validated.data;
          }
        }
      }
    } catch (error) {
      console.warn("[AI] Gemini generation failed, falling back to local optimization:", error);
    }
  }

  // 3. Final Deterministic Fallback: Local rule-based enhancement
  return ruleBasedEnhance(input.content, input.instruction);
}
