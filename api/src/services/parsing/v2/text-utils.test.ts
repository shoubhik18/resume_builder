import { describe, expect, it } from "vitest";
import { findDateRange, splitTopLevel } from "./text-utils";

describe("text-utils", () => {
  it("parses month ranges and present", () => {
    const r = findDateRange("Software Developer\tJan 2026 – Present");
    expect(r?.start).toEqual({ year: 2026, month: 1 });
    expect(r?.isCurrent).toBe(true);
  });

  it("parses year ranges", () => {
    const r = findDateRange("B.Tech, JNTU  2018 - 2022");
    expect(r?.start?.year).toBe(2018);
    expect(r?.end?.year).toBe(2022);
  });

  it("keeps parentheses together when splitting skills", () => {
    expect(splitTopLevel("React (Redux, RTK), Node.js, PostgreSQL")).toEqual([
      "React (Redux, RTK)",
      "Node.js",
      "PostgreSQL",
    ]);
  });
});
