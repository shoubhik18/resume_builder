import { describe, expect, it } from "vitest";
import { ParseSchema } from "../v2/schema";
import type { ExtractedLine } from "../v2/types";
import { detectHeadings } from "./headings";
import { buildExperience } from "./entries";
import { FEATURE_DIM, LINE_LABELS, type LineLabel } from "./line-features";
import { labelsFromAssignment, sourceToExtracted, trainingRows } from "./line-labels";
import type { LineHints } from "./line-model";

const line = (id: number, text: string, extra: Partial<ExtractedLine> = {}): ExtractedLine => ({
  id, text, bullet: false, bold: false, caps: false, sizeRel: 0, indentLevel: 0,
  x: 40, textX: 40, size: 10, page: 1, y: 100 + id * 14, lineHeight: 12, ...extra,
});

const hint = (label: LineLabel, p = 0.95): Record<LineLabel, number> =>
  Object.fromEntries(LINE_LABELS.map((l) => [l, l === label ? p : (1 - p) / (LINE_LABELS.length - 1)])) as Record<LineLabel, number>;

const assignment = ParseSchema.parse({
  contact: { fullName: "Asha Rao", location: null, contactLineIds: [0, 1] },
  summaryLineIds: [3],
  experience: [{ title: "Engineer", company: "Infosys", location: null, headerLineIds: [5], bulletLineIds: [6] }],
  projects: [{ name: "CRM", organization: null, headerLineIds: [8], techLineIds: [9], bulletLineIds: [10] }],
  skills: [{ category: "Languages", lineIds: [12] }],
  customSections: [{ title: "Hackathons", lineIds: [14] }],
  sectionHeadingLineIds: [2, 4, 7, 11, 13],
});

describe("line labels for training", () => {
  it("labels every line from a saved assignment", () => {
    const labels = labelsFromAssignment(assignment, Array.from({ length: 16 }, (_, i) => i));
    expect([...labels.values()]).toEqual([
      "contact", "contact", "heading", "summary", "heading", "entry_header", "bullet", "heading",
      "entry_header", "tech", "bullet", "heading", "skill", "heading", "bullet", "other",
    ]);
  });

  it("fills neutral layout defaults for older saved lines", () => {
    const [l] = sourceToExtracted([{ id: 0, text: "Asha Rao", bullet: false, page: 1 }]);
    expect(l).toMatchObject({ bold: false, caps: false, sizeRel: 0, indentLevel: 0, lineHeight: 1 });
  });

  it("builds one fixed-length row per line", () => {
    const source = Array.from({ length: 16 }, (_, i) => ({ id: i, text: `Line ${i}`, bullet: false, page: 1 }));
    const rows = trainingRows(source, assignment);
    expect(rows).toHaveLength(16);
    expect(rows.every((r) => r.x.length === FEATURE_DIM && r.x.every(Number.isFinite))).toBe(true);
    expect(rows[9].y).toBe("tech");
  });
});

describe("line model hints", () => {
  it("lets a confident heading hint add a heading the style rules miss", () => {
    const lines = [line(0, "Asha Rao"), line(1, "EXPERIENCE", { bold: true, caps: true }), line(2, "Engineer, Infosys 2020 - 2023"), line(3, "Open Source"), line(4, "Maintainer of a popular CLI tool")];
    expect(detectHeadings(lines).map((h) => h.title)).toEqual(["EXPERIENCE"]);
    const hints: LineHints = new Map([[3, hint("heading")]]);
    expect(detectHeadings(lines, hints).map((h) => h.title)).toEqual(["EXPERIENCE", "Open Source"]);
  });

  it("lets a confident bullet hint keep a short line out of the entry header", () => {
    const lines = [line(0, "Engineer, Infosys 2020 - 2023"), line(1, "Payments Platform"), line(2, "Built the refund service")];
    expect(buildExperience(lines)[0].header.map((l) => l.id)).toEqual([0, 1]);
    const hints: LineHints = new Map([[1, hint("bullet")]]);
    const [entry] = buildExperience(lines, hints);
    expect(entry.header.map((l) => l.id)).toEqual([0]);
    expect(entry.bullets.map((l) => l.id)).toEqual([1, 2]);
  });
});
