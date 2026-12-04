import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFParse } from "pdf-parse";

export interface StructuredLine {
  text: string;
  type: "heading" | "bullet" | "paragraph" | "contact";
  page: number;
  x: number;
  y: number;
  fontSize: number;
}

export interface ExtractedStructuredPdf {
  formattedText: string;
  pageCount: number;
  headings: string[];
  bulletPoints: string[];
  lines: StructuredLine[];
  extractorUsed: "pdfjs_structured" | "pdf_parse_fallback";
}

const BULLET_REGEX = /^[\s\u200B\uFEFF]*[•⁃‣◦▪▫–—\*\+\-]\s*/;
const NUMBERED_LIST_REGEX = /^[\s\u200B\uFEFF]*(\d+|[a-zA-Z])[\.\)]\s+/;
const KNOWN_SECTION_HEADERS = /^(?:professional\s+)?experience|work\s+history|employment\s+history|projects?|technical\s+skills?|skills?\s*(?:&|and)?\s*abilities|education|certifications?|achievements?|awards?|summary|professional\s+summary|profile|about\s+me|publications?|coursework|internships?|leadership|extracurricular/i;

/**
 * Normalizes unicode whitespace and removes zero-width artifacts
 */
function cleanTextSegment(text: string): string {
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\t/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function buildLinesFromItems(itemList: any[], pageNum: number): StructuredLine[] {
  const lineBuckets: { y: number; fontSize: number; items: any[] }[] = [];
  const Y_TOLERANCE = 3.5;

  for (const item of itemList) {
    const existing = lineBuckets.find((b) => Math.abs(b.y - item.y) <= Y_TOLERANCE);
    if (existing) {
      existing.items.push(item);
      if (item.fontSize > existing.fontSize) {
        existing.fontSize = item.fontSize;
      }
    } else {
      lineBuckets.push({ y: item.y, fontSize: item.fontSize, items: [item] });
    }
  }

  lineBuckets.sort((a, b) => b.y - a.y);
  const resultLines: StructuredLine[] = [];

  for (const bucket of lineBuckets) {
    bucket.items.sort((a, b) => a.x - b.x);

    let lineStr = "";
    let prevRight = -1;
    let lineStartX = bucket.items[0]?.x || 0;

    for (const it of bucket.items) {
      const gap = prevRight >= 0 ? it.x - prevRight : 0;
      // If there is an abnormally large gap (> 45pt) and not a trailing date, emit previous as a separate line
      const isDateOrMeta = /^(?:\d{4}|present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d{1,2}\/\d{4})/i.test(it.str.trim());
      if (gap > 45 && !isDateOrMeta && lineStr.trim().length > 0) {
        const seg = cleanTextSegment(lineStr);
        if (seg) {
          resultLines.push({
            text: seg,
            type: "paragraph",
            page: pageNum,
            x: lineStartX,
            y: bucket.y,
            fontSize: bucket.fontSize,
          });
        }
        lineStr = it.str;
        lineStartX = it.x;
        prevRight = it.x + it.w;
        continue;
      }

      if (gap > 2.5 && !lineStr.endsWith(" ") && !it.str.startsWith(" ")) {
        lineStr += " ";
      }
      lineStr += it.str;
      prevRight = it.x + it.w;
    }

    const cleaned = cleanTextSegment(lineStr);
    if (!cleaned) continue;

    resultLines.push({
      text: cleaned,
      type: "paragraph",
      page: pageNum,
      x: lineStartX,
      y: bucket.y,
      fontSize: bucket.fontSize,
    });
  }

  return resultLines;
}

/**
 * Extracts text with bounding coordinates from a PDF buffer using pdfjs-dist.
 * Reconstructs lines, preserves wrapped bullet points, identifies headings,
 * and maintains structural spacing without merging unrelated content.
 */
export async function extractStructuredPdf(buffer: Buffer): Promise<ExtractedStructuredPdf> {
  try {
    const doc = await pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;

    const pageCount = doc.numPages || 1;
    const allLines: StructuredLine[] = [];
    const headings: string[] = [];
    const bulletPoints: string[] = [];

    // Analyze pages
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const rawItems = content.items as any[];

      if (!rawItems || rawItems.length === 0) continue;

      // Filter and map items
      const items = rawItems
        .filter((it) => typeof it.str === "string" && it.str.trim().length > 0)
        .map((it) => {
          const fontSize = Math.round(it.height || it.transform[0] || 10);
          return {
            str: it.str,
            x: Math.round(it.transform[4] * 10) / 10,
            y: Math.round(it.transform[5] * 10) / 10,
            w: Math.round((it.width || 0) * 10) / 10,
            fontSize,
          };
        });

      if (items.length === 0) continue;

      // Detect genuine two-column layout by testing for a vertical gutter in the body
      let splitX = 0;
      const maxY = Math.max(...items.map((it) => it.y));
      // Top 75pt on page 1 is typically candidate name/contact info (header)
      const headerThreshold = pageNum === 1 ? maxY - 75 : Infinity;
      const headerItems = items.filter((it) => it.y >= headerThreshold);
      const bodyItems = items.filter((it) => it.y < headerThreshold);

      if (bodyItems.length >= 20) {
        for (let candidateX = 180; candidateX <= 320; candidateX += 10) {
          const leftItems = bodyItems.filter((it) => it.x + it.w <= candidateX);
          const rightItems = bodyItems.filter((it) => it.x >= candidateX + 15);
          const crossing = bodyItems.filter((it) => it.x < candidateX && it.x + it.w > candidateX + 15);

          if (
            leftItems.length >= 15 &&
            rightItems.length >= 15 &&
            crossing.length === 0 &&
            (leftItems.length + rightItems.length) / bodyItems.length >= 0.85
          ) {
            splitX = candidateX;
            break;
          }
        }
      }

      let pageLines: StructuredLine[] = [];
      if (splitX > 0) {
        // Genuine 2-column page:
        // 1. Full-width header items (top of page)
        // 2. Left column items (top-to-bottom)
        // 3. Right column items (top-to-bottom)
        const leftItems = bodyItems.filter((it) => it.x + it.w <= splitX + 5);
        const rightItems = bodyItems.filter((it) => it.x >= splitX + 5);

        const headerLines = buildLinesFromItems(headerItems, pageNum);
        const leftLines = buildLinesFromItems(leftItems, pageNum);
        const rightLines = buildLinesFromItems(rightItems, pageNum);

        pageLines = [...headerLines, ...leftLines, ...rightLines];
      } else {
        // Single-column layout (standard)
        pageLines = buildLinesFromItems(items, pageNum);
      }

      // Calculate median font size for heading heuristics
      const fontSizes = pageLines.map((l) => l.fontSize).sort((a, b) => a - b);
      const medianFont = fontSizes[Math.floor(fontSizes.length / 2)] || 10;

      // Classify line types & reconstruct wrapped bullets
      const reconstructedPageLines: StructuredLine[] = [];

      for (let i = 0; i < pageLines.length; i++) {
        const cur = pageLines[i];
        const isBullet = BULLET_REGEX.test(cur.text) || NUMBERED_LIST_REGEX.test(cur.text);
        const isHeading =
          (cur.fontSize >= medianFont * 1.18 && cur.text.length <= 60 && !isBullet) ||
          (KNOWN_SECTION_HEADERS.test(cur.text) && cur.text.length <= 40);

        if (isHeading) {
          cur.type = "heading";
          headings.push(cur.text);
          reconstructedPageLines.push(cur);
          continue;
        }

        if (isBullet) {
          cur.type = "bullet";
          // Normalize bullet prefix to standard bullet
          const bulletClean = cur.text.replace(BULLET_REGEX, "• ").replace(NUMBERED_LIST_REGEX, "• ");
          cur.text = bulletClean.startsWith("• ") ? bulletClean : `• ${bulletClean}`;
          reconstructedPageLines.push(cur);
          continue;
        }

        // Check if this line is a wrapped continuation of the previous bullet
        const prev = reconstructedPageLines[reconstructedPageLines.length - 1];
        if (
          prev &&
          prev.type === "bullet" &&
          !isHeading &&
          !isBullet &&
          Math.abs(prev.y - cur.y) <= 22 && // Within reasonable line spacing
          !cur.text.endsWith(":") // Not a label like "Technologies:"
        ) {
          // Wrapped continuation line of the bullet!
          prev.text = `${prev.text} ${cur.text}`;
          continue;
        }

        // Otherwise normal paragraph
        cur.type = "paragraph";
        reconstructedPageLines.push(cur);
      }

      for (const line of reconstructedPageLines) {
        if (line.type === "bullet") {
          bulletPoints.push(line.text);
        }
      }

      allLines.push(...reconstructedPageLines);
    }

    // Build formattedText maintaining logical section boundaries
    const formattedParagraphs: string[] = [];
    let currentBlock = "";
    let prevType: StructuredLine["type"] | null = null;

    for (const line of allLines) {
      if (line.type === "heading") {
        if (currentBlock) {
          formattedParagraphs.push(currentBlock.trim());
          currentBlock = "";
        }
        formattedParagraphs.push(`\n${line.text}\n`);
        prevType = "heading";
        continue;
      }

      if (line.type === "bullet") {
        if (prevType !== "bullet" && currentBlock) {
          formattedParagraphs.push(currentBlock.trim());
          currentBlock = "";
        }
        formattedParagraphs.push(line.text);
        prevType = "bullet";
        continue;
      }

      // Paragraph
      if (prevType === "bullet") {
        formattedParagraphs.push(line.text);
        prevType = "paragraph";
        continue;
      }

      if (currentBlock) {
        currentBlock += `\n${line.text}`;
      } else {
        currentBlock = line.text;
      }
      prevType = "paragraph";
    }

    if (currentBlock) {
      formattedParagraphs.push(currentBlock.trim());
    }

    const formattedText = formattedParagraphs.join("\n").replace(/\n{3,}/g, "\n\n").trim();

    return {
      formattedText,
      pageCount,
      headings,
      bulletPoints,
      lines: allLines,
      extractorUsed: "pdfjs_structured",
    };
  } catch (error) {
    console.warn("[PdfStructureExtractor] pdfjs extraction failed, falling back to pdf-parse:", error);
    return fallbackToPdfParse(buffer);
  }
}

/**
 * Fallback extractor using existing pdf-parse implementation
 */
async function fallbackToPdfParse(buffer: Buffer): Promise<ExtractedStructuredPdf> {
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  await parser.destroy().catch(() => undefined);

  let raw = (result.text || "").trim();
  const pageCount = Array.isArray(result.pages) && result.pages.length > 0 ? result.pages.length : 1;

  if (Array.isArray(result.pages) && result.pages.length > 0) {
    const pageTexts = result.pages.map((p: any) => (p.text || "").trim()).filter(Boolean);
    const combined = pageTexts.join("\n\n").trim();
    if (combined.length > raw.length) {
      raw = combined;
    }
  }

  const rawLines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const headings: string[] = [];
  const bulletPoints: string[] = [];
  const lines: StructuredLine[] = [];

  for (const l of rawLines) {
    if (BULLET_REGEX.test(l)) {
      bulletPoints.push(l);
      lines.push({ text: l, type: "bullet", page: 1, x: 0, y: 0, fontSize: 10 });
    } else if (KNOWN_SECTION_HEADERS.test(l) && l.length <= 40) {
      headings.push(l);
      lines.push({ text: l, type: "heading", page: 1, x: 0, y: 0, fontSize: 14 });
    } else {
      lines.push({ text: l, type: "paragraph", page: 1, x: 0, y: 0, fontSize: 10 });
    }
  }

  return {
    formattedText: raw,
    pageCount,
    headings,
    bulletPoints,
    lines,
    extractorUsed: "pdf_parse_fallback",
  };
}
