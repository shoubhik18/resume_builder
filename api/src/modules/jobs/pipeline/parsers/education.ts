/**
 * Provider-agnostic education parsing.
 */

const DEGREE_WORDS =
  /\b(bachelor|master|doctorate|doctoral|ph\.?\s?d|mba|associate'?s degree|degree|diploma|equivalent practical experience)/i;

// Abbreviations are matched case-sensitively so "ms" in prose does not count.
const DEGREE_ABBREVIATIONS = /\b(BS|MS|BA|MA|BSc|MSc|BEng|MEng|BTech|MTech|PhD|MBA)\b(?!\s+(?:Office|Excel|Word|Teams))/;

// A line that leads with years is an experience requirement, even when it
// mentions "an advanced degree" as an alternative.
const LEADS_WITH_YEARS = /^\s*(?:at least\s+)?(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\+?\s*(?:years?|yrs?)\b/i;

/**
 * The first qualification line that actually names a degree. Position in the
 * list is irrelevant: the first bullet is often an experience line.
 * Undefined when no line names a degree.
 */
export function parseEducation(lines: readonly string[]): string | undefined {
  return lines.find(
    (line) =>
      !LEADS_WITH_YEARS.test(line) &&
      (DEGREE_WORDS.test(line) || DEGREE_ABBREVIATIONS.test(line)),
  );
}
