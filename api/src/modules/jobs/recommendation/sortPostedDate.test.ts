import { describe, expect, it } from "vitest";

import { compareJobsDateFirst, postedTimestamp } from "./sortPostedDate.js";

describe("postedTimestamp", () => {
  it("parses ISO strings and dates", () => {
    const iso = "2026-11-20T10:00:00.000Z";
    expect(postedTimestamp(iso)).toBe(Date.parse(iso));
    expect(postedTimestamp(new Date(iso))).toBe(Date.parse(iso));
  });

  it("returns 0 for missing or invalid", () => {
    expect(postedTimestamp(undefined)).toBe(0);
    expect(postedTimestamp("")).toBe(0);
    expect(postedTimestamp("not-a-date")).toBe(0);
  });
});

describe("compareJobsDateFirst", () => {
  it("ranks newer postings above older when match scores tie", () => {
    const older = {
      matchScore: 70,
      matchedSkills: ["a", "b", "c", "d"],
      postedDate: "2026-01-01T00:00:00.000Z",
    };
    const newer = {
      matchScore: 70,
      matchedSkills: ["a", "b", "c", "d"],
      postedDate: "2026-06-01T00:00:00.000Z",
    };
    expect(compareJobsDateFirst(older, newer)).toBeGreaterThan(0);
    expect(compareJobsDateFirst(newer, older)).toBeLessThan(0);
  });
});