import { describe, expect, it } from "vitest";

import { lostSections, shrunkSections } from "./data-guard";

describe("data-guard", () => {
  const before = {
    experienceRows: 2,
    canonProfessional: 1,
    canonInternship: 1,
    education: 1,
    projects: 1,
    skills: 3,
    certifications: 0,
    achievements: 0,
  };

  it("detects total loss", () => {
    const after = { ...before, experienceRows: 0, canonProfessional: 0 };
    expect(lostSections(before, after)).toContain("experienceRows");
    expect(lostSections(before, after)).toContain("canonProfessional");
  });

  it("ignores explicit delete", () => {
    const after = { ...before, experienceRows: 0 };
    expect(lostSections(before, after, { experienceRows: true })).toEqual([]);
  });

  it("detects shrink", () => {
    const after = { ...before, experienceRows: 1 };
    const shrunk = shrunkSections(before, after);
    expect(shrunk).toEqual([{ section: "experienceRows", before: 2, after: 1 }]);
  });
});