import { describe, expect, it } from "vitest";
import { ParseSchema, type LLMParse } from "./schema";
import type { ExtractedLine } from "./types";
import { autoAttachMissing, checkAssignments, findUngrounded } from "./validate";

function line(id: number, text: string, bullet = false): ExtractedLine {
  return {
    id, text, bullet, bold: false, caps: false, sizeRel: 0, indentLevel: 0,
    x: 0, textX: 0, size: 10, page: 1, y: id * 12, lineHeight: 10,
  };
}

function parse(partial: Record<string, unknown>): LLMParse {
  return ParseSchema.parse({
    contact: { fullName: "Ada Lovelace", location: null, contactLineIds: [0] },
    summaryLineIds: [],
    experience: [],
    projects: [],
    education: [],
    skills: [],
    certifications: [],
    achievements: [],
    languages: [],
    customSections: [],
    sectionHeadingLineIds: [],
    ignoredLineIds: [],
    ...partial,
  });
}

describe("validate", () => {
  it("reports a duplicate id, a missing id, and an out-of-range id", () => {
    const parsed = parse({
      contact: { fullName: "Ada Lovelace", location: null, contactLineIds: [0, 1] },
      sectionHeadingLineIds: [1],
      ignoredLineIds: [9],
    });
    const check = checkAssignments(parsed, 3);
    expect(check.duplicates).toEqual([1]);
    expect(check.missing).toEqual([2]);
    expect(check.outOfRange).toEqual([9]);
    expect(check.ok).toBe(false);
  });

  it("attaches a forgotten bullet that sits between two bullets of the same job", () => {
    const lines = [
      line(0, "Ada Lovelace"),
      line(1, "Engineer at Analytical Engines 2020 - 2022"),
      line(2, "Built the first program", true),
      line(3, "Documented the machine", true),
      line(4, "Published the notes", true),
    ];
    const parsed = parse({
      experience: [{
        title: "Engineer",
        company: "Analytical Engines",
        location: null,
        type: "full_time",
        headerLineIds: [1],
        bulletLineIds: [2, 4],
      }],
    });
    const repaired = autoAttachMissing(parsed, lines);
    expect(repaired.experience[0].bulletLineIds).toEqual([2, 3, 4]);
  });

  it("flags a company name that is not written in the header lines", () => {
    const lines = [
      line(0, "Ada Lovelace"),
      line(1, "Engineer at Analytical Engines"),
    ];
    const parsed = parse({
      experience: [{
        title: "Engineer",
        company: "Invented Labs",
        location: null,
        type: "full_time",
        headerLineIds: [1],
        bulletLineIds: [],
      }],
    });
    expect(findUngrounded(parsed, lines).some((item) => item.includes("Invented Labs"))).toBe(true);
  });
});
