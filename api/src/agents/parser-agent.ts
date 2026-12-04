/**
 * ParserAgent
 *
 * Converts extracted resume text into a validated CanonicalResume JSON.
 * Wraps grok-resume-parser.ts with a clean agent interface.
 * Orchestrates: Grok -> Gemini fallback -> rule-based fallback.
 * Validates output via Zod CanonicalResumeSchema.
 * Never invents missing information.
 */

import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { parseResumeWithGrok, analyzeExtractionQuality, ExtractionMetadata, RESUME_EXTRACTION_SYSTEM_PROMPT } from "@/services/parsing/grok-resume-parser";
import type { ExtractorOutput } from "./extractor-agent";

export { RESUME_EXTRACTION_SYSTEM_PROMPT };

export interface ParserAgentInput {
  extractorOutput: ExtractorOutput;
}

export interface ParserAgentOutput {
  canonical: CanonicalResume;
  parserUsed: "gemini" | "groq" | "rule_fallback";
  extractionMetadata: ExtractionMetadata;
  valid: boolean;
  validationErrors: string[];
  warnings: string[];
}

/**
 * Run the Parser Agent on extracted resume text.
 * Validates the resulting canonical resume with Zod.
 */
export async function runParserAgent(input: ParserAgentInput): Promise<ParserAgentOutput> {
  const { extractorOutput } = input;
  const warnings: string[] = [...extractorOutput.warnings];

  // Build extraction metadata for downstream services
  const extractionMetadata = analyzeExtractionQuality(
    extractorOutput.text,
    extractorOutput.pageCount
  );

  // If the document is empty, return early without wasting API calls
  if (extractorOutput.extractionStatus === "empty") {
    console.warn("[ParserAgent] Empty extraction. Returning empty canonical resume.");
    const { canonical } = await parseResumeWithGrok("", 1, []);
    return {
      canonical,
      parserUsed: "rule_fallback",
      extractionMetadata,
      valid: false,
      validationErrors: ["No text could be extracted from the uploaded file."],
      warnings,
    };
  }

  if (extractorOutput.likelyScanned) {
    warnings.push(
      "This document appears to be a scanned PDF. The extracted text may be incomplete or incorrectly ordered. Consider uploading a text-layer PDF for best results."
    );
  }

  // Run the existing Grok -> Gemini -> fallback chain
  const { canonical, parserUsed } = await parseResumeWithGrok(
    extractorOutput.text,
    extractorOutput.pageCount,
    extractorOutput.embeddedLinks
  );

  // Validate the output with Zod
  const zodResult = CanonicalResumeSchema.safeParse(canonical);
  const validationErrors: string[] = [];

  if (!zodResult.success) {
    const issues = zodResult.error.issues.slice(0, 10);
    validationErrors.push(
      ...issues.map((i) => `${i.path.join(".")}: ${i.message}`)
    );
    console.warn("[ParserAgent] Zod validation found issues:", validationErrors);
  }

  // Collect parser warnings
  if (canonical.parser_metadata?.warnings?.length) {
    warnings.push(...canonical.parser_metadata.warnings);
  }

  if (canonical.needsReview) {
    warnings.push(
      "Some resume fields were uncertain and should be reviewed: candidate name or key sections may need verification."
    );
  }

  const missingCritical: string[] = [];
  if (!canonical.contact_information?.full_name?.value) missingCritical.push("candidate name");
  if (!canonical.education?.length) missingCritical.push("education");
  if (!canonical.professional_experience?.length && !canonical.internship_experience?.length && !canonical.projects?.length) {
    missingCritical.push("experience / projects");
  }
  if (missingCritical.length > 0) {
    warnings.push(`The following sections could not be parsed from your resume: ${missingCritical.join(", ")}. Please add them manually.`);
  }

  console.log(
    `[ParserAgent] Complete. parser=${parserUsed} ` +
    `name=${canonical.contact_information?.full_name?.value || "NONE"} ` +
    `edu=${canonical.education?.length || 0} ` +
    `exp=${canonical.professional_experience?.length || 0} ` +
    `intern=${canonical.internship_experience?.length || 0} ` +
    `proj=${canonical.projects?.length || 0} ` +
    `skills=${canonical.skills?.normalized?.length || 0} ` +
    `validationErrors=${validationErrors.length}`
  );

  return {
    canonical,
    parserUsed,
    extractionMetadata,
    valid: validationErrors.length === 0,
    validationErrors,
    warnings,
  };
}
