import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import type { HeadingHit } from "./headings";
import type { SectionKind } from "./keywords";

export type Section = { kind: SectionKind; title: string; headingId: number; keyword: boolean; lines: ExtractedLine[] };

/**
 * Groups lines under the nearest heading above them. The extractor already emits a two-column page
 * one column at a time (left column top to bottom, then the right), so a sidebar never interleaves
 * with the main column here. A heading that repeats an earlier kind on a later page continues it.
 */
export function segment(lines: ExtractedLine[], headings: HeadingHit[]): { profile: ExtractedLine[]; sections: Section[] } {
  if (!headings.length) return { profile: [...lines], sections: [] };
  const first = headings[0].lineId;
  const profile = lines.filter((l) => l.id < first);
  const sections: Section[] = headings.map((h, i) => {
    const end = headings[i + 1]?.lineId ?? lines.length;
    return { kind: h.kind, title: h.title, headingId: h.lineId, keyword: h.keyword, lines: lines.filter((l) => l.id > h.lineId && l.id < end) };
  });
  // A right-aligned date printed on the heading row can land just above the heading; it belongs to the first entry below.
  for (let i = 0; i + 1 < sections.length; i++) {
    const last = sections[i].lines[sections[i].lines.length - 1];
    const next = sections[i + 1];
    if (!last || !ENTRY_KINDS.has(next.kind) || !next.lines.length || !isDateOnly(last)) continue;
    if (next.lines.slice(0, 2).some((l) => findDateRange(l.text))) continue;
    sections[i].lines.pop();
    next.lines.splice(1, 0, last);
  }
  return { profile, sections };
}

const ENTRY_KINDS = new Set<SectionKind>(["experience", "internships", "projects", "education"]);
const isDateOnly = (l: ExtractedLine) => {
  const range = findDateRange(l.text);
  return Boolean(range) && !/\p{L}/u.test(l.text.replace(range!.text, "").replace(/\b(?:present|current)\b/gi, ""));
};
