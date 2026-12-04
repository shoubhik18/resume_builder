import { describe, expect, it } from "vitest";

import { normalizeBenefits } from "./normalizeBenefits.js";
import { normalizeRequirements } from "./normalizeRequirements.js";
import { normalizeResponsibilities } from "./normalizeResponsibilities.js";

// Prose lists (qualifications, responsibilities, benefits) carry meaning in
// their order: the posting lists the most important item first. Normalizing
// may trim, collapse whitespace, drop blanks and dedupe — never reorder.
const MESSY = ["  b   item ", "a item", "", "   ", "b item"];
const CLEAN_IN_POSTING_ORDER = ["b item", "a item"];

describe("prose arrays keep posting order", () => {
  it("requirements.requiredExperience", () => {
    const result = normalizeRequirements({
      requiredExperience: MESSY,
      preferredExperience: [],
      certifications: [],
      languages: [],
      domainKnowledge: [],
    });

    expect(result.requiredExperience).toEqual(CLEAN_IN_POSTING_ORDER);
  });

  it("requirements.preferredExperience", () => {
    const result = normalizeRequirements({
      requiredExperience: [],
      preferredExperience: MESSY,
      certifications: [],
      languages: [],
      domainKnowledge: [],
    });

    expect(result.preferredExperience).toEqual(CLEAN_IN_POSTING_ORDER);
  });

  it.each(["primary", "secondary", "leadership", "communication", "other"] as const)(
    "responsibilities.%s",
    (field) => {
      const result = normalizeResponsibilities({
        primary: [],
        secondary: [],
        leadership: [],
        communication: [],
        other: [],
        [field]: MESSY,
      });

      expect(result[field]).toEqual(CLEAN_IN_POSTING_ORDER);
    },
  );

  it("benefits.benefits", () => {
    expect(normalizeBenefits({ benefits: MESSY }).benefits).toEqual(
      CLEAN_IN_POSTING_ORDER,
    );
  });
});
