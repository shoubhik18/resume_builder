import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RawJob } from "../types/rawJob.types.js";
import type { ScraperProvider } from "../interfaces/scraperProvider.interface.js";

/* Stand-ins for the DB (repository), Redis (queue producer) and the expiry check. */
const mocks = vi.hoisted(() => ({
  createMany: vi.fn(),
  markQueued: vi.fn(),
  enqueue: vi.fn(),
  expireUnseen: vi.fn(),
}));

vi.mock("../repositories/rawJob.repository.js", () => ({
  rawJobRepository: { createMany: mocks.createMany, markQueued: mocks.markQueued },
}));
vi.mock("../../queues/job-processing.producer.js", () => ({
  jobProcessingProducer: { enqueue: mocks.enqueue },
}));
vi.mock("./jobExpiry.service.js", () => ({
  jobExpiryService: { expireUnseen: mocks.expireUnseen },
}));

const { scraperService } = await import("./scraper.service.js");

const scrapedJob: RawJob = {
  jobUrl: "https://careers.example.com/jobs/1",
  platform: "Example Careers",
  platformJobId: "1",
  companyName: "Example",
  jobTitle: "Engineer",
  rawText: "Engineer",
  scrapedAt: new Date("2026-11-12"),
};

const provider = (jobs: RawJob[]): ScraperProvider => ({
  id: "example",
  name: "Example Careers",
  scrape: async () => jobs,
});

const totals = { open: 5, expired: 2, unknown: 0, unsupported: 0, deleted: 2, stoppedEarly: false };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createMany.mockResolvedValue({ inserted: [], duplicates: 1, failed: 0 });
  mocks.expireUnseen.mockResolvedValue(totals);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "table").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("scraperService.scrape", () => {
  it("checks the platform's unseen jobs for expiry after saving the scrape", async () => {
    const result = await scraperService.scrape(provider([scrapedJob]));

    expect(mocks.expireUnseen).toHaveBeenCalledWith("Example Careers", [scrapedJob]);
    expect(mocks.expireUnseen.mock.invocationCallOrder[0]).toBeGreaterThan(
      mocks.createMany.mock.invocationCallOrder[0]!,
    );
    expect(result.expired).toBe(2);
  });

  it("reports zero expired when the check was skipped", async () => {
    mocks.expireUnseen.mockResolvedValue(null);

    await expect(scraperService.scrape(provider([scrapedJob]))).resolves.toMatchObject({ expired: 0 });
  });

  it("passes the limit to the provider and skips expiry on a limited run", async () => {
    const scrape = vi.fn(async () => [scrapedJob]);

    const result = await scraperService.scrape({ id: "example", name: "Example Careers", scrape }, { maxJobs: 20 });

    expect(scrape).toHaveBeenCalledWith({ maxJobs: 20 });
    expect(mocks.expireUnseen).not.toHaveBeenCalled();
    expect(result).toMatchObject({ scraped: 1, expired: 0 });
  });

  it("still completes the scrape when the expiry check fails", async () => {
    mocks.expireUnseen.mockRejectedValue(new Error("site unreachable"));

    await expect(scraperService.scrape(provider([scrapedJob]))).resolves.toMatchObject({
      scraped: 1,
      expired: 0,
    });
  });
});
