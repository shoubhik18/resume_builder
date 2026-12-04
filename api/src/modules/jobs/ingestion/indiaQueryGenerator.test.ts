import { describe, expect, it } from "vitest";

import type { CanonicalResume } from "../resumes/schemas/canonicalResume.schema.js";
import { buildIndiaQueryPlan } from "./indiaQueryGenerator.js";

const minimalResume = {
  personal: {
    fullName: "Test User",
    firstName: "Test",
    lastName: "User",
    location: { city: "Bengaluru, India" },
  },
  summary: "Backend engineer with Node and Postgres",
  skills: { programmingLanguages: ["TypeScript", "Python"], databases: ["PostgreSQL"] },
  experience: [
    {
      jobTitle: "Software Engineer",
      company: "Acme",
      startDate: "2022-01",
      isCurrent: true,
      employmentType: "Full-time",
      description: "",
      responsibilities: [],
      achievements: [],
      technologies: ["Node.js"],
      domain: [],
    },
  ],
  education: [],
  projects: [],
  certifications: [],
  achievements: [],
  languages: [],
  metadata: { parserVersion: "test", extractedAt: new Date().toISOString() },
} as unknown as CanonicalResume;

describe("buildIndiaQueryPlan", () => {
  it("returns variants and stable query hash", () => {
    const plan = buildIndiaQueryPlan(minimalResume);
    expect(plan.variants.length).toBeGreaterThan(0);
    expect(plan.queryHash).toHaveLength(24);
    expect(plan.variants[0].what).toContain("Software Engineer");
  });
});