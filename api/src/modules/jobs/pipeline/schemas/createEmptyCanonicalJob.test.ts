import { describe, expect, it } from "vitest";

import { CanonicalJobSchema } from "./canonicalJob.schema.js";
import { createEmptyCanonicalJob } from "./createEmptyCanonicalJob.js";

const provenance = {
  providerId: "Example Careers",
  parserVersion: "2.0.0",
  processedAt: "2026-01-01T00:00:00.000Z",
};

describe("createEmptyCanonicalJob", () => {
  it("is schema-valid as-is, so a mapper only sets what its source provides", () => {
    expect(CanonicalJobSchema.safeParse(createEmptyCanonicalJob(provenance)).success).toBe(true);
  });

  it("records provenance and starts with no warnings", () => {
    expect(createEmptyCanonicalJob(provenance).metadata).toEqual({ ...provenance, warnings: [] });
  });

  it("asserts nothing the source did not say", () => {
    const job = createEmptyCanonicalJob(provenance);

    expect(job.job.employmentType).toBe("Other");
    expect(job.job.workMode).toBe("Unknown");
    expect(job.job.jobLevel).toBe("Other");
    expect(job.company.industry).toBeUndefined();
    expect(job.compensation.currency).toBeUndefined();
    expect(job.compensation.salaryPeriod).toBeUndefined();
    expect(job.requirements.minimumExperienceYears).toBeUndefined();
  });

  it("returns a fresh object each time", () => {
    const a = createEmptyCanonicalJob(provenance);
    a.responsibilities.primary.push("mutated");

    expect(createEmptyCanonicalJob(provenance).responsibilities.primary).toEqual([]);
  });
});
