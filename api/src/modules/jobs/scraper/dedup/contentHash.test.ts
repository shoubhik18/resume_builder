import { describe, expect, it } from "vitest";

import { computeContentHash } from "./contentHash.js";

const POSTING = "Senior Engineer\nAustin, TX, USA\n\nMinimum qualifications:\nBachelor's degree.";

describe("computeContentHash", () => {
  it("is a stable sha256 hex digest", () => {
    expect(computeContentHash(POSTING)).toMatch(/^[0-9a-f]{64}$/);
    expect(computeContentHash(POSTING)).toBe(computeContentHash(POSTING));
  });

  it("changes when the posting content changes", () => {
    expect(computeContentHash(POSTING)).not.toBe(
      computeContentHash(POSTING.replace("Bachelor's", "Master's")),
    );
  });

  // Formatting noise that differs between scrapes of the same page.
  it.each([
    ["line endings", POSTING.replace(/\n/g, "\r\n")],
    ["extra blank lines and indentation", POSTING.replace(/\n/g, "\n\n   ")],
    ["leading and trailing whitespace", `  \n${POSTING}\n\t `],
    ["letter case", POSTING.toUpperCase()],
    ["non-breaking spaces", POSTING.replace(/ /g, " ")],
    ["zero-width characters", POSTING.replace(/e/g, "e​")],
    ["compatibility forms (ligatures)", POSTING.replace("qualifications", "qualiﬁcations")],
  ])("ignores %s", (_label, variant) => {
    expect(computeContentHash(variant)).toBe(computeContentHash(POSTING));
  });
});
