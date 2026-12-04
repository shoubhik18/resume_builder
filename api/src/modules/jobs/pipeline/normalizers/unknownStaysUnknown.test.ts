import { describe, expect, it } from "vitest";

import { normalizeCompensation } from "./normalizeCompensation.js";
import { normalizeRequirements } from "./normalizeRequirements.js";

// "Not stated in the posting" must survive normalization as undefined.
// Turning it into 0 or "" claims a fact the posting never made
// (e.g. "0 years of experience required").

const EMPTY_REQUIREMENTS = {
  requiredExperience: [],
  preferredExperience: [],
  certifications: [],
  languages: [],
  domainKnowledge: [],
};

describe("requirements: unknown experience stays unknown", () => {
  it("keeps missing minimum and preferred years undefined", () => {
    const result = normalizeRequirements(EMPTY_REQUIREMENTS);

    expect(result.minimumExperienceYears).toBeUndefined();
    expect(result.preferredExperienceYears).toBeUndefined();
  });

  it("keeps an explicit 0 as 0", () => {
    const result = normalizeRequirements({
      ...EMPTY_REQUIREMENTS,
      minimumExperienceYears: 0,
      preferredExperienceYears: 0,
    });

    expect(result.minimumExperienceYears).toBe(0);
    expect(result.preferredExperienceYears).toBe(0);
  });

  it("keeps a stated number", () => {
    const result = normalizeRequirements({
      ...EMPTY_REQUIREMENTS,
      minimumExperienceYears: 5,
      preferredExperienceYears: 8,
    });

    expect(result.minimumExperienceYears).toBe(5);
    expect(result.preferredExperienceYears).toBe(8);
  });
});

describe("compensation: unknown pay stays unknown", () => {
  it("keeps a missing currency undefined, not an empty string", () => {
    const result = normalizeCompensation({ bonus: false, equity: false });

    expect(result.currency).toBeUndefined();
  });

  it("keeps a blank currency undefined", () => {
    const result = normalizeCompensation({
      currency: "   ",
      bonus: false,
      equity: false,
    });

    expect(result.currency).toBeUndefined();
  });

  it("keeps missing salary bounds undefined", () => {
    const result = normalizeCompensation({ bonus: false, equity: false });

    expect(result.minimumSalary).toBeUndefined();
    expect(result.maximumSalary).toBeUndefined();
  });

  it("trims a stated currency", () => {
    const result = normalizeCompensation({
      currency: " EUR ",
      minimumSalary: 76000,
      maximumSalary: 77500,
      bonus: true,
      equity: true,
    });

    expect(result).toMatchObject({
      currency: "EUR",
      minimumSalary: 76000,
      maximumSalary: 77500,
      bonus: true,
      equity: true,
    });
  });
});
