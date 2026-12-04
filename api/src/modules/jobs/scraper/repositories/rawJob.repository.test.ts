import { beforeEach, describe, expect, it, vi } from "vitest";

import { computeContentHash } from "../dedup/contentHash.js";

import type { RawJob } from "../types/rawJob.types.js";

/* A fake Drizzle client: SELECT returns the configured stored rows; writes are recorded. */
const fake = vi.hoisted(() => ({
  stored: [] as Record<string, unknown>[],
  inserts: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
}));

vi.mock("../../db/client.js", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => fake.stored }) }),
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        fake.inserts.push(values);
        return { returning: async () => [{ id: `raw-${fake.inserts.length}`, ...values }] };
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          fake.updates.push(values);
        },
      }),
    }),
  },
}));

const { rawJobRepository } = await import("./rawJob.repository.js");

const job = (over: Partial<RawJob> = {}): RawJob => ({
  jobUrl: "https://careers.example.com/jobs/1-engineer",
  platform: "Example Careers",
  platformJobId: "1",
  companyName: "Example",
  jobTitle: "Engineer",
  rawText: "Engineer\nAustin, TX\nWrite code.",
  scrapedAt: new Date("2026-11-01"),
  ...over,
});

beforeEach(() => {
  fake.stored = [];
  fake.inserts = [];
  fake.updates = [];
  vi.spyOn(console, "log").mockImplementation(() => {});
});

describe("rawJobRepository.createMany", () => {
  it("stores a hash of the posting text as contentHash, not the URL", async () => {
    await rawJobRepository.createMany([job()]);

    expect(fake.inserts[0]?.contentHash).toBe(computeContentHash(job().rawText));
  });

  it("skips a posting whose site job id is stored, and points the stored row at the new URL", async () => {
    fake.stored = [
      {
        id: "raw-old",
        jobUrl: "https://careers.example.com/jobs/1-old-slug",
        platform: "Example Careers",
        platformJobId: "1",
        contentHash: "older-text",
        scrapedAt: new Date("2026-10-01"),
      },
    ];

    const result = await rawJobRepository.createMany([job()]);

    expect(result).toMatchObject({ inserted: [], duplicates: 1, failed: 0 });
    expect(fake.inserts).toEqual([]);
    expect(fake.updates).toEqual([
      { jobUrl: "https://careers.example.com/jobs/1-engineer", platformJobId: "1" },
    ]);
  });

  it("skips a repost of identical text under a new job id", async () => {
    fake.stored = [
      {
        id: "raw-old",
        jobUrl: "https://careers.example.com/jobs/9-engineer",
        platform: "Example Careers",
        platformJobId: "9",
        contentHash: computeContentHash(job().rawText),
        scrapedAt: new Date("2026-10-01"),
      },
    ];

    const result = await rawJobRepository.createMany([job()]);

    expect(result.duplicates).toBe(1);
    expect(fake.inserts).toEqual([]);
  });

  it("inserts only the first of two copies of one posting in the same batch", async () => {
    const result = await rawJobRepository.createMany([
      job(),
      job({ jobUrl: "https://careers.example.com/jobs/1-engineer?src=feed" }),
    ]);

    expect(result.inserted).toHaveLength(1);
    expect(result.duplicates).toBe(1);
  });
});
