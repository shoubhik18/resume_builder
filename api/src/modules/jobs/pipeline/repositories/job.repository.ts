import { asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "../../db/client.js";
import { jobEmbeddings, jobs, rawJobs } from "../../db/schema.js";

import { toJobEmbeddingRows } from "../embeddings/jobEmbedding.repository.js";

import { CANONICAL_JOB_SCHEMA_VERSION } from "../schemas/canonicalJob.schema.js";

import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "../embeddings/jobEmbedding.types.js";

export interface ReprocessCandidate {
  jobId: string;
  rawJobId: string;
  platform: string | null;
  title: string;
  rawStatus: string;
  parserVersion: string | null;
}

class JobRepository {
  /**
   * Saves a canonical job and its embeddings in one transaction, so a job row
   * never exists without its embeddings (the queue's skip check relies on it).
   */
  async createWithEmbeddings(
    rawJobId: string,
    canonicalJob: CanonicalJob,
    chunks: readonly EmbeddedJobChunk[],
  ) {
    return db.transaction(async (tx) => {
      const [saved] = await tx
        .insert(jobs)
        .values({
          rawJobId,

          canonicalData: canonicalJob,

          // The canonical schema version. The provider's own parser version
          // lives in canonicalData.metadata.parserVersion.
          schemaVersion: CANONICAL_JOB_SCHEMA_VERSION,
        })
        .returning();

      if (!saved) {
        throw new Error(`Failed to create job for rawJobId: ${rawJobId}`);
      }

      const rows = toJobEmbeddingRows(saved.id, chunks);

      if (rows.length > 0) {
        await tx.insert(jobEmbeddings).values(rows);
      }

      return saved;
    });
  }

  /**
   * Re-parse path: overwrites an existing job's canonical data and replaces
   * its embeddings in one transaction. The job id stays the same, so anything
   * that refers to the job (URLs, recommendations) keeps working.
   */
  async replaceCanonicalWithEmbeddings(
    jobId: string,
    canonicalJob: CanonicalJob,
    chunks: readonly EmbeddedJobChunk[],
  ) {
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(jobs)
        .set({
          canonicalData: canonicalJob,
          schemaVersion: CANONICAL_JOB_SCHEMA_VERSION,
        })
        .where(eq(jobs.id, jobId))
        .returning();

      if (!updated) {
        throw new Error(`Cannot reprocess job ${jobId}: it does not exist`);
      }

      await tx.delete(jobEmbeddings).where(eq(jobEmbeddings.jobId, jobId));

      const rows = toJobEmbeddingRows(jobId, chunks);

      if (rows.length > 0) {
        await tx.insert(jobEmbeddings).values(rows);
      }

      return updated;
    });
  }

  /**
   * Jobs to re-parse: those whose canonical data was produced by the given
   * parser version, or one job by its raw job id. Oldest first.
   */
  async findForReprocess(
    filter: { parserVersion: string } | { rawJobId: string },
    limit?: number,
  ): Promise<ReprocessCandidate[]> {
    const where =
      "rawJobId" in filter
        ? eq(jobs.rawJobId, filter.rawJobId)
        : sql`${jobs.canonicalData}->'metadata'->>'parserVersion' = ${filter.parserVersion}`;

    const query = db
      .select({
        jobId: jobs.id,
        rawJobId: jobs.rawJobId,
        platform: rawJobs.platform,
        title: rawJobs.jobTitle,
        rawStatus: rawJobs.status,
        parserVersion: sql<string | null>`${jobs.canonicalData}->'metadata'->>'parserVersion'`,
      })
      .from(jobs)
      .innerJoin(rawJobs, eq(rawJobs.id, jobs.rawJobId))
      .where(where)
      .orderBy(asc(jobs.createdAt));

    return limit ? query.limit(limit) : query;
  }

  async create(rawJobId: string, canonicalJob: CanonicalJob) {
    const [saved] = await db
      .insert(jobs)
      .values({
        rawJobId,

        canonicalData: canonicalJob,

        schemaVersion: canonicalJob.metadata.parserVersion,
      })
      .returning();

    if (!saved) {
      throw new Error(`Failed to create job for rawJobId: ${rawJobId}`);
    }

    return saved;
  }

  async findByRawJobId(rawJobId: string) {
    const [job] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.rawJobId, rawJobId))
      .limit(1);

    return job ?? null;
  }

  async findById(id: string) {
    const job = await db.query.jobs.findFirst({
      where: eq(jobs.id, id),
      with: {
        rawJob: true,
      },
    });

    return job ?? null;
  }

  async delete(id: string) {
    const [deleted] = await db
      .delete(jobs)
      .where(eq(jobs.id, id))
      .returning();

    return deleted;
  }

  async findManyByIds(ids: string[]) {
    return db.select().from(jobs).where(inArray(jobs.id, ids));
  }

  /** Jobs with their raw job (URL, scrape date), in one query. */
  async findManyWithRawJob(ids: string[]) {
    if (ids.length === 0) return [];

    return db.query.jobs.findMany({
      where: inArray(jobs.id, ids),
      with: { rawJob: true },
    });
  }
}

export const jobRepository = new JobRepository();
