import { beforeEach, describe, expect, it, vi } from "vitest";

import type { JobAvailability } from "../availability/checkAvailability.js";

import { createJobExpiryService, type ExpiryCandidate } from "./jobExpiry.service.js";

const PLATFORM = "Example Careers";

const row = (id: string, scrapedAt = "2026-10-01"): ExpiryCandidate => ({
  id,
  platform: PLATFORM,
  platformJobId: id,
  jobUrl: `https://careers.example.com/jobs/${id}`,
  jobTitle: `Job ${id}`,
  contentHash: `hash-${id}`,
  scrapedAt: new Date(scrapedAt),
});

/* In-memory DB stand-in, a scripted site, and a recorded backup. */
let stored: ExpiryCandidate[];
let site: Record<string, JobAvailability>;
let events: string[];

const service = () =>
  createJobExpiryService({
    checkerFor: (platform) =>
      platform === PLATFORM
        ? { check: async ({ jobUrl }) => site[jobUrl.split("/").pop()!] ?? "unknown" }
        : undefined,
    repository: {
      findForAvailabilityCheck: async ({ platform } = {}) => stored.filter((r) => !platform || r.platform === platform),
      exportWithJobs: async (ids) => ({ rawJobs: ids }),
      deleteByIds: async (ids) => {
        events.push(`delete:${ids.join(",")}`);
        stored = stored.filter((r) => !ids.includes(r.id));
      },
    },
    writeBackup: (record) => events.push(`backup:${JSON.stringify(record)}`),
    sleep: async () => {},
  });

beforeEach(() => {
  stored = [row("a"), row("b"), row("c")];
  site = { a: "open", b: "expired", c: "unknown" };
  events = [];
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("jobExpiryService.expire", () => {
  it("deletes only the jobs the site confirms expired, backing them up first", async () => {
    const totals = await service().expire(stored);

    expect(totals).toMatchObject({ open: 1, expired: 1, unknown: 1, deleted: 1, stoppedEarly: false });
    expect(events).toEqual(['backup:{"rawJobs":["b"]}', "delete:b"]);
    expect(stored.map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("changes nothing in a dry run", async () => {
    const totals = await service().expire(stored, { apply: false });

    expect(totals).toMatchObject({ expired: 1, deleted: 0 });
    expect(events).toEqual([]);
  });

  it("stops when batch after batch comes back mostly unknown (rate limited)", async () => {
    stored = Array.from({ length: 10 }, (_, i) => row(`u${i}`));
    site = {};

    const totals = await service().expire(stored, { batchSize: 2 });

    expect(totals.stoppedEarly).toBe(true);
    expect(totals.unknown).toBe(6); // three batches of two, then stop
    expect(events).toEqual([]);
  });
});

describe("jobExpiryService.expireUnseen", () => {
  const scrapedJob = (id: string) => ({ jobUrl: `https://careers.example.com/jobs/${id}`, platformJobId: id, rawText: id });

  it("checks only the stored jobs this scrape did not see", async () => {
    site = { b: "expired", c: "open" };

    const totals = await service().expireUnseen(PLATFORM, [scrapedJob("a")]);

    expect(totals).toMatchObject({ open: 1, expired: 1, deleted: 1 });
    expect(stored.map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("does nothing when the scrape returned no jobs (a failed run)", async () => {
    await expect(service().expireUnseen(PLATFORM, [])).resolves.toBeNull();
    expect(events).toEqual([]);
  });

  it("does nothing for a platform without an availability checker", async () => {
    await expect(service().expireUnseen("No Checker Board", [scrapedJob("x")])).resolves.toBeNull();
    expect(events).toEqual([]);
  });
});
