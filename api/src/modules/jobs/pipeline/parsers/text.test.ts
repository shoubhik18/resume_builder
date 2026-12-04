import { describe, expect, it } from "vitest";

import { truncateAtWordBoundary } from "./text.js";

describe("truncateAtWordBoundary", () => {
  it("returns short text unchanged", () => {
    expect(truncateAtWordBoundary("Build great things.", 50)).toBe("Build great things.");
  });

  it("cuts at the last whole word that fits and marks the cut", () => {
    expect(truncateAtWordBoundary("Build and operate distributed systems", 20)).toBe(
      "Build and operate...",
    );
  });

  it("never ends in the middle of a word", () => {
    // "uncovering" straddles the limit.
    const text = "You build trusted relationships with customers, uncovering needs";

    expect(truncateAtWordBoundary(text, 55)).toBe(
      "You build trusted relationships with customers,...",
    );
  });

  it("keeps paragraph breaks inside the kept text", () => {
    expect(truncateAtWordBoundary("First para.\n\nSecond para is long", 20)).toBe(
      "First para.\n\nSecond...",
    );
  });

  it("trims surrounding whitespace", () => {
    expect(truncateAtWordBoundary("  \n Build things.  ", 50)).toBe("Build things.");
  });
});
