import mammoth from "mammoth";

export interface ExtractedStructuredDocx {
  formattedText: string;
  pageCount: number;
  headings: string[];
  bulletPoints: string[];
  embeddedLinks: string[];
  extractorUsed: "mammoth_structured";
}

const BULLET_REGEX = /^[\s\u200B\uFEFF]*[•⁃‣◦▪▫–—\*\+\-]\s+/;
const NUMBERED_LIST_REGEX = /^[\s\u200B\uFEFF]*(\d+|[a-zA-Z])[\.\)]\s+/;
const KNOWN_SECTION_HEADERS = /^(?:professional\s+)?experience|work\s+history|employment\s+history|projects?|technical\s+skills?|skills?\s*(?:&|and)?\s*abilities|education|certifications?|achievements?|awards?|summary|professional\s+summary|profile|about\s+me|publications?|coursework|internships?|leadership|extracurricular/i;
const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"')]+|(?:linkedin\.com\/(?:in|company)\/[^\s<>"')]+)|(?:github\.com\/[^\s<>"')]+)/gi;

/**
 * Validates whether a buffer matches the OpenXML / ZIP signature of a .docx file (PK\x03\x04).
 */
export function isValidDocxHeader(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 4) return false;
  return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
}

/**
 * Extracts links from HTML and text
 */
function extractDocxLinks(html: string, rawText: string): string[] {
  const links = new Set<string>();

  // Extract from HTML href attributes
  const hrefRegex = /href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const url = match[1]?.trim();
    if (url && (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("mailto:"))) {
      if (!url.startsWith("mailto:") && !url.includes("#footnote")) {
        links.add(url);
      }
    }
  }

  // Extract raw URLs from text
  const rawMatches = rawText.match(URL_REGEX) || [];
  for (const item of rawMatches) {
    let clean = item.replace(/[.,;:]$/, "").trim();
    if (clean.startsWith("www.")) {
      clean = `https://${clean}`;
    } else if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      clean = `https://${clean}`;
    }
    links.add(clean);
  }

  return Array.from(links);
}

/**
 * Converts HTML from Mammoth into clean, structured resume text with headings and bullets
 */
function htmlToStructuredText(html: string): { formattedText: string; headings: string[]; bulletPoints: string[] } {
  const headings: string[] = [];
  const bulletPoints: string[] = [];

  // Replace heading tags with clear markers
  let processed = html
    .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, (_match, content) => {
      const clean = content.replace(/<[^>]+>/g, "").trim();
      if (clean) headings.push(clean);
      return `\n\n###HEADING###${clean}\n\n`;
    })
    // Replace list items with standard bullet symbol
    .replace(/<li[^>]*>(.*?)<\/li>/gi, (_match, content) => {
      const clean = content.replace(/<[^>]+>/g, "").trim();
      if (clean) bulletPoints.push(clean);
      return `\n• ${clean}\n`;
    })
    // Replace table cells and rows
    .replace(/<\/td>\s*<td[^>]*>/gi, " | ")
    .replace(/<\/tr>/gi, "\n")
    // Replace paragraph endings and breaks with newlines
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    // Strip remaining tags
    .replace(/<[^>]+>/g, "")
    // Decode common HTML entities
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Normalize lines
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const lines = processed.split("\n");
  const cleanedLines: string[] = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("###HEADING###")) {
      const hText = line.replace("###HEADING###", "").trim();
      if (hText) {
        cleanedLines.push("");
        cleanedLines.push(hText.toUpperCase());
        cleanedLines.push("");
      }
      continue;
    }

    if (BULLET_REGEX.test(line)) {
      const cleanBullet = line.replace(BULLET_REGEX, "").trim();
      if (cleanBullet) {
        cleanedLines.push(`• ${cleanBullet}`);
        if (!bulletPoints.includes(cleanBullet)) {
          bulletPoints.push(cleanBullet);
        }
      }
      continue;
    }

    if (NUMBERED_LIST_REGEX.test(line)) {
      const cleanNumbered = line.replace(NUMBERED_LIST_REGEX, "").trim();
      if (cleanNumbered) {
        cleanedLines.push(`• ${cleanNumbered}`);
        if (!bulletPoints.includes(cleanNumbered)) {
          bulletPoints.push(cleanNumbered);
        }
      }
      continue;
    }

    // Check if line looks like a known section header
    if (KNOWN_SECTION_HEADERS.test(line) && line.length < 50) {
      if (!headings.includes(line)) headings.push(line);
      cleanedLines.push("");
      cleanedLines.push(line);
      cleanedLines.push("");
      continue;
    }

    cleanedLines.push(line);
  }

  // Compress consecutive blank lines
  const formattedText = cleanedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { formattedText, headings, bulletPoints };
}

/**
 * Extracts structured content, headings, bullet points, and hyperlinks from a DOCX buffer
 */
export async function extractStructuredDocx(buffer: Buffer): Promise<ExtractedStructuredDocx> {
  const [htmlResult, rawResult] = await Promise.all([
    mammoth.convertToHtml({ buffer }).catch(() => ({ value: "" })),
    mammoth.extractRawText({ buffer }).catch(() => ({ value: "" })),
  ]);

  const html = htmlResult.value || "";
  const rawText = rawResult.value || "";

  const { formattedText, headings, bulletPoints } = htmlToStructuredText(html);
  const finalText = formattedText.length > 50 ? formattedText : rawText.trim();
  const embeddedLinks = extractDocxLinks(html, rawText);

  // Estimate page count: 1 page is ~3000 characters or ~450 words
  const charCount = finalText.length;
  const pageCount = Math.max(1, Math.ceil(charCount / 2800));

  return {
    formattedText: finalText,
    pageCount,
    headings,
    bulletPoints,
    embeddedLinks,
    extractorUsed: "mammoth_structured",
  };
}

