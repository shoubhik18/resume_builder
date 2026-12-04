import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadRawJobFixture } from "../__fixtures__/loadRawJobFixture.js";
import { googleCanonicalProvider } from "../providers/google/googleCanonicalProvider.js";
import { googleSectionExtractor } from "../providers/google/googleSectionExtractor.js";

import type { RawJob } from "../../db/schema.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "../embeddings/jobEmbedding.types.js";

/* ============================================================================
 * In-memory stand-ins for the DB (repositories) and the embedding API.
 * Mapping, normalizing, validating and chunking run for real.
 * ==========================================================================*/

type StoredJob = { id: string; rawJobId: string; canonicalData: unknown };

const store = vi.hoisted(() => ({
  rawJobs: new Map<string, { row: RawJob; status: string }>(),
  jobs: new Map<string, StoredJob>(),
  embeddings: new Map<string, unknown[]>(),
}));

const embeddingApi = vi.hoisted(() => ({
  embed: vi.fn<(texts: string[], kind: string) => Promise<number[][]>>(),
}));

vi.mock("../../scraper/repositories/rawJob.repository.js", () => ({
  rawJobRepository: {
    markCompleted: async (id: string) => {
      const entry = store.rawJobs.get(id);
      if (entry) entry.status = "COMPLETED";
    },
  },
}));

vi.mock("../repositories/job.repository.js", () => ({
  jobRepository: {
    findById: async (id: string) => {
      const job = store.jobs.get(id);
      return job ? { ...job, rawJob: store.rawJobs.get(job.rawJobId)?.row ?? null } : null;
    },
    // Atomic: canonical data and embeddings are replaced together or not at all.
    replaceCanonicalWithEmbeddings: async (
      jobId: string,
      canonical: CanonicalJob,
      chunks: EmbeddedJobChunk[],
    ) => {
      const job = store.jobs.get(jobId);
      if (!job) throw new Error(`Cannot reprocess job ${jobId}: it does not exist`);
      job.canonicalData = canonical;
      store.embeddings.set(jobId, [...chunks]);
      return job;
    },
  },
}));

vi.mock("../../embeddings/provider.js", () => ({
  embeddingProvider: embeddingApi,
}));

const { reprocessJob } = await import("./jobReprocessor.js");

const RAW = loadRawJobFixture("google", "senior-swe-with-salary");
const OLD_EMBEDDINGS = ["old-chunk-1", "old-chunk-2"];

/** A job as the 1.0.0 parser stored it: old version, no providerId. */
async function seedLegacyJob(raw: RawJob, rawStatus: string, embeddings: unknown[] | null) {
  const canonical = await googleCanonicalProvider.map(RAW);
  const { providerId: _dropped, ...metadata } = canonical.metadata;
  const legacy = { ...canonical, metadata: { ...metadata, parserVersion: "1.0.0" } };

  store.rawJobs.set(raw.id, { row: raw, status: rawStatus });
  store.jobs.set("legacy-job", { id: "legacy-job", rawJobId: raw.id, canonicalData: legacy });
  if (embeddings) store.embeddings.set("legacy-job", [...embeddings]);

  return legacy;
}

const job = () => store.jobs.get("legacy-job")!;
const metadataOf = (j: StoredJob) => (j.canonicalData as CanonicalJob).metadata;

beforeEach(() => {
  store.rawJobs.clear();
  store.jobs.clear();
  store.embeddings.clear();

  embeddingApi.embed.mockReset();
  embeddingApi.embed.mockImplementation(async (texts) => texts.map(() => [0.1, 0.2, 0.3]));

  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "dir").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("reprocessJob", () => {
  it("re-parses a stale job in place with the current parser", async () => {
    await seedLegacyJob(RAW, "COMPLETED", OLD_EMBEDDINGS);

    await expect(reprocessJob("legacy-job")).resolves.toEqual({ outcome: "reprocessed" });

    expect([...store.jobs.keys()]).toEqual(["legacy-job"]);
    expect(metadataOf(job())).toMatchObject({
      parserVersion: googleSectionExtractor.version,
      providerId: "Google Careers",
    });
  });

  it("replaces the old embeddings with new ones", async () => {
    await seedLegacyJob(RAW, "COMPLETED", OLD_EMBEDDINGS);

    await reprocessJob("legacy-job");

    const embeddings = store.embeddings.get("legacy-job")!;
    expect(embeddings.length).toBeGreaterThan(0);
    expect(embeddings).not.toEqual(expect.arrayContaining(OLD_EMBEDDINGS));
  });

  // The job left half-saved by the old non-atomic pipeline.
  it("fixes a raw job stuck in PROCESSING whose job has no embeddings", async () => {
    await seedLegacyJob(RAW, "PROCESSING", null);

    await expect(reprocessJob("legacy-job")).resolves.toEqual({ outcome: "reprocessed" });

    expect(store.embeddings.get("legacy-job")!.length).toBeGreaterThan(0);
    expect(store.rawJobs.get(RAW.id)!.status).toBe("COMPLETED");
  });

  it("leaves the job untouched when the current parser rejects the posting", async () => {
    const unparseable = { ...RAW, id: "raw-empty", rawText: "" };
    const legacy = await seedLegacyJob(unparseable, "COMPLETED", OLD_EMBEDDINGS);

    const result = await reprocessJob("legacy-job");

    expect(result).toEqual({ outcome: "rejected", reason: expect.stringContaining("job.title") });
    expect(job().canonicalData).toEqual(legacy);
    expect(store.embeddings.get("legacy-job")).toEqual(OLD_EMBEDDINGS);
    expect(embeddingApi.embed).not.toHaveBeenCalled();
  });

  // Ollama down: stop the run instead of rejecting every remaining job.
  it("throws and leaves the job untouched when embedding fails", async () => {
    const legacy = await seedLegacyJob(RAW, "COMPLETED", OLD_EMBEDDINGS);
    embeddingApi.embed.mockRejectedValue(
      new Error("fetch failed: connect ECONNREFUSED 127.0.0.1:11434"),
    );

    await expect(reprocessJob("legacy-job")).rejects.toThrow("ECONNREFUSED");

    expect(job().canonicalData).toEqual(legacy);
    expect(store.embeddings.get("legacy-job")).toEqual(OLD_EMBEDDINGS);
  });

  it("throws when the job does not exist", async () => {
    await expect(reprocessJob("nope")).rejects.toThrow("nope");
  });
});
