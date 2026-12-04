import { afterEach, describe, expect, it, vi } from "vitest";

import type { IngestedJobRow } from "../db/schema.js";

vi.mock("@/config/env", () => ({
  env: { jobMinMatchedSkills: 4 },
}));

import { rankIngestedListings } from "./indiaRanking.service.js";

function row(overrides: Partial<IngestedJobRow> & Pick<IngestedJobRow, "id" | "title" | "company">): IngestedJobRow {
  return {
    fingerprint: "fp",
    applyUrl: "https://example.com/apply",
    publisher: "Indeed",
    source: "jsearch",
    description: "Requires JavaScript, TypeScript, React, Node.js, PostgreSQL, Docker.",
    skills: ["JavaScript", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker"],
    location: "Bengaluru",
    postedAt: new Date("2026-01-01"),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as IngestedJobRow;
}

const resumeSkills = ["JavaScript", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker", "AWS"];

describe("rankIngestedListings", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("excludes jobs with fewer than 4 matched skills", () => {
    const jobs = rankIngestedListings(
      [
        row({
          id: "a",
          title: "A",
          company: "Co",
          skills: ["COBOL"],
          description: "COBOL mainframe.",
        }),
      ],
      resumeSkills,
    );
    expect(jobs).toHaveLength(0);
  });

  it("sorts newest first when match scores are similar", () => {
    const jobs = rankIngestedListings(
      [
        row({
          id: "old",
          title: "Old",
          company: "Co",
          postedAt: new Date("2026-01-01"),
        }),
        row({
          id: "new",
          title: "New",
          company: "Co",
          postedAt: new Date("2026-06-15"),
        }),
      ],
      resumeSkills,
    );
    expect(jobs.length).toBeGreaterThanOrEqual(2);
    expect(jobs[0]?.id).toBe("new");
    expect(jobs[1]?.id).toBe("old");
  });
});