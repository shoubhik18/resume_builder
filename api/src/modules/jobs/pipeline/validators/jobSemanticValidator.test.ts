import { describe, expect, it } from "vitest";

import { validCanonicalJob as validJob } from "../__fixtures__/validCanonicalJob.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

import { jobSemanticValidator } from "./jobSemanticValidator.js";

const codes = (job: CanonicalJob, severity: "error" | "warning") =>
  jobSemanticValidator(job)
    .filter((issue) => issue.severity === severity)
    .map((issue) => issue.code);

describe("jobSemanticValidator", () => {
  it("reports nothing for a complete job", () => {
    expect(jobSemanticValidator(validJob())).toEqual([]);
  });

  describe("errors (the job must not be saved)", () => {
    it.each([
      ["empty title", (j: CanonicalJob) => { j.job.title = "  "; }, "EMPTY_TITLE"],
      ["empty company name", (j: CanonicalJob) => { j.company.name = ""; }, "EMPTY_COMPANY"],
      [
        "no responsibilities and no qualifications",
        (j: CanonicalJob) => {
          j.responsibilities.primary = [];
          j.requirements.requiredExperience = [];
          j.requirements.preferredExperience = [];
        },
        "NO_CONTENT",
      ],
      [
        "minimum salary above maximum",
        (j: CanonicalJob) => { j.compensation.minimumSalary = 300000; },
        "SALARY_RANGE_INVERTED",
      ],
      ["negative salary", (j: CanonicalJob) => { j.compensation.minimumSalary = -1; }, "NEGATIVE_NUMBER"],
      [
        "negative experience years",
        (j: CanonicalJob) => { j.requirements.minimumExperienceYears = -2; },
        "NEGATIVE_NUMBER",
      ],
    ])("%s", (_label, breakIt, code) => {
      const job = validJob();
      breakIt(job);

      expect(codes(job, "error")).toContain(code);
    });

    it("names the offending field", () => {
      const job = validJob();
      job.compensation.maximumSalary = -5;

      expect(jobSemanticValidator(job)).toContainEqual(
        expect.objectContaining({ code: "NEGATIVE_NUMBER", field: "compensation.maximumSalary" }),
      );
    });

    it("accepts a job with qualifications but no responsibilities", () => {
      const job = validJob();
      job.responsibilities.primary = [];

      expect(codes(job, "error")).toEqual([]);
    });
  });

  describe("warnings (saved, but flagged)", () => {
    it.each([
      [
        "no location and not remote",
        (j: CanonicalJob) => { j.location = { relocation: false, visaSponsorship: false, additional: [] }; },
        "NO_LOCATION",
      ],
      [
        "no salary",
        (j: CanonicalJob) => {
          delete j.compensation.minimumSalary;
          delete j.compensation.maximumSalary;
        },
        "NO_SALARY",
      ],
      ["summary shorter than 50 chars", (j: CanonicalJob) => { j.job.summary = "Build things."; }, "SHORT_SUMMARY"],
      ["title is a UI icon label", (j: CanonicalJob) => { j.job.title = "bar_chart"; }, "TITLE_LOOKS_LIKE_UI"],
      ["title is the Apply button", (j: CanonicalJob) => { j.job.title = "Apply"; }, "TITLE_LOOKS_LIKE_UI"],
    ])("%s", (_label, breakIt, code) => {
      const job = validJob();
      breakIt(job);

      expect(codes(job, "warning")).toContain(code);
      expect(codes(job, "error")).toEqual([]);
    });

    it("does not warn about location for a remote job", () => {
      const job = validJob();
      job.location = { relocation: false, visaSponsorship: false, additional: [] };
      job.job.workMode = "Remote";

      expect(codes(job, "warning")).not.toContain("NO_LOCATION");
    });
  });
});
