import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  countRawJobsByStatus: vi.fn(),
  countJobs: vi.fn(),
  countJobEmbeddings: vi.fn(),
  countRawJobsByPlatformAndStatus: vi.fn(),
  findRecent: vi.fn(),
}));

const countIngestedBySource = vi.hoisted(() => vi.fn());

vi.mock("../repositories/dashboard.repository.js", () => ({ dashboardRepository: repo }));
vi.mock("../../ingestion/ingestedJob.repository.js", () => ({ countIngestedBySource }));

const { dashboardService } = await import("./dashboard.service.js");

function missingTable() {
  return Object.assign(new Error("Failed query"), {
    cause: Object.assign(new Error('relation "job_suggestor.raw_jobs" does not exist'), { code: "42P01" }),
  });
}

beforeEach(() => {
  Object.values(repo).forEach((fn) => fn.mockReset());
  countIngestedBySource.mockReset();
  countIngestedBySource.mockResolvedValue({});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("job stats for the admin dashboard", () => {
  it("counts QUEUED and PROCESSING as pending and keeps the breakdown", async () => {
    repo.countRawJobsByStatus.mockResolvedValue([
      { status: "PENDING", count: 2 },
      { status: "QUEUED", count: 3 },
      { status: "PROCESSING", count: 1 },
      { status: "COMPLETED", count: 10 },
      { status: "FAILED", count: 4 },
    ]);
    repo.countJobs.mockResolvedValue(10);
    repo.countJobEmbeddings.mockResolvedValue(40);

    expect(await dashboardService.getOverview()).toEqual({
      totalJobs: 20,
      pendingJobs: 6,
      completedJobs: 10,
      failedJobs: 4,
      breakdown: { pending: 2, queued: 3, processing: 1, completed: 10, failed: 4 },
      processedJobs: 10,
      embeddedChunks: 40,
      ingestedJobs: 0,
      ingestedBySource: {},
    });
  });

  it("groups sources with a count and per-status detail, largest first", async () => {
    repo.countRawJobsByPlatformAndStatus.mockResolvedValue([
      { platform: "Google Careers", status: "COMPLETED", count: 5 },
      { platform: null, status: "FAILED", count: 1 },
      { platform: "Google Careers", status: "QUEUED", count: 2 },
    ]);

    expect(await dashboardService.getSources()).toEqual({
      sources: [
        { source: "Google Careers", count: 7, pending: 0, queued: 2, processing: 0, completed: 5, failed: 0 },
        { source: "Unknown", count: 1, pending: 0, queued: 0, processing: 0, completed: 0, failed: 1 },
      ],
      total: 2,
    });
  });

  it("reports recent jobs in the web app's three states", async () => {
    repo.findRecent.mockResolvedValue([
      { id: "r1", jobTitle: "SRE", companyName: "Acme", platform: "Google Careers", status: "PROCESSING", scrapedAt: new Date("2026-11-20T00:00:00Z") },
      { id: "r2", jobTitle: "QA", companyName: "Beta", platform: null, status: "FAILED", scrapedAt: new Date("2026-11-19T00:00:00Z") },
    ]);

    const { recentJobs, total } = await dashboardService.getRecentJobs();

    expect(total).toBe(2);
    expect(recentJobs[0]).toEqual({
      id: "r1",
      jobTitle: "SRE",
      companyName: "Acme",
      platform: "Google Careers",
      status: "PENDING",
      pipelineStatus: "PROCESSING",
      scrapedAt: "2026-11-20T00:00:00.000Z",
    });
    expect(recentJobs[1]).toMatchObject({ platform: "Unknown", status: "FAILED" });
  });

  it("shows zeros when the job tables do not exist yet", async () => {
    repo.countRawJobsByStatus.mockRejectedValue(missingTable());
    repo.countJobs.mockResolvedValue(0);
    repo.countJobEmbeddings.mockResolvedValue(0);
    repo.findRecent.mockRejectedValue(missingTable());

    expect((await dashboardService.getOverview()).totalJobs).toBe(0);
    expect(await dashboardService.getRecentJobs()).toEqual({ recentJobs: [], total: 0 });
  });

  it("still fails on other database errors", async () => {
    repo.findRecent.mockRejectedValue(new Error("connect ECONNREFUSED"));

    await expect(dashboardService.getRecentJobs()).rejects.toThrow("ECONNREFUSED");
  });
});
