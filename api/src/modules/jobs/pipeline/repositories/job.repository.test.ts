import { beforeEach, describe, expect, it, vi } from "vitest";

import { jobEmbeddings, jobs } from "../../db/schema.js";
import { CANONICAL_JOB_SCHEMA_VERSION } from "../schemas/canonicalJob.schema.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "../embeddings/jobEmbedding.types.js";

/* A fake Drizzle client that records every write made inside a transaction. */
const inserts = vi.hoisted(() => [] as { table: unknown; values: unknown }[]);
const writes = vi.hoisted(() => [] as { op: "insert" | "update" | "delete"; table: unknown; values?: unknown }[]);
const updateFinds = vi.hoisted(() => ({ rows: 1 }));

vi.mock("../../db/client.js", () => {
  const thenable = <T>(rows: T) => ({
    returning: async () => rows,
    then: (resolve: (v: unknown) => unknown) => resolve(undefined),
  });

  const tx = {
    insert: (table: unknown) => ({
      values: (values: unknown) => {
        inserts.push({ table, values });
        writes.push({ op: "insert", table, values });
        return thenable([{ id: "job-1", ...(values as object) }]);
      },
    }),
    update: (table: unknown) => ({
      set: (values: unknown) => ({
        where: () => {
          writes.push({ op: "update", table, values });
          return thenable(updateFinds.rows > 0 ? [{ id: "job-7", ...(values as object) }] : []);
        },
      }),
    }),
    delete: (table: unknown) => ({
      where: () => {
        writes.push({ op: "delete", table });
        return thenable([]);
      },
    }),
  };

  return { db: { transaction: async (cb: (t: typeof tx) => unknown) => cb(tx) } };
});

const { jobRepository } = await import("./job.repository.js");

// parserVersion deliberately differs from the schema version.
const canonical = {
  metadata: {
    providerId: "Google Careers",
    parserVersion: "google-extractor-9.9.9",
    processedAt: "2026-01-01T00:00:00.000Z",
  },
} as unknown as CanonicalJob;

beforeEach(() => {
  inserts.length = 0;
  writes.length = 0;
  updateFinds.rows = 1;
});

describe("jobRepository.replaceCanonicalWithEmbeddings", () => {
  const chunk: EmbeddedJobChunk = { chunkIndex: 0, chunkType: "JOB_SUMMARY", content: "summary", embedding: [0.1] };

  it("updates the job in place, then replaces its embeddings, in one transaction", async () => {
    await jobRepository.replaceCanonicalWithEmbeddings("job-7", canonical, [chunk]);

    expect(writes.map((w) => [w.op, w.table])).toEqual([
      ["update", jobs],
      ["delete", jobEmbeddings],
      ["insert", jobEmbeddings],
    ]);
    expect(writes[0]?.values).toMatchObject({
      canonicalData: canonical,
      schemaVersion: CANONICAL_JOB_SCHEMA_VERSION,
    });
    expect(writes[2]?.values).toEqual([
      expect.objectContaining({ jobId: "job-7", chunkContent: "summary" }),
    ]);
  });

  it("throws, writing no embeddings, when the job row does not exist", async () => {
    updateFinds.rows = 0;

    await expect(
      jobRepository.replaceCanonicalWithEmbeddings("missing", canonical, [chunk]),
    ).rejects.toThrow("missing");

    expect(writes.filter((w) => w.table === jobEmbeddings)).toEqual([]);
  });
});

describe("jobRepository.createWithEmbeddings", () => {
  it("stores the canonical schema version, not the provider's parser version", async () => {
    await jobRepository.createWithEmbeddings("raw-1", canonical, []);

    const jobInsert = inserts.find((i) => i.table === jobs);

    expect(jobInsert?.values).toMatchObject({
      rawJobId: "raw-1",
      schemaVersion: CANONICAL_JOB_SCHEMA_VERSION,
    });
  });

  it("writes the embeddings against the new job id in the same transaction", async () => {
    await jobRepository.createWithEmbeddings("raw-1", canonical, [
      { chunkIndex: 0, chunkType: "JOB_SUMMARY", content: "summary", embedding: [0.1] },
    ]);

    const embeddingInsert = inserts.find((i) => i.table === jobEmbeddings);

    expect(embeddingInsert?.values).toEqual([
      {
        jobId: "job-1",
        chunkIndex: 0,
        chunkType: "JOB_SUMMARY",
        chunkContent: "summary",
        embedding: [0.1],
        metadata: null,
      },
    ]);
  });
});
