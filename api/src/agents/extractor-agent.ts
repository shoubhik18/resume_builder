/**
 * ExtractorAgent
 *
 * Responsible for reading uploaded resume files and producing clean,
 * complete extracted text for the Parser Agent.
 */

import { readFile } from "fs/promises";
import path from "path";
import { validateResumeDocument } from "@/services/resume/resume-validator";
import type { DocumentValidationResult } from "@/services/resume/resume-validator";
import {
  assessExtractionQuality,
  extractResumeFromBuffer,
} from "@/services/resume/unified-resume-extractor";

export interface ExtractorOutput {
  text: string;
  pageCount: number;
  embeddedLinks: string[];
  extractionStatus: "complete" | "partial" | "empty" | "suspiciously_short";
  warnings: string[];
  characterCount: number;
  fileType: "pdf" | "docx" | "unknown";
  likelyScanned: boolean;
  validation?: DocumentValidationResult;
}

export { assessExtractionQuality };

/** @deprecated Prefer extractResumeFromBuffer */
export async function extractFromPdfBuffer(buffer: Buffer): Promise<ExtractorOutput> {
  return extractResumeFromBuffer(buffer, "upload.pdf");
}

export async function extractResumeFile(filePath: string): Promise<ExtractorOutput> {
  const buffer = await readFile(filePath);
  const name = path.basename(filePath);
  return extractResumeFromBuffer(buffer, name);
}

export const runExtractorAgent = extractResumeFile;