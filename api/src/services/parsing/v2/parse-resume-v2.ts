import { env } from "@/config/env";
import { ensureCoverage, parseLocal, predictLineHints, type LocalParse } from "../local";
import { extractDocument } from "./extract";
import { formatLinesForPrompt } from "./normalize-lines";
import { ParseSchema, type LLMParse } from "./schema";
import { SYSTEM_PROMPT } from "./prompt";
import { availableProviders, callJson, stripFences, type Provider } from "./llm-client";
import { autoAttachMissing, buildFeedback, checkAssignments, findUngrounded, orderWarnings, type AssignmentCheck } from "./validate";
import { assemble, type ParsedResumeV2, type V2ParserLabel } from "./assemble";
import { buildIssues } from "./issues";
import type { ExtractedDocument } from "./types";

export const PARSER_VERSION = "v2.1.0";

type Candidate = { parsed: LLMParse; provider: Provider; attempts: number; check: AssignmentCheck; ungrounded: string[]; penalty: number };

export type ParseV2Options = { aiReview?: boolean; confidenceThreshold?: number };

const penaltyOf = (check: AssignmentCheck, ungrounded: string[]) =>
  check.missing.length + 3 * check.duplicates.length + 2 * check.outOfRange.length + 5 * ungrounded.length;

async function runAiReview(doc: ExtractedDocument, providers: Provider[]): Promise<{ best: Candidate | null; attempts: number }> {
  const user = `Resume lines (ids 0 to ${doc.lines.length - 1}):\n${formatLinesForPrompt(doc.lines)}`;
  let best: Candidate | null = null;
  let attempts = 0;

  outer: for (const provider of providers) {
    let feedback = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      attempts++;
      try {
        const raw = await callJson(provider, SYSTEM_PROMPT, user + feedback);
        const parsed = autoAttachMissing(ParseSchema.parse(JSON.parse(stripFences(raw))), doc.lines);
        const check = checkAssignments(parsed, doc.lines.length);
        const ungrounded = findUngrounded(parsed, doc.lines);
        const penalty = penaltyOf(check, ungrounded);
        if (!best || penalty < best.penalty) best = { parsed, provider, attempts, check, ungrounded, penalty };
        if (check.ok && ungrounded.length < 2) break outer;
        feedback = buildFeedback(check, ungrounded);
      } catch (err) {
        console.error(`[ResumeParserV2] ${provider} attempt ${attempt} failed:`, (err as Error).message);
        feedback = `\n\nYour previous output was not valid for the required JSON shape (${(err as Error).message.slice(0, 200)}). Return ONLY valid JSON.`;
      }
    }
  }
  return { best, attempts };
}

function finalize(
  parsed: LLMParse,
  doc: ExtractedDocument,
  parser: V2ParserLabel,
  attempts: number,
  warnings: string[],
  local: LocalParse,
  aiReason: string | null,
): ParsedResumeV2 {
  const result = assemble(parsed, doc, { parser, attempts, parserVersion: PARSER_VERSION }, warnings);
  result.meta.localConfidence = local.confidence.overall;
  result.meta.localReasons = local.confidence.reasons;
  result.meta.aiReason = aiReason;
  result.assignment = parsed;
  result.issues = buildIssues(result);
  result.needsReview = result.issues.some((i) => i.severity === "high");
  return result;
}

/**
 * The local engine parses every resume first, with no tokens. AI is asked only when the local result
 * has low confidence, and its answer is used only when it is valid and better. If AI fails, the local
 * result is returned, so a resume with readable text always parses.
 */
export async function parseResumeV2(buffer: Buffer, kind: "pdf" | "docx", options: ParseV2Options = {}): Promise<ParsedResumeV2 | null> {
  const doc = await extractDocument(buffer, kind);
  if (doc.lines.length < 5) return null;

  const hints = await predictLineHints(doc.lines).catch(() => null);
  const local = parseLocal(doc, hints);
  const threshold = options.confidenceThreshold ?? env.resumeLocalConfidence;
  const aiReview = options.aiReview ?? env.resumeParserAiReview;
  const providers = availableProviders();
  const overall = local.confidence.overall;

  if (!aiReview || providers.length === 0 || overall >= threshold) {
    return finalize(local.parse, doc, "v2-local", 0, [], local, null);
  }

  let aiReason = `local confidence ${overall} below ${threshold}${local.confidence.reasons.length ? `: ${local.confidence.reasons.join("; ")}` : ""}`;
  const { best, attempts } = await runAiReview(doc, providers).catch((err) => {
    console.error("[ResumeParserV2] AI review failed:", (err as Error).message);
    return { best: null, attempts: 0 };
  });
  const localCheck = checkAssignments(local.parse, doc.lines.length);
  const localPenalty = penaltyOf(localCheck, findUngrounded(local.parse, doc.lines)) + Math.round((1 - overall) * 10);

  if (best && best.check.ok && best.ungrounded.length < 2 && best.penalty < localPenalty) {
    ensureCoverage(best.parsed, doc.lines);
    const warnings = [
      ...orderWarnings(best.parsed),
      ...(best.ungrounded.length ? [`ungrounded values: ${best.ungrounded.join("; ")}`] : []),
    ];
    return finalize(best.parsed, doc, best.provider === "gemini" ? "v2-local+gemini" : "v2-local+groq", attempts, warnings, local, aiReason);
  }

  aiReason += best ? "; the AI result was not better, kept the local result" : "; AI did not answer, kept the local result";
  return finalize(local.parse, doc, "v2-local", attempts, [], local, aiReason);
}
