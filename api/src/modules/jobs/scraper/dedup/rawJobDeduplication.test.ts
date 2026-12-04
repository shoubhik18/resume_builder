import { describe, expect, it } from "vitest";

import {
  classifyIncomingRawJobs,
  groupDuplicateRawJobs,
  type IncomingRawJob,
  type StoredRawJobIdentity,
} from "./rawJobDeduplication.js";

const incoming = (over: Partial<IncomingRawJob> = {}): IncomingRawJob => ({
  jobUrl: "https://careers.example.com/jobs/1",
  platform: "Example Careers",
  platformJobId: "1",
  contentHash: "hash-1",
  ...over,
});

const stored = (over: Partial<StoredRawJobIdentity> = {}): StoredRawJobIdentity => ({
  id: "raw-1",
  jobUrl: "https://careers.example.com/jobs/1",
  platform: "Example Careers",
  platformJobId: "1",
  contentHash: "hash-1",
  scrapedAt: new Date("2026-10-01"),
  ...over,
});

describe("classifyIncomingRawJobs", () => {
  it("keeps a job that matches nothing stored", () => {
    const job = incoming();

    expect(classifyIncomingRawJobs([job], [])).toEqual({ fresh: [job], duplicates: [] });
  });

  it.each([
    ["the same URL", incoming(), stored({ platformJobId: "other", contentHash: "other" }), "jobUrl"],
    [
      "the same site job id under a new URL",
      incoming({ jobUrl: "https://careers.example.com/jobs/1-renamed-slug", contentHash: "edited" }),
      stored(),
      "platformJobId",
    ],
    [
      "identical content reposted under a new id",
      incoming({ jobUrl: "https://careers.example.com/jobs/2", platformJobId: "2" }),
      stored(),
      "contentHash",
    ],
  ])("flags a duplicate of a stored job by %s", (_label, job, existing, matchedOn) => {
    const result = classifyIncomingRawJobs([job], [existing]);

    expect(result.fresh).toEqual([]);
    expect(result.duplicates).toEqual([
      expect.objectContaining({ candidate: job, duplicateOf: "raw-1", matchedOn }),
    ]);
  });

  // Site job ids are only unique within one site.
  it("does not match the same job id on a different platform", () => {
    const job = incoming({ platform: "Other Board", jobUrl: "https://board.example/9", contentHash: "x" });

    expect(classifyIncomingRawJobs([job], [stored()]).fresh).toEqual([job]);
  });

  it("never matches on a missing job id", () => {
    const job = incoming({ platformJobId: null, jobUrl: "https://careers.example.com/x", contentHash: "x" });

    expect(classifyIncomingRawJobs([job], [stored({ platformJobId: null })]).fresh).toEqual([job]);
  });

  it("refreshes the stored link when the same site moved the posting to a new URL", () => {
    const job = incoming({ jobUrl: "https://careers.example.com/jobs/2", platformJobId: "2" });

    expect(classifyIncomingRawJobs([job], [stored()]).duplicates[0]?.refreshUrl).toBe(true);
  });

  it("does not repoint a stored job at another site's URL", () => {
    const job = incoming({ platform: "Other Board", jobUrl: "https://board.example/9", platformJobId: "9" });

    expect(classifyIncomingRawJobs([job], [stored()]).duplicates[0]).toMatchObject({
      matchedOn: "contentHash",
      refreshUrl: false,
    });
  });

  it("keeps only the first of two duplicates inside the same batch", () => {
    const first = incoming();
    const second = incoming({ jobUrl: "https://careers.example.com/jobs/1?src=feed" });

    const result = classifyIncomingRawJobs([first, second], []);

    expect(result.fresh).toEqual([first]);
    expect(result.duplicates).toEqual([
      expect.objectContaining({ candidate: second, duplicateOf: null, matchedOn: "platformJobId" }),
    ]);
  });
});

describe("groupDuplicateRawJobs", () => {
  const older = new Date("2026-08-01");
  const newer = new Date("2026-11-01");

  it("returns no groups when nothing is duplicated", () => {
    expect(
      groupDuplicateRawJobs([stored(), stored({ id: "raw-2", jobUrl: "u2", platformJobId: "2", contentHash: "h2" })]),
    ).toEqual([]);
  });

  it("groups copies of the same site job id and keeps the most recently scraped", () => {
    const groups = groupDuplicateRawJobs([
      stored({ id: "old", scrapedAt: older, contentHash: "a" }),
      stored({ id: "new", jobUrl: "u-new", scrapedAt: newer, contentHash: "b" }),
    ]);

    expect(groups).toEqual([{ keep: "new", remove: ["old"], matchedOn: ["platformJobId"] }]);
  });

  it("groups identical content across different job ids", () => {
    const groups = groupDuplicateRawJobs([
      stored({ id: "old", scrapedAt: older }),
      stored({ id: "new", jobUrl: "u-new", platformJobId: "2", scrapedAt: newer }),
    ]);

    expect(groups).toEqual([{ keep: "new", remove: ["old"], matchedOn: ["contentHash"] }]);
  });

  it("merges chains: A~B by job id and B~C by content form one group", () => {
    const groups = groupDuplicateRawJobs([
      stored({ id: "a", jobUrl: "ua", platformJobId: "1", contentHash: "h1", scrapedAt: new Date("2026-08-01") }),
      stored({ id: "b", jobUrl: "ub", platformJobId: "1", contentHash: "h2", scrapedAt: new Date("2026-09-01") }),
      stored({ id: "c", jobUrl: "uc", platformJobId: "3", contentHash: "h2", scrapedAt: new Date("2026-10-01") }),
    ]);

    expect(groups).toEqual([
      { keep: "c", remove: ["a", "b"], matchedOn: ["contentHash", "platformJobId"] },
    ]);
  });

  it("does not group rows that only share a missing job id", () => {
    expect(
      groupDuplicateRawJobs([
        stored({ id: "a", platformJobId: null, jobUrl: "ua", contentHash: "h1" }),
        stored({ id: "b", platformJobId: null, jobUrl: "ub", contentHash: "h2" }),
      ]),
    ).toEqual([]);
  });
});
