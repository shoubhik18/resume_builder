import { and, asc, eq, inArray, or } from "drizzle-orm";

import { db } from "../../db/client.js";
import { jobs, rawJobs } from "../../db/schema.js";

import { computeContentHash } from "../dedup/contentHash.js";
import {
  classifyIncomingRawJobs,
  type IncomingRawJob,
  type StoredRawJobIdentity,
} from "../dedup/rawJobDeduplication.js";

import type { RawJob } from "../types/rawJob.types.js";
import type { RawJobPersistenceResult } from "../types/scraper.types.js";

const IDENTITY_COLUMNS = {
  id: rawJobs.id,
  jobUrl: rawJobs.jobUrl,
  platform: rawJobs.platform,
  platformJobId: rawJobs.platformJobId,
  contentHash: rawJobs.contentHash,
  scrapedAt: rawJobs.scrapedAt,
};

class RawJobRepository {
  async findById(id: string) {
    const [rawJob] = await db
      .select()
      .from(rawJobs)
      .where(eq(rawJobs.id, id))
      .limit(1);

    return rawJob ?? null;
  }

  async create(job: RawJob) {
    return this.insert({ ...job, contentHash: computeContentHash(job.rawText) });
  }

  private async insert(job: RawJob & { contentHash: string }) {
    const [saved] = await db
      .insert(rawJobs)
      .values({
        jobUrl: job.jobUrl,

        platform: job.platform ?? null,
        platformJobId: job.platformJobId ?? null,

        companyName: job.companyName,
        companyWebsite: job.companyWebsite ?? null,
        companyLogoUrl: job.companyLogoUrl ?? null,

        jobTitle: job.jobTitle,

        rawHtml: job.rawHtml ?? null,
        rawText: job.rawText,
        rawJson: job.rawJson ?? null,

        location: job.location ?? null,

        scrapedAt: job.scrapedAt,

        contentHash: job.contentHash,
      })
      .returning();

    return saved;
  }

  /** Stored rows sharing a URL, site job id or content hash with any candidate. */
  async findIdentityMatches(candidates: readonly IncomingRawJob[]): Promise<StoredRawJobIdentity[]> {
    const idsByPlatform = new Map<string, string[]>();

    for (const { platform, platformJobId } of candidates) {
      if (platform && platformJobId) {
        idsByPlatform.set(platform, [...(idsByPlatform.get(platform) ?? []), platformJobId]);
      }
    }

    return db
      .select(IDENTITY_COLUMNS)
      .from(rawJobs)
      .where(
        or(
          inArray(rawJobs.jobUrl, candidates.map((c) => c.jobUrl)),
          inArray(rawJobs.contentHash, candidates.map((c) => c.contentHash)),
          ...[...idsByPlatform].map(([platform, ids]) =>
            and(eq(rawJobs.platform, platform), inArray(rawJobs.platformJobId, ids)),
          ),
        ),
      );
  }

  /** Every raw job's identity plus its text, for the deduplication cleanup. */
  async findAllForDeduplication() {
    return db
      .select({ ...IDENTITY_COLUMNS, jobTitle: rawJobs.jobTitle, rawText: rawJobs.rawText })
      .from(rawJobs);
  }

  /** Raw jobs to check for expiry, oldest scrape first (most likely gone). */
  async findForAvailabilityCheck({ platform, limit }: { platform?: string; limit?: number } = {}) {
    const query = db
      .select({
        id: rawJobs.id,
        platform: rawJobs.platform,
        platformJobId: rawJobs.platformJobId,
        jobUrl: rawJobs.jobUrl,
        jobTitle: rawJobs.jobTitle,
        contentHash: rawJobs.contentHash,
        scrapedAt: rawJobs.scrapedAt,
      })
      .from(rawJobs)
      .where(platform ? eq(rawJobs.platform, platform) : undefined)
      .orderBy(asc(rawJobs.scrapedAt));

    return limit ? await query.limit(limit) : await query;
  }

  /** Full rows of these raw jobs and their jobs, for a backup before deleting. */
  async exportWithJobs(ids: readonly string[]) {
    return {
      rawJobs: await db.select().from(rawJobs).where(inArray(rawJobs.id, [...ids])),
      jobs: await db.select().from(jobs).where(inArray(jobs.rawJobId, [...ids])),
    };
  }

  /** Deletes raw jobs; their jobs and embeddings go with them (cascade). */
  async deleteByIds(ids: readonly string[]) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < ids.length; i += 500) {
        await tx.delete(rawJobs).where(inArray(rawJobs.id, ids.slice(i, i + 500)));
      }
    });
  }

  /**
   * Cleanup, in one transaction: deletes the duplicate raw jobs (their jobs
   * and embeddings go with them, by cascade), then rewrites contentHash for
   * the remaining rows that still hold a legacy value.
   */
  async removeDuplicates(
    removeIds: readonly string[],
    hashUpdates: readonly { id: string; contentHash: string }[],
  ) {
    await db.transaction(async (tx) => {
      for (let i = 0; i < removeIds.length; i += 500) {
        await tx.delete(rawJobs).where(inArray(rawJobs.id, removeIds.slice(i, i + 500)));
      }

      for (const { id, contentHash } of hashUpdates) {
        await tx.update(rawJobs).set({ contentHash }).where(eq(rawJobs.id, id));
      }
    });
  }

  async createMany(jobs: RawJob[]): Promise<RawJobPersistenceResult> {
    if (jobs.length === 0) {
      return {
        inserted: [],
        duplicates: 0,
        failed: 0,
      };
    }

    const candidates = jobs.map((job) => ({
      ...job,
      contentHash: computeContentHash(job.rawText),
    }));

    const stored = await this.findIdentityMatches(candidates);
    const { fresh, duplicates } = classifyIncomingRawJobs(candidates, stored);

    // The same site now serves a stored posting at a new URL: keep its link live.
    for (const duplicate of duplicates) {
      if (!duplicate.refreshUrl || !duplicate.duplicateOf) continue;

      try {
        await db
          .update(rawJobs)
          .set({
            jobUrl: duplicate.candidate.jobUrl,
            platformJobId: duplicate.candidate.platformJobId ?? null,
          })
          .where(eq(rawJobs.id, duplicate.duplicateOf));
      } catch (error) {
        console.error(`Failed to refresh the URL of RawJob ${duplicate.duplicateOf}`);
        console.error(error);
      }
    }

    const inserted = [];

    let failed = 0;

    for (const job of fresh) {
      try {
        const saved = await this.insert(job);

        if (saved) {
          inserted.push(saved);
        }
      } catch (error) {
        failed++;

        console.error(`Failed to save RawJob: ${job.jobTitle}`);

        console.error(error);
      }
    }

    return {
      inserted,

      duplicates: duplicates.length,

      failed,
    };
  }

  async markQueued(id: string) {
    const [updated] = await db
      .update(rawJobs)
      .set({
        status: "QUEUED",
        failureReason: null,
      })
      .where(eq(rawJobs.id, id))
      .returning();

    return updated;
  }

  async markProcessing(id: string) {
    const [updated] = await db
      .update(rawJobs)
      .set({
        status: "PROCESSING",
        failureReason: null,
      })
      .where(eq(rawJobs.id, id))
      .returning();

    return updated;
  }

  async markCompleted(id: string) {
    const [updated] = await db
      .update(rawJobs)
      .set({
        status: "COMPLETED",
        processedAt: new Date(),
        failureReason: null,
      })
      .where(eq(rawJobs.id, id))
      .returning();

    return updated;
  }

  async markFailed(id: string, reason: string) {
    const [updated] = await db
      .update(rawJobs)
      .set({
        status: "FAILED",
        failureReason: reason,
      })
      .where(eq(rawJobs.id, id))
      .returning();

    return updated;
  }
}

export const rawJobRepository = new RawJobRepository();
