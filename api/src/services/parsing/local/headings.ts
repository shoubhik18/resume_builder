import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import { COMPANY_RE, ROLE_RE, TECH_LABEL_RE, matchSectionKeyword, type SectionKind } from "./keywords";
import type { LineHints } from "./line-model";

export type HeadingHit = { lineId: number; kind: SectionKind; title: string; keyword: boolean };

const style = (l: ExtractedLine) => `${l.bold ? "B" : ""}${l.caps ? "C" : ""}${l.sizeRel > 0 ? "G" : ""}`;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function looksLikeHeadingText(l: ExtractedLine): boolean {
  const text = l.text.trim();
  if (l.bullet || text.length > 60) return false;
  if (words(text) > 6 && !(l.caps && matchSectionKeyword(text))) return false;
  if (/[@\d]|https?:|www\./i.test(text)) return false;
  if (findDateRange(text)) return false;
  return /[A-Za-z]/.test(text);
}

/** A line written as "Label: content" whose label is a section name, for example "Technical Skills: Python, SQL". */
export function inlineSection(text: string): SectionKind | null {
  const m = text.match(/^\s*([A-Za-z][A-Za-z &/-]{2,40})\s*[:：]\s*\S/);
  if (!m) return null;
  const kind = matchSectionKeyword(m[1]);
  return kind === "skills" || kind === "languages" ? kind : null;
}

/**
 * Headings are found in two passes, the way a reader does it: first the lines that name a known section,
 * then lines that share the visual style of those headings (bold, caps, larger) and read like a title.
 */
export function detectHeadings(lines: ExtractedLine[], hints?: LineHints | null): HeadingHit[] {
  const hits = new Map<number, HeadingHit>();
  for (const l of lines) {
    if (!looksLikeHeadingText(l)) continue;
    const kind = matchSectionKeyword(l.text);
    if (kind) hits.set(l.id, { lineId: l.id, kind, title: l.text.trim().replace(/[:：]\s*$/, ""), keyword: true });
  }

  const known = [...hits.values()].map((h) => lines[h.lineId]);
  const styleCount = new Map<string, number>();
  for (const l of known) styleCount.set(style(l), (styleCount.get(style(l)) ?? 0) + 1);
  const signature = [...styleCount].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const firstKnown = known.length ? Math.min(...known.map((l) => l.id)) : Infinity;

  for (const l of lines) {
    if (hits.has(l.id) || !looksLikeHeadingText(l)) continue;
    const prob = hints?.get(l.id)?.heading ?? null;
    const styled = signature !== "" && signature !== "B" ? style(l) === signature : signature === "B" && l.bold && (l.caps || l.sizeRel > 0);
    const modelSays = prob != null && prob >= 0.85;
    if (!styled && !modelSays) continue;
    if (prob != null && prob < 0.15) continue;
    if (l.id < firstKnown && !modelSays) continue;
    const next = lines[l.id + 1];
    if (!next) continue;
    if (TECH_LABEL_RE.test(next.text) || findDateRange(next.text)?.start) continue;
    if (ROLE_RE.test(l.text) || COMPANY_RE.test(l.text)) continue;
    if (words(l.text) > 4) continue;
    hits.set(l.id, { lineId: l.id, kind: "custom", title: l.text.trim().replace(/[:：]\s*$/, ""), keyword: false });
  }

  return [...hits.values()].sort((a, b) => a.lineId - b.lineId);
}
