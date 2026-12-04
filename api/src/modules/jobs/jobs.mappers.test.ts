import { describe, expect, it } from "vitest";

import { compensationText, flattenSkills, skillKey, toJobSummary, toRecommendationJob } from "./jobs.mappers";
import type { CanonicalJob } from "./pipeline/schemas/canonicalJob.schema.js";
import type { RecommendedJob } from "./recommendation/services/recommendation.service.js";

function canonicalJob(overrides: Partial<CanonicalJob["job"]> = {}): CanonicalJob {
  return {
    job: {
      title: "Backend Engineer",
      employmentType: "Full-time",
      workMode: "Hybrid",
      jobLevel: "Mid",
      summary: "Build payment APIs.",
      description: "",
      ...overrides,
    },
    company: { name: "Acme", description: "" },
    location: { city: "Pune", country: "India", relocation: false, visaSponsorship: false },
    requirements: {
      requiredExperience: [],
      preferredExperience: [],
      certifications: [],
      languages: [],
      domainKnowledge: [],
    },
    skills: {
      languages: ["TypeScript", "Go"],
      frontend: [],
      backend: ["Node.js", "Express"],
      database: ["PostgreSQL"],
      cloud: ["AWS"],
      devops: [],
      testing: [],
      ai: [],
      operatingSystems: [],
      mobile: [],
      tools: ["Git", "git"],
      softSkills: [],
      miscellaneous: [],
    },
    responsibilities: { primary: [], secondary: [], leadership: [], communication: [], other: [] },
    compensation: { currency: "INR", minimumSalary: 1200000, maximumSalary: 1800000, salaryPeriod: "Yearly", bonus: false, equity: false },
    benefits: { benefits: [] },
    metadata: { providerId: "google", parserVersion: "1.0.0", processedAt: "2026-11-01T00:00:00.000Z", warnings: [] },
  } as unknown as CanonicalJob;
}

describe("skills", () => {
  it("treats spelling variants as the same skill", () => {
    expect(skillKey("Node.js")).toBe(skillKey("nodejs"));
    expect(skillKey("node js")).toBe(skillKey("NodeJS"));
  });

  it("flattens buckets in order without duplicates", () => {
    expect(flattenSkills(canonicalJob().skills)).toEqual(["TypeScript", "Go", "Node.js", "Express", "PostgreSQL", "AWS", "Git"]);
    expect(flattenSkills(undefined)).toEqual([]);
  });
});

describe("compensationText", () => {
  it("formats a salary range with currency and period", () => {
    expect(compensationText(canonicalJob().compensation)).toBe("INR 1,200,000 - 1,800,000 per yearly");
  });

  it("is empty when the job has no salary", () => {
    expect(compensationText({ bonus: false, equity: false } as CanonicalJob["compensation"])).toBeUndefined();
  });
});

describe("toRecommendationJob", () => {
  const breakdown = { band: "skills_matched" as const, skillCoverage: 0.429, semanticFit: 0.61, requiredSkills: 7 };
  const recommended: RecommendedJob = {
    jobId: "job_1",
    matchPercentage: 72,
    title: "Backend Engineer",
    company: "Acme",
    location: "Pune, India",
    canonical: canonicalJob(),
    jobUrl: "https://careers.example.com/jobs/1",
    postedAt: new Date("2026-11-20T10:00:00Z"),
    matchedSkills: ["TypeScript", "Node.js", "PostgreSQL"],
    missingSkills: ["Go", "Express", "AWS", "Git"],
    matchReasons: ["Matches 3 of 7 listed skills", "Your summary and experience closely fit the role"],
    breakdown,
  };

  it("maps to the web app's RecommendationJob shape", () => {
    const job = toRecommendationJob(recommended);

    expect(job).toEqual({
      id: "job_1",
      jobId: "job_1",
      title: "Backend Engineer",
      company: "Acme",
      location: "Pune, India",
      matchScore: 72,
      employmentType: "Full-time",
      jobType: "Full-time",
      workMode: "Hybrid",
      summary: "Build payment APIs.",
      url: "https://careers.example.com/jobs/1",
      matchedSkills: ["TypeScript", "Node.js", "PostgreSQL"],
      missingSkills: ["Go", "Express", "AWS", "Git"],
      matchReasons: ["Matches 3 of 7 listed skills", "Your summary and experience closely fit the role"],
      breakdown,
      compensation: "INR 1,200,000 - 1,800,000 per yearly",
      postedDate: "2026-11-20T10:00:00.000Z",
    });
  });

  it("leaves out an unknown work mode and caps missing skills at 10", () => {
    const missingSkills = Array.from({ length: 14 }, (_, i) => `Skill ${i}`);
    const job = toRecommendationJob({ ...recommended, missingSkills, canonical: canonicalJob({ workMode: "Unknown" }) });
    expect(job.workMode).toBeUndefined();
    expect(job.missingSkills).toHaveLength(10);
  });
});

describe("toJobSummary", () => {
  it("summarises a canonical job for the job list", () => {
    const summary = toJobSummary({
      id: "job_1",
      canonical: canonicalJob({ jobLevel: "Other", workMode: "Unknown" }),
      jobUrl: null,
      platform: "Google Careers",
      scrapedAt: new Date("2026-11-20T10:00:00Z"),
    });

    expect(summary).toMatchObject({
      id: "job_1",
      title: "Backend Engineer",
      company: "Acme",
      location: "Pune, India",
      platform: "Google Careers",
      postedDate: "2026-11-20T10:00:00.000Z",
    });
    expect(summary.workMode).toBeUndefined();
    expect(summary.jobLevel).toBeUndefined();
    expect(summary.url).toBeUndefined();
  });
});
