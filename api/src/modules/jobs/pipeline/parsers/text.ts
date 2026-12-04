/**
 * Shared, provider-agnostic text helpers for job parsing.
 */

const ELLIPSIS = "...";

/**
 * Shortens text to at most `max` characters (plus "...") without cutting a
 * word in half. Line breaks inside the kept text are preserved.
 */
export function truncateAtWordBoundary(text: string, max: number): string {
  const trimmed = text.trim();

  if (trimmed.length <= max) {
    return trimmed;
  }

  // Include the char at `max`: if it is whitespace, the word before it fits.
  const window = trimmed.slice(0, max + 1);
  const lastBreak = Math.max(window.lastIndexOf(" "), window.lastIndexOf("\n"), window.lastIndexOf("\t"));

  const kept = lastBreak > 0 ? trimmed.slice(0, lastBreak) : trimmed.slice(0, max);

  return `${kept.trimEnd()}${ELLIPSIS}`;
}
