import { describe, expect, it } from "vitest";

import { PLATFORMS } from "../../shared/platforms.js";
import { googleAvailabilityChecker } from "../providers/google/google.availability.js";

import { getAvailabilityChecker } from "./availabilityCheckerRegistry.js";
import { checkAvailability, type JobAvailabilityChecker } from "./checkAvailability.js";

describe("getAvailabilityChecker", () => {
  it("resolves the checker for the exact platform the scraper writes", () => {
    expect(getAvailabilityChecker(PLATFORMS.GOOGLE_CAREERS)).toBe(googleAvailabilityChecker);
  });

  it("has no checker for an unknown platform", () => {
    expect(getAvailabilityChecker("Unknown Board")).toBeUndefined();
  });
});

const job = (id: string, platform: string | null = "Example Careers") => ({
  id,
  platform,
  jobUrl: `https://careers.example.com/jobs/${id}`,
});

const checker = (answers: Record<string, "open" | "expired" | "unknown">): JobAvailabilityChecker => ({
  check: async ({ jobUrl }) => answers[jobUrl.split("/").pop()!] ?? "unknown",
});

describe("checkAvailability", () => {
  it("sorts jobs into open, expired and unknown by asking their platform's checker", async () => {
    const result = await checkAvailability(
      [job("a"), job("b"), job("c")],
      () => checker({ a: "open", b: "expired" }),
    );

    expect(result.open.map((j) => j.id)).toEqual(["a"]);
    expect(result.expired.map((j) => j.id)).toEqual(["b"]);
    expect(result.unknown.map((j) => j.id)).toEqual(["c"]);
  });

  it("leaves jobs of a platform without a checker as unsupported", async () => {
    const result = await checkAvailability([job("a", "No Checker Board"), job("b", null)], () => undefined);

    expect(result.unsupported.map((j) => j.id)).toEqual(["a", "b"]);
    expect(result.expired).toEqual([]);
  });

  it("counts a checker that throws as unknown, never expired", async () => {
    const throwing: JobAvailabilityChecker = {
      check: async () => {
        throw new Error("boom");
      },
    };

    const result = await checkAvailability([job("a")], () => throwing);

    expect(result.unknown.map((j) => j.id)).toEqual(["a"]);
  });

  it("never runs more checks at once than the concurrency limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const slow: JobAvailabilityChecker = {
      check: async () => {
        peak = Math.max(peak, ++inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight--;
        return "open";
      },
    };

    await checkAvailability(
      Array.from({ length: 10 }, (_, i) => job(String(i))),
      () => slow,
      { concurrency: 3 },
    );

    expect(peak).toBe(3);
  });
});
