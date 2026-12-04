/**
 * Provider-agnostic years-of-experience parsing.
 */

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
};

const NUMBER = `\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")}`;

// "5 years", "5+ years", "3-5 years", "two years", "10 yrs" — not "years old".
const YEARS = new RegExp(
  `(?<![\\d.])(${NUMBER})(?:\\s*\\+)?(?:\\s*(?:-|–|to)\\s*(?:${NUMBER}))?\\s*\\+?\\s*(?:years?|yrs?)\\b(?!\\s+old)`,
  "i",
);

function toNumber(token: string): number {
  return NUMBER_WORDS[token.toLowerCase()] ?? Number.parseInt(token, 10);
}

/**
 * The years of experience a list of qualification lines asks for.
 *
 * Per line, the FIRST number is the primary requirement ("3-5 years" -> 3;
 * "8 years, or 6 years with an advanced degree" -> 8). Across lines the
 * largest primary requirement wins. Undefined when no line states years.
 */
export function parseYearsOfExperience(lines: readonly string[]): number | undefined {
  let best: number | undefined;

  for (const line of lines) {
    const match = line.match(YEARS);

    if (!match?.[1]) continue;

    const years = toNumber(match[1]);

    if (best === undefined || years > best) {
      best = years;
    }
  }

  return best;
}
