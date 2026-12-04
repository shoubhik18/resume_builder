/**
 * Shared resume section heading detection for rule parser and raw-text custom section extraction.
 * Keep patterns in one place so Gemini backfill and deterministic parsing stay aligned.
 */

/** Non-standard headings preserved as custom_sections (original title kept). */
export const CUSTOM_SECTION_HEADING_NAMES =
  "non[- ]?technical skills|soft skills|interpersonal skills|key competencies|volunteer(?:ing)?(?: experience| work)?|publications?|papers?|research(?: papers?)?|extracurricular(?: activities)?|leadership(?: experience)?|interests?(?: & hobbies)?|hobbies|workshops?(?: & seminars)?|patents?|courses?(?:\\s*&\\s*certifications)?|relevant coursework|coursework|trainings?|professional development|moocs?|online courses?|academic projects?|academic experience|seminars?|conferences?";

export const CUSTOM_HEADER_REGEX = new RegExp(
  `^(?:[#*•\\-–—]\\s*)?(${CUSTOM_SECTION_HEADING_NAMES})\\s*[:\\-–—]?$`,
  "i"
);

/** Standard buckets — end a custom section capture when one of these is seen. */
export const STANDARD_HEADER_REGEX =
  /^(?:[#*•\-–—]\s*)?(experience|work experience|professional experience|employment history|education|academic background|projects?|technical skills|skills|certifications?|achievements?|awards?|summary|profile|languages?)\s*[:\-–—]?$/i;

/** Headings we expect to map somewhere in canonical (for fidelity warnings). */
export const TRACKED_HEADING_REGEX = new RegExp(
  `^(?:[#*•\\-–—]\\s*)?(${CUSTOM_SECTION_HEADING_NAMES}|experience|work experience|professional experience|employment history|education|academic background|projects?|technical skills|skills|certifications?|achievements?|awards?|summary|profile|languages?)\\s*[:\\-–—]?$`,
  "i"
);

export function normalizeSectionTitle(raw: string): string {
  const trimmed = raw.trim().replace(/[:\-–—]+$/g, "");
  return trimmed.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function matchCustomSectionHeader(line: string): { title: string } | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const match = trimmed.match(CUSTOM_HEADER_REGEX);
  if (!match?.[1]) return null;
  return { title: normalizeSectionTitle(match[1]) };
}

export function matchStandardSectionHeader(line: string): boolean {
  return STANDARD_HEADER_REGEX.test(line.trim());
}

/** Headings present in raw text (for parser_metadata warnings). */
export function findHeadingsInRawText(rawText: string): string[] {
  if (!rawText?.trim()) return [];
  const found: string[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const tracked = trimmed.match(TRACKED_HEADING_REGEX);
    if (tracked?.[1]) {
      const title = normalizeSectionTitle(tracked[1]);
      if (!found.some((f) => f.toLowerCase() === title.toLowerCase())) found.push(title);
    }
  }
  return found;
}

export function isCoursesSectionTitle(title: string): boolean {
  return /^(courses?|relevant coursework|coursework|trainings?|moocs?|online courses?)$/i.test(title.trim());
}