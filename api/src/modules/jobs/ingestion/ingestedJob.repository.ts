import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "../db/client.js";
import { ingestedJobs, recommendationFetchCache } from "../db/schema.js";
import type { IngestedJob } from "./types.js";

function rowFromIngested(job: IngestedJob) {
  return {
    source: job.source,
    externalId: job.externalId,
    fingerprint: job.fingerprint,
    title: job.title,
    company: job.company,
    location: job.location,
    description: job.description,
    applyUrl: job.applyUrl,
    publisher: job.publisher,
    skills: job.skills,
    employmentType: job.employmentType ?? null,
    workMode: job.workMode ?? null,
    compensationText: job.compensationText ?? null,
    salaryMinInr: job.salaryMinInr ?? null,
    salaryMaxInr: job.salaryMaxInr ?? null,
    postedAt: job.postedAt ?? null,
    rawPayload: job.rawPayload,
    updatedAt: new Date(),
  };
}

export async function upsertIngestedJobs(jobs: IngestedJob[]): Promise<string[]> {
  const ids: string[] = [];
  for (const job of jobs) {
    const [inserted] = await db
      .insert(ingestedJobs)
      .values(rowFromIngested(job))
      .onConflictDoUpdate({
        target: ingestedJobs.fingerprint,
        set: rowFromIngested(job),
      })
      .returning({ id: ingestedJobs.id });
    if (inserted) ids.push(inserted.id);
  }
  return [...new Set(ids)];
}

export async function findIngestedByIds(ids: string[]) {
  if (ids.length === 0) return [];
  return db.select().from(ingestedJobs).where(inArray(ingestedJobs.id, ids));
}

export async function findIngestedById(id: string) {
  const [row] = await db.select().from(ingestedJobs).where(eq(ingestedJobs.id, id)).limit(1);
  return row ?? null;
}

export async function getFetchCache(resumeId: string, queryHash: string) {
  const [row] = await db
    .select()
    .from(recommendationFetchCache)
    .where(and(eq(recommendationFetchCache.resumeId, resumeId), eq(recommendationFetchCache.queryHash, queryHash)))
    .limit(1);
  return row ?? null;
}

export async function saveFetchCache(input: {
  resumeId: string;
  userId: string;
  queryHash: string;
  listingIds: string[];
  fetchedAt: Date;
  expiresAt: Date;
}) {
  await db
    .insert(recommendationFetchCache)
    .values({
      resumeId: input.resumeId,
      userId: input.userId,
      queryHash: input.queryHash,
      listingIds: input.listingIds,
      fetchedAt: input.fetchedAt,
      expiresAt: input.expiresAt,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [recommendationFetchCache.resumeId, recommendationFetchCache.queryHash],
      set: {
        listingIds: input.listingIds,
        fetchedAt: input.fetchedAt,
        expiresAt: input.expiresAt,
        userId: input.userId,
        updatedAt: new Date(),
      },
    });
}

export async function countIngestedBySource(): Promise<Record<string, number>> {
  const rows = await db
    .select({ source: ingestedJobs.source, count: sql<number>`count(*)::int` })
    .from(ingestedJobs)
    .groupBy(ingestedJobs.source);
  const out: Record<string, number> = {};
  for (const row of rows) out[row.source ?? "unknown"] = row.count ?? 0;
  return out;
}