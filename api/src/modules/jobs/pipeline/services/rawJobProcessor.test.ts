import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadRawJobFixture } from "../__fixtures__/loadRawJobFixture.js";
import { googleCanonicalProvider } from "../providers/google/googleCanonicalProvider.js";

import type { RawJob } from "../../db/schema.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "../embeddings/jobEmbedding.types.js";

/* ============================================================================
 * In-memory stand-ins for the DB (repositories) and the embedding API.
 * Everything between them — mapping, normalizing, validating, chunking —
 * runs for real. Tests assert on the resulting stored state.
 * ==========================================================================*/

const store = vi.hoisted(() => ({
  rawJobs: new Map<string, { row: RawJob; status: string; failureReason: string | null }>(),
  jobs: new Map<string, { id: string; rawJobId: string; canonicalData: unknown; schemaVersion: string }>(),
  embeddings: new Map<string, unknown[]>(),
  nextJobId: 1,
}));

const embeddingApi = vi.hoisted(() => ({
  embed: vi.fn<(texts: string[], kind: string) => Promise<number[][]>>(),
}));

vi.mock("../../scraper/repositories/rawJob.repository.js", () => ({
  rawJobRepository: {
    findById: async (id: string) => store.rawJobs.get(id)?.row ?? null,
    markProcessing: async (id: string) => setStatus(id, "PROCESSING", null),
    markCompleted: async (id: string) => setStatus(id, "COMPLETED", null),
    markFailed: async (id: string, reason: string) => setStatus(id, "FAILED", reason),
  },
}));

vi.mock("../repositories/job.repository.js", () => ({
  jobRepository: {
    findByRawJobId: async (rawJobId: string) =>
      [...store.jobs.values()].find((job) => job.rawJobId === rawJobId) ?? null,
    create: async (rawJobId: string, canonical: CanonicalJob) => insertJob(rawJobId, canonical),
    // Atomic: the job row and its embeddings are written together or not at all.
    createWithEmbeddings: async (
      rawJobId: string,
      canonical: CanonicalJob,
      chunks: EmbeddedJobChunk[],
    ) => {
      const job = insertJob(rawJobId, canonical);
      store.embeddings.set(job.id, [...chunks]);
      return job;
    },
  },
}));

vi.mock("../embeddings/jobEmbedding.repository.js", () => ({
  jobEmbeddingRepository: {
    replaceEmbeddings: async (jobId: string, chunks: EmbeddedJobChunk[]) => {
      store.embeddings.set(jobId, [...chunks]);
    },
    countByJobId: async (jobId: string) => store.embeddings.get(jobId)?.length ?? 0,
  },
}));

vi.mock("../../embeddings/provider.js", () => ({
  embeddingProvider: embeddingApi,
}));

function setStatus(id: string, status: string, failureReason: string | null) {
  const entry = store.rawJobs.get(id);
  if (entry) Object.assign(entry, { status, failureReason });
}

function insertJob(rawJobId: string, canonical: CanonicalJob) {
  const job = {
    id: `job-${store.nextJobId++}`,
    rawJobId,
    canonicalData: canonical,
    schemaVersion: canonical.metadata.parserVersion,
  };
  store.jobs.set(job.id, job);
  return job;
}

const { processRawJob } = await import("./rawJobProcessor.js");

const RAW = loadRawJobFixture("google", "senior-swe-with-salary");

const rawState = () => store.rawJobs.get(RAW.id)!;
const savedJobs = () => [...store.jobs.values()].filter((j) => j.rawJobId === RAW.id);
const embeddingsFor = (jobId: string) => store.embeddings.get(jobId)?.length ?? 0;

// A transient network failure from the embedding provider.
const transient = () => new Error("fetch failed: connect ECONNREFUSED 127.0.0.1:443");
// A deterministic failure: retrying cannot help.
const permanent = () => new Error("Gemini embeddings failed (400): model not found");

beforeEach(() => {
  store.rawJobs.clear();
  store.jobs.clear();
  store.embeddings.clear();
  store.nextJobId = 1;
  store.rawJobs.set(RAW.id, { row: RAW, status: "QUEUED", failureReason: null });

  embeddingApi.embed.mockReset();
  embeddingApi.embed.mockImplementation(async (texts) => texts.map(() => [0.1, 0.2, 0.3]));

  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "dir").mockImplementation(() => {});
});

describe("processRawJob", () => {
  it("processes a new raw job into one job with embeddings and marks it completed", async () => {
    await expect(processRawJob(RAW.id)).resolves.toBe("completed");

    expect(savedJobs()).toHaveLength(1);
    expect(embeddingsFor(savedJobs()[0]!.id)).toBeGreaterThan(0);
    expect(rawState().status).toBe("COMPLETED");
  });

  // (a) Embedding fails transiently, then the queue retries.
  it("recovers on retry after a transient embedding failure", async () => {
    embeddingApi.embed.mockRejectedValueOnce(transient());

    await expect(processRawJob(RAW.id)).rejects.toThrow("ECONNREFUSED");

    // The retry, with the embedding API healthy again.
    await expect(processRawJob(RAW.id)).resolves.toBe("completed");

    expect(savedJobs()).toHaveLength(1);
    expect(embeddingsFor(savedJobs()[0]!.id)).toBeGreaterThan(0);
    expect(rawState().status).toBe("COMPLETED");
    expect(rawState().failureReason).toBeNull();
  });

  // (a, legacy) A job row left without embeddings by the old non-atomic code.
  it("repairs a job saved without embeddings instead of skipping it", async () => {
    const canonical = await googleCanonicalProvider.map(RAW);
    store.jobs.set("legacy-job", {
      id: "legacy-job",
      rawJobId: RAW.id,
      canonicalData: canonical,
      schemaVersion: "1.0.0",
    });

    await expect(processRawJob(RAW.id)).resolves.toBe("completed");

    expect(savedJobs()).toHaveLength(1);
    expect(embeddingsFor("legacy-job")).toBeGreaterThan(0);
    expect(rawState().status).toBe("COMPLETED");
  });

  // Legacy rows predate metadata.providerId; the repair backfills it from the
  // raw job's platform instead of rejecting the row.
  it("repairs a legacy job whose canonical data has no providerId", async () => {
    const canonical = await googleCanonicalProvider.map(RAW);
    const { providerId: _dropped, ...legacyMetadata } = canonical.metadata;
    store.jobs.set("legacy-job", {
      id: "legacy-job",
      rawJobId: RAW.id,
      canonicalData: { ...canonical, metadata: legacyMetadata },
      schemaVersion: "1.0.0",
    });

    await expect(processRawJob(RAW.id)).resolves.toBe("completed");

    expect(embeddingsFor("legacy-job")).toBeGreaterThan(0);
    expect(rawState().status).toBe("COMPLETED");
  });

  // (b) Fully processed already: nothing to redo, but the status must be right.
  it("skips a job that already has embeddings and marks it completed", async () => {
    await processRawJob(RAW.id);
    store.rawJobs.get(RAW.id)!.status = "QUEUED"; // re-enqueued by a requeue script
    embeddingApi.embed.mockClear();

    await expect(processRawJob(RAW.id)).resolves.toBe("skipped");

    expect(embeddingApi.embed).not.toHaveBeenCalled();
    expect(savedJobs()).toHaveLength(1);
    expect(rawState().status).toBe("COMPLETED");
  });

  // A page whose text yields nothing (layout change, blocked scrape) must be
  // rejected as a parse failure, not saved and embedded as an empty job.
  it("does not save a job when extraction yields nothing", async () => {
    const empty = { ...RAW, id: "raw-empty", rawText: "" };
    store.rawJobs.set(empty.id, { row: empty, status: "QUEUED", failureReason: null });

    await expect(processRawJob(empty.id)).resolves.toBe("failed");

    expect([...store.jobs.values()].filter((j) => j.rawJobId === empty.id)).toHaveLength(0);
    expect(embeddingApi.embed).not.toHaveBeenCalled();
    expect(store.rawJobs.get(empty.id)!.status).toBe("FAILED");
    expect(store.rawJobs.get(empty.id)!.failureReason).toContain("job.title");
  });

  // (c) Deterministic embedding failure: fail once, save nothing, do not retry.
  it("marks the raw job failed and saves nothing on a non-retryable embedding failure", async () => {
    embeddingApi.embed.mockRejectedValue(permanent());

    await expect(processRawJob(RAW.id)).resolves.toBe("failed");

    expect(savedJobs()).toHaveLength(0);
    expect(rawState().status).toBe("FAILED");
    expect(rawState().failureReason).toContain("not found");
  });
});
