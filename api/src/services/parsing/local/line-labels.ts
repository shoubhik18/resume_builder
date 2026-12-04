import type { ExtractedLine } from "../v2/types";
import type { LLMParse } from "../v2/schema";
import type { SourceLine } from "../v2/assemble";
import { lineFeatures, type LineLabel } from "./line-features";

/** The role each line played in a finished parse. Lines the parse never placed count as "other". */
export function labelsFromAssignment(p: LLMParse, lineIds: number[]): Map<number, LineLabel> {
  const labels = new Map<number, LineLabel>(lineIds.map((id) => [id, "other"]));
  const mark = (ids: number[] | undefined, label: LineLabel) => {
    for (const id of ids ?? []) if (labels.has(id)) labels.set(id, label);
  };
  mark(p.contact.contactLineIds, "contact");
  mark(p.summaryLineIds, "summary");
  for (const e of [...p.experience, ...p.education]) {
    mark(e.headerLineIds, "entry_header");
    mark(e.bulletLineIds, "bullet");
  }
  for (const e of p.projects) {
    mark(e.headerLineIds, "entry_header");
    mark(e.techLineIds, "tech");
    mark(e.bulletLineIds, "bullet");
  }
  for (const s of p.skills) mark(s.lineIds, "skill");
  for (const s of p.languages) mark(s.lineIds, "skill");
  for (const s of [...p.certifications, ...p.achievements, ...p.customSections]) mark(s.lineIds, "bullet");
  mark(p.sectionHeadingLineIds, "heading");
  mark(p.ignoredLineIds, "other");
  return labels;
}

/** Rebuilds layout lines from a saved parse_result. Older rows without layout fields get neutral defaults. */
export function sourceToExtracted(lines: SourceLine[]): ExtractedLine[] {
  return lines.map((l) => ({
    id: l.id,
    text: l.text,
    bullet: l.bullet,
    page: l.page,
    bold: l.bold ?? false,
    caps: l.caps ?? false,
    sizeRel: l.sizeRel ?? 0,
    indentLevel: l.indentLevel ?? 0,
    x: l.x ?? 0,
    textX: l.textX ?? 0,
    size: l.size ?? 0,
    y: l.y ?? 0,
    lineHeight: l.lineHeight ?? 1,
  }));
}

export type LabeledLine = { x: number[]; y: LineLabel; text: string };

/** Training rows for one saved resume: the feature vector, the label, and the text for spot checks. */
export function trainingRows(source: SourceLine[], assignment: LLMParse): LabeledLine[] {
  const lines = sourceToExtracted(source);
  const labels = labelsFromAssignment(assignment, lines.map((l) => l.id));
  return lines.map((l, i) => ({ x: lineFeatures(lines, i), y: labels.get(l.id) ?? "other", text: l.text }));
}
