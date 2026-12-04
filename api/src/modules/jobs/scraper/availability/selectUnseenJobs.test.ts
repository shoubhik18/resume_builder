import { describe, expect, it } from "vitest";

import { computeContentHash } from "../dedup/contentHash.js";

import { selectUnseenJobs } from "./selectUnseenJobs.js";

const stored = (id: string, over: Partial<{ jobUrl: string; platformJobId: string | null; contentHash: string }> = {}) => ({
  id,
  jobUrl: `https://careers.example.com/jobs/${id}`,
  platformJobId: id,
  contentHash: `hash-${id}`,
  ...over,
});

const scraped = (over: Partial<{ jobUrl: string; platformJobId: string; rawText: string }> = {}) => ({
  jobUrl: "https://careers.example.com/jobs/new",
  platformJobId: "new",
  rawText: "some new posting",
  ...over,
});

describe("selectUnseenJobs", () => {
  it("returns stored jobs that the scrape did not see", () => {
    expect(selectUnseenJobs([stored("a")], [scraped()]).map((j) => j.id)).toEqual(["a"]);
  });

  it.each([
    ["the same URL", scraped({ jobUrl: "https://careers.example.com/jobs/a", platformJobId: "x" })],
    ["the same site job id under a new URL", scraped({ jobUrl: "https://careers.example.com/jobs/a-renamed", platformJobId: "a" })],
  ])("treats a job as seen by %s", (_label, seen) => {
    expect(selectUnseenJobs([stored("a")], [seen])).toEqual([]);
  });

  it("treats a job as seen when the same text was scraped under a new id", () => {
    const text = "Engineer\nAustin, TX\nWrite code.";

    expect(selectUnseenJobs([stored("a", { contentHash: computeContentHash(text) })], [scraped({ rawText: text })])).toEqual([]);
  });

  it("does not treat a missing site job id as a match", () => {
    expect(
      selectUnseenJobs([stored("a", { platformJobId: null })], [{ jobUrl: "u", rawText: "t" }]).map((j) => j.id),
    ).toEqual(["a"]);
  });
});
