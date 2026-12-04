import path from "path";
import { extractStructuredPdf } from "@/services/pdf-structure-extractor";
import { extractStructuredDocx, isValidDocxHeader } from "@/services/docx-structure-extractor";
import { extractPdfEmbeddedLinks } from "@/services/pdf/pdf-link-extractor";
import { validateResumeDocument } from "@/services/resume/resume-validator";
import type { ExtractorOutput } from "@/agents/extractor-agent";

export type ResumeUploadKind = "pdf" | "docx";

export function detectResumeUploadKind(
  buffer: Buffer,
  originalName: string
): ResumeUploadKind | null {
  const ext = path.extname(originalName || "").toLowerCase();
  if (ext === ".doc") return null;
  if (ext === ".docx" || (isValidDocxHeader(buffer) && ext !== ".pdf")) {
    if (isValidDocxHeader(buffer)) return "docx";
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "pdf";
  }
  if (ext === ".pdf") return "pdf";
  if (ext === ".docx" && isValidDocxHeader(buffer)) return "docx";
  return null;
}

export async function assessExtractionQuality(
  text: string,
  pageCount: number,
  fileType: "pdf" | "docx" | "unknown"
): Promise<{
  status: ExtractorOutput["extractionStatus"];
  warnings: string[];
  likelyScanned: boolean;
}> {
  const trimmed = text.trim();
  const len = trimmed.length;
  const warnings: string[] = [];
  let status: ExtractorOutput["extractionStatus"] = "complete";
  let likelyScanned = false;

  if (len === 0) {
    status = "empty";
    if (fileType === "pdf") {
      warnings.push(
        "No extractable text found in the PDF. This may be a scanned image-based PDF. Please upload a text-layer PDF or paste your resume text."
      );
      likelyScanned = true;
    } else {
      warnings.push("The document appears to be empty or could not be read.");
    }
    return { status, warnings, likelyScanned };
  }

  if (fileType === "pdf" && pageCount >= 1) {
    const words = trimmed.split(/\s+/).filter((w) => w.length > 2);
    const wordsPerPage = words.length / pageCount;
    if (wordsPerPage < 30) {
      likelyScanned = true;
      warnings.push(
        `This PDF may contain images rather than selectable text (~${Math.round(wordsPerPage)} words/page). If sections are missing, upload a text-layer PDF.`
      );
    }
  }

  if (pageCount > 1 && len < 200 * pageCount) {
    status = "suspiciously_short";
    warnings.push(
      `Extraction yielded only ${len} characters across ${pageCount} pages, which is unusually short.`
    );
  }

  const commonSections = ["experience", "education", "skills", "projects", "summary", "objective"];
  const lowerText = trimmed.toLowerCase();
  const foundSections = commonSections.filter((sec) => lowerText.includes(sec));
  if (foundSections.length < 2 && len > 300) {
    if (status === "complete") status = "partial";
    warnings.push(
      `Only ${foundSections.length} standard resume section heading(s) found (${foundSections.join(", ") || "none"}). The document layout may be non-standard.`
    );
  }

  return { status, warnings, likelyScanned };
}

async function extractPdfFlatFallback(buffer: Buffer): Promise<Pick<ExtractorOutput, "text" | "pageCount" | "embeddedLinks">> {
  const { PDFParse } = await import("pdf-parse");
  const embeddedLinks = extractPdfEmbeddedLinks(buffer);
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  await parser.destroy().catch(() => undefined);
  let text = (result.text || "").trim();
  const pageCount = Array.isArray(result.pages) && result.pages.length > 0 ? result.pages.length : 1;
  if (Array.isArray(result.pages) && result.pages.length > 0) {
    const pageTexts = result.pages.map((p: any) => (p.text || "").trim()).filter(Boolean);
    const combined = pageTexts.join("\n\n").trim();
    if (combined.length > text.length) text = combined;
  }
  return { text, pageCount, embeddedLinks };
}

/**
 * Single production entry point: structured PDF (pdfjs) or DOCX (mammoth), with PDF flat fallback.
 */
export async function extractResumeFromBuffer(
  buffer: Buffer,
  originalName: string
): Promise<ExtractorOutput> {
  const kind = detectResumeUploadKind(buffer, originalName);

  if (kind === null) {
    const ext = path.extname(originalName || "").toLowerCase();
    const message =
      ext === ".doc"
        ? "Legacy .doc files are not supported. Save the resume as .docx and upload again."
        : `Unsupported file type: ${ext || "unknown"}. Upload a PDF or DOCX resume.`;
    return {
      text: "",
      pageCount: 1,
      embeddedLinks: [],
      extractionStatus: "empty",
      warnings: [message],
      characterCount: 0,
      fileType: "unknown",
      likelyScanned: false,
      validation: validateResumeDocument(""),
    };
  }

  try {
    if (kind === "docx") {
      const structured = await extractStructuredDocx(buffer);
      const text = (structured.formattedText || "").replace(/\u0000/g, "").trim();
      const { status, warnings, likelyScanned } = await assessExtractionQuality(
        text,
        structured.pageCount,
        "docx"
      );
      return {
        text,
        pageCount: structured.pageCount,
        embeddedLinks: structured.embeddedLinks,
        extractionStatus: status,
        warnings,
        characterCount: text.length,
        fileType: "docx",
        likelyScanned,
        validation: validateResumeDocument(text, originalName),
      };
    }

    const structured = await extractStructuredPdf(buffer);
    const embeddedLinks = extractPdfEmbeddedLinks(buffer);
    let text = (structured.formattedText || "").replace(/\u0000/g, "").trim();

    const { status, warnings, likelyScanned } = await assessExtractionQuality(
      text,
      structured.pageCount,
      "pdf"
    );
    return {
      text,
      pageCount: structured.pageCount,
      embeddedLinks,
      extractionStatus: status,
      warnings,
      characterCount: text.length,
      fileType: "pdf",
      likelyScanned,
      validation: validateResumeDocument(text),
    };
  } catch (err: any) {
    if (kind === "pdf") {
      try {
        const flat = await extractPdfFlatFallback(buffer);
        const text = flat.text.replace(/\u0000/g, "").trim();
        const { status, warnings, likelyScanned } = await assessExtractionQuality(
          text,
          flat.pageCount,
          "pdf"
        );
        return {
          text,
          pageCount: flat.pageCount,
          embeddedLinks: flat.embeddedLinks,
          extractionStatus: status,
          warnings: [...warnings, "Used basic PDF text extraction after structured parse failed."],
          characterCount: text.length,
          fileType: "pdf",
          likelyScanned,
          validation: validateResumeDocument(text),
        };
      } catch {
        // fall through to empty
      }
    }
    return {
      text: "",
      pageCount: 1,
      embeddedLinks: [],
      extractionStatus: "empty",
      warnings: [`Extraction failed: ${err?.message || "Unknown error"}.`],
      characterCount: 0,
      fileType: kind,
      likelyScanned: false,
      validation: validateResumeDocument(""),
    };
  }
}