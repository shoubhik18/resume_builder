import { z } from "zod";
import { callGeminiJSON, isGeminiConfigured } from "@/services/ai/gemini-client";
import { callGroqJSON, isGroqConfigured } from "@/services/ai/groq-client";

export const REWRITE_SECTIONS = ["summary", "experience", "internships", "projects"] as const;
export type RewriteSection = (typeof REWRITE_SECTIONS)[number];

export const atsRewriteRequestSchema = z.object({
  section: z.enum(REWRITE_SECTIONS),
  targetRole: z.string().max(160).optional().default(""),
  skills: z.array(z.string().max(80)).max(120).optional().default([]),
  issues: z.array(z.string().max(400)).max(24).optional().default([]),
  context: z.string().max(4000).optional().default(""),
  jobDescription: z.string().max(6000).optional().default(""),
  items: z.array(z.object({
    id: z.string().min(1).max(120),
    label: z.string().max(240).optional().default(""),
    lines: z.array(z.string().max(1500)).max(15),
  })).min(1).max(8),
});
export type AtsRewriteRequest = z.infer<typeof atsRewriteRequestSchema>;

export type AtsRewrite = { id: string; original: string[]; suggested: string[]; rationale: string };
export type AtsRewriteResult = { rewrites: AtsRewrite[]; skipped: Array<{ id: string; reason: string }> };

const modelSchema = z.object({
  rewrites: z.array(z.object({
    id: z.string(),
    lines: z.array(z.string()).default([]),
    rationale: z.string().optional().default(""),
  })).default([]),
});

export type RewriteCaller = (systemPrompt: string, userPrompt: string) => Promise<unknown>;

const BULLET_LIMITS: Record<RewriteSection, { min: number; max: number } | null> = {
  summary: null,
  experience: { min: 3, max: 5 },
  internships: { min: 2, max: 5 },
  projects: { min: 2, max: 4 },
};

// Every verb here matches the ATS scorer's action-verb check.
const ACTION_VERBS = "Built, Developed, Implemented, Designed, Led, Improved, Created, Managed, Optimized, Delivered, Engineered, Architected, Launched, Reduced, Increased, Automated, Integrated, Deployed, Migrated, Scaled, Mentored, Owned, Refactored, Shipped, Spearheaded";

const FILLER = "hardworking, passionate, results-driven, team player, go-getter, self-motivated, detail-oriented, dynamic, synergy";

const NUMBER = /\d+(?:[.,]\d+)*/g;

const clean = (s: string) => s.replace(/^[\s•●▪◦\-*–—\u2022\u25E6\u25AA\u2023\u2043\u2219]+/, "").replace(/\s+/g, " ").trim();
const same = (a: string[], b: string[]) => a.map((x) => clean(x).toLowerCase()).join("\n") === b.map((x) => clean(x).toLowerCase()).join("\n");

function numbersIn(text: string): Set<string> {
  return new Set((text.match(NUMBER) ?? []).map((n) => n.replace(/,/g, "")));
}

function inventedNumbers(suggested: string[], allowedText: string): string[] {
  const allowed = numbersIn(allowedText);
  return [...numbersIn(suggested.join(" "))].filter((n) => !allowed.has(n));
}

function sectionRules(section: RewriteSection): string {
  if (section === "summary") {
    return [
      "Return exactly one line: the full rewritten summary.",
      "Length: 30 to 80 words.",
      "Open with the target role as the candidate's professional identity.",
      "Name two or three of the candidate's listed skills.",
      "State the candidate's background and one concrete achievement taken from the resume context.",
      `Leave out filler words such as: ${FILLER}.`,
    ].join("\n");
  }
  const limits = BULLET_LIMITS[section]!;
  return [
    `Return ${limits.min} to ${limits.max} bullet lines for each item, one bullet per line, without bullet symbols.`,
    `Start every bullet with a strong past-tense action verb such as: ${ACTION_VERBS}.`,
    "Each bullet says what was built or done, the technology used when the original names it, and the outcome.",
    section === "experience" ? "Where the original supports it, show ownership or leadership (owned, led, mentored, drove end-to-end)." : "",
    `You may split one long bullet into two, or merge short related bullets, to land in the ${limits.min}-${limits.max} range.`,
  ].filter(Boolean).join("\n");
}

function buildPrompts(req: AtsRewriteRequest): { system: string; user: string } {
  const system = [
    "You rewrite resume content so it scores higher on an ATS while staying truthful.",
    "Rules that are never broken:",
    "- Use only facts present in the item text, the skills list, or the resume context.",
    "- Keep every number, percentage, and metric exactly as written. Never add a number that is not already in the item.",
    "- When a bullet has no number, state the concrete outcome in words instead.",
    "- Never add employers, clients, products, tools, or technologies that are not already given.",
    "- Keep names, dates, and job titles unchanged.",
    "- Weave in job-description keywords only when the item already supports them.",
    "- Skip an item when it already meets every rule; do not return it.",
    'Return JSON only: {"rewrites":[{"id":string,"lines":string[],"rationale":string}]}',
    "rationale is one short sentence naming which ATS checks the rewrite now passes.",
  ].join("\n");

  const user = JSON.stringify({
    section: req.section,
    rules: sectionRules(req.section),
    atsGaps: req.issues,
    targetRole: req.targetRole || undefined,
    skills: req.skills.slice(0, 60),
    resumeContext: req.context || undefined,
    jobDescription: req.jobDescription ? req.jobDescription.slice(0, 3000) : undefined,
    items: req.items.map((item) => ({ id: item.id, label: item.label, lines: item.lines.map(clean).filter(Boolean) })),
  });
  return { system, user };
}

async function defaultGemini(system: string, user: string): Promise<unknown> {
  if (!isGeminiConfigured()) throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  return callGeminiJSON(system, user, modelSchema, { phase: "ats-rewrites" });
}

/** Groq sometimes returns a bare rewrite array instead of `{ rewrites: [...] }`. */
function normalizeModelOutput(raw: unknown): unknown {
  if (Array.isArray(raw)) return { rewrites: raw };
  if (raw && typeof raw === "object" && !("rewrites" in raw)) {
    const o = raw as Record<string, unknown>;
    if (typeof o.id === "string" && Array.isArray(o.lines)) return { rewrites: [raw] };
  }
  return raw;
}

async function defaultGroq(system: string, user: string): Promise<unknown> {
  if (!isGroqConfigured()) throw new Error("GROQ_API_KEY_NOT_CONFIGURED");
  const loose = await callGroqJSON(system, user, z.unknown(), { phase: "ats-rewrites" });
  return normalizeModelOutput(loose);
}

export function isRewriteAiConfigured(): boolean {
  return isGeminiConfigured() || isGroqConfigured();
}

/** Turns the model's answer into safe rewrites: known items only, changed text only, no invented numbers. */
export function acceptRewrites(req: AtsRewriteRequest, raw: unknown): AtsRewriteResult {
  const parsed = modelSchema.parse(normalizeModelOutput(raw));
  const items = new Map(req.items.map((item) => [item.id, item]));
  const limits = BULLET_LIMITS[req.section];
  const rewrites: AtsRewrite[] = [];
  const skipped: AtsRewriteResult["skipped"] = [];
  const seen = new Set<string>();

  for (const r of parsed.rewrites) {
    const item = items.get(r.id);
    if (!item || seen.has(r.id)) continue;
    seen.add(r.id);
    const original = item.lines.map(clean).filter(Boolean);
    let suggested = r.lines.map(clean).filter(Boolean);
    if (req.section === "summary") suggested = suggested.length ? [suggested.join(" ")] : [];
    else if (limits) suggested = suggested.slice(0, limits.max);

    if (!suggested.length) {
      skipped.push({ id: r.id, reason: "empty" });
      continue;
    }
    if (same(original, suggested)) {
      skipped.push({ id: r.id, reason: "unchanged" });
      continue;
    }
    const allowed = [item.label, ...item.lines, req.section === "summary" ? req.context : ""].join(" ");
    const invented = inventedNumbers(suggested, allowed);
    if (invented.length) {
      skipped.push({ id: r.id, reason: `added numbers not in the original (${invented.join(", ")})` });
      continue;
    }
    rewrites.push({ id: r.id, original, suggested, rationale: clean(r.rationale) });
  }
  return { rewrites, skipped };
}

export async function suggestAtsRewrites(
  req: AtsRewriteRequest,
  callers?: { gemini?: RewriteCaller; groq?: RewriteCaller },
): Promise<AtsRewriteResult> {
  const usable = req.items.filter((item) => item.lines.some((line) => clean(line)));
  if (!usable.length) return { rewrites: [], skipped: [] };
  const request = { ...req, items: usable };
  const { system, user } = buildPrompts(request);

  const gemini = callers?.gemini ?? (isGeminiConfigured() ? defaultGemini : null);
  const groq = callers?.groq ?? (isGroqConfigured() ? defaultGroq : null);
  if (!gemini && !groq) throw new Error("AI_PROVIDER_NOT_CONFIGURED");

  let lastError: unknown;
  for (const call of [gemini, groq]) {
    if (!call) continue;
    try {
      return acceptRewrites(request, await call(system, user));
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI_REWRITE_FAILED");
}
