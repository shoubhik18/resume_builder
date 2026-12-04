import { describe, expect, it } from "vitest";
import { normalizeLines } from "./normalize-lines";
import type { RawLine } from "./types";

const raw = (text: string, o: Partial<RawLine> = {}): RawLine => ({
  text, bullet: null, x: 50, textX: 50, colX: 50, size: 10, bold: false, page: 1, y: 0, lineHeight: 10, ...o,
});

describe("normalizeLines", () => {
  it("joins a wrapped bullet and keeps separate bullets separate", () => {
    const lines = normalizeLines([
      raw("• Built a dashboard that reduced", { y: 100 }),
      raw("page load time by 40%", { x: 60, y: 112 }),
      raw("• Led a team of four engineers", { y: 124 }),
    ], "pdf");
    expect(lines.map((l) => l.text)).toEqual([
      "Built a dashboard that reduced page load time by 40%",
      "Led a team of four engineers",
    ]);
    expect(lines.every((l) => l.bullet)).toBe(true);
  });

  it("does not join a bullet with the next job header", () => {
    const lines = normalizeLines([
      raw("• Led a team of four engineers", { y: 100 }),
      raw("Software Engineer", { y: 130, bold: true }),
    ], "pdf");
    expect(lines).toHaveLength(2);
  });

  it("rejoins a hyphenated word split across lines", () => {
    const lines = normalizeLines([
      raw("• Improved front-", { y: 100 }),
      raw("end performance", { x: 60, y: 112 }),
    ], "pdf");
    expect(lines[0].text).toBe("Improved front-end performance");
  });

  it("never merges DOCX paragraphs", () => {
    const lines = normalizeLines([
      raw("first item", { bullet: true, y: 0 }),
      raw("second item", { bullet: true, y: 0 }),
    ], "docx");
    expect(lines).toHaveLength(2);
  });
});
