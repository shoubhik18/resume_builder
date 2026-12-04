import { describe, expect, it, vi } from "vitest";

import { validCanonicalJob } from "../__fixtures__/validCanonicalJob.js";
import { ParseError } from "../errors/jobErrors.js";

import { jobValidatorService } from "./jobValidator.service.js";

describe("jobValidatorService.validate: semantic checks after the schema", () => {
  it("throws a ParseError naming the rule when a semantic error is found", () => {
    const job = validCanonicalJob();
    job.job.title = "";

    let thrown: unknown;

    try {
      jobValidatorService.validate(job);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ParseError);
    expect((thrown as ParseError).issues).toContainEqual(
      expect.objectContaining({ code: "EMPTY_TITLE", field: "job.title" }),
    );
  });

  it("returns the job with semantic warnings recorded in metadata.warnings", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const job = validCanonicalJob();
    delete job.compensation.minimumSalary;
    delete job.compensation.maximumSalary;

    const validated = jobValidatorService.validate(job);

    expect(validated.metadata.warnings).toContain("NO_SALARY");
  });

  it("keeps warnings the extractor already recorded", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const job = validCanonicalJob();
    job.metadata.warnings = ["MISSING_SECTION:about"];
    delete job.compensation.minimumSalary;
    delete job.compensation.maximumSalary;

    const validated = jobValidatorService.validate(job);

    expect(validated.metadata.warnings).toEqual(["MISSING_SECTION:about", "NO_SALARY"]);
  });
});
