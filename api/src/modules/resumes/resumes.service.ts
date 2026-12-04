import path from "path";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { isValidDocxHeader } from "@/services/docx-structure-extractor";

export type ResumeUploadValidationResult =
  | { valid: true; kind: "pdf" | "docx" }
  | { valid: false; status: number; error: string; message: string };

export function validateResumeUpload(file?: {
  buffer?: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
}): ResumeUploadValidationResult {
  if (!file || !file.buffer || file.buffer.length === 0) {
    return { valid: false, status: 400, error: "VALIDATION_ERROR", message: "A resume file (PDF or DOCX) is required." };
  }
  const fileSize = file.size ?? file.buffer.length;
  if (fileSize > 10 * 1024 * 1024 || file.buffer.length > 10 * 1024 * 1024) {
    return { valid: false, status: 400, error: "FILE_TOO_LARGE", message: "File exceeds the maximum limit of 10MB." };
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = (file.mimetype || "").toLowerCase();

  if (ext === ".doc") {
    return {
      valid: false,
      status: 400,
      error: "UNSUPPORTED_FILE",
      message: "Legacy .doc files are not supported. Save as .docx and upload again.",
    };
  }

  const isPdfHeader = file.buffer.length >= 5 && file.buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  const isDocxHeader = isValidDocxHeader(file.buffer);

  if (isPdfHeader) {
    if (mime === "application/pdf" || mime === "application/x-pdf" || mime === "") {
      return { valid: true, kind: "pdf" };
    }
    if (mime === "application/octet-stream" && ext === ".pdf") {
      return { valid: true, kind: "pdf" };
    }
    if (!isDocxHeader && ext === ".pdf") {
      return { valid: true, kind: "pdf" };
    }
  }

  if (isDocxHeader && (ext === ".docx" || mime.includes("wordprocessingml") || mime === "application/octet-stream")) {
    return { valid: true, kind: "docx" };
  }

  if (ext === ".docx" && isDocxHeader) {
    return { valid: true, kind: "docx" };
  }

  if (isPdfHeader && ext === ".pdf") {
    return { valid: true, kind: "pdf" };
  }

  return {
    valid: false,
    status: 400,
    error: "INVALID_FILE",
    message:
      "The uploaded file is not a valid PDF (%PDF- header) or DOCX (OpenXML package). Upload a text-based PDF or .docx file.",
  };
}

/** @deprecated use validateResumeUpload */
export type PdfValidationResult = ResumeUploadValidationResult;

export function validatePdfUpload(file?: {
  buffer?: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
}): ResumeUploadValidationResult {
  return validateResumeUpload(file);
}

export class ResumesService {
  async getOwnedResume(resumeId: string, userId: string) {
    const [resume] = await db
      .select({ id: resumes.id })
      .from(resumes)
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId), isNull(resumes.deletedAt)))
      .limit(1);
    return resume ?? null;
  }

  safeStr(val: unknown, maxLen: number, fallback: string = ""): string {
    if (val === null || val === undefined) return fallback.slice(0, maxLen);
    const str = String(val).trim();
    return (str || fallback).slice(0, maxLen);
  }

  safeNullableStr(val: unknown, maxLen: number): string | null {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    return str ? str.slice(0, maxLen) : null;
  }

  isValidPdfHeader(buffer: Buffer): boolean {
    if (!buffer || buffer.length < 5) return false;
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }

  validatePdf(file?: { buffer?: Buffer; originalname?: string; mimetype?: string; size?: number }): ResumeUploadValidationResult {
    return validateResumeUpload(file);
  }
}

export const resumesService = new ResumesService();