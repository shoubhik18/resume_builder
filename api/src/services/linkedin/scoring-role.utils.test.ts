import { describe, it, expect } from "vitest";

import {
  normalizeTargetJobRoleForScoring,
  skillMatchesKeyword,
  normalizeSkillToken,
} from "./scoring-role.utils";
import { evaluateProjectsRules } from "./rule-based-scoring.service";
import { normalizeProfileData } from "./profile-data-normalizer.service";

describe("normalizeTargetJobRoleForScoring", () => {
  it("uses primary segment before pipe", () => {
    expect(normalizeTargetJobRoleForScoring("FULL STACK DEVELOPER | TECHNICAL LEAD")).toBe(
      "FULL STACK DEVELOPER"
    );
  });
});

describe("skillMatchesKeyword", () => {
  it("matches Node.js style skills", () => {
    expect(skillMatchesKeyword("Node.js", "node")).toBe(true);
    expect(skillMatchesKeyword("React", "react")).toBe(true);
  });

  it("normalizes punctuation", () => {
    expect(normalizeSkillToken("MERN Stack")).toContain("mern");
  });
});

describe("evaluateProjectsRules NOT_RETURNED", () => {
  it("marks criteria NOT_RETURNED when raw has no project keys", () => {
    const profile = normalizeProfileData({ full_name: "Test", headline: "Dev" }, "https://linkedin.com/in/x");
    const criteria = evaluateProjectsRules(profile, "Full Stack Developer");
    expect(criteria.every((c) => c.availability === "NOT_RETURNED")).toBe(true);
  });

  it("marks CONFIRMED_EMPTY when raw project array is empty", () => {
    const profile = normalizeProfileData(
      { full_name: "Test", project: [] },
      "https://linkedin.com/in/x"
    );
    const criteria = evaluateProjectsRules(profile, "Full Stack Developer");
    expect(criteria[0]?.availability).toBe("CONFIRMED_EMPTY");
  });
});