import { env } from "@/config/env";

import type { CanonicalResume } from "../resumes/schemas/canonicalResume.schema.js";
import { fetchAdzunaIndia, isAdzunaConfigured } from "./adapters/adzunaIndia.adapter.js";
import { fetchJsearchIndia, isJsearchConfigured } from "./adapters/jsearchIndia.adapter.js";
import { buildIndiaQueryPlan } from "./indiaQueryGenerator.js";
import { locationMatchesUserPref } from "./indiaLocations.js";
import { getFetchCache, saveFetchCache, upsertIngestedJobs, findIngestedByIds } from "./ingestedJob.repository.js";
import { rankIngestedListings } from "./indiaRanking.service.js";
import type { IngestedJob } from "./types.js";
import type { RecommendationJob } from "../jobs.types.js";
import { ingestionRateLimit } from "./rateLimit.js";

export type IngestionStatus = "ok" | "no_keys" | "no_results" | "rate_limited";

export interface IndiaRecommendationResult {
  jobs: RecommendationJob[];
  total: number;
  ingestionStatus: IngestionStatus;
  publishersUsed: string[];
}

function dedupeIngested(jobs: IngestedJob[]): IngestedJob[] {
  const map = new Map<string, IngestedJob>();
  for (const job of jobs) {
    const existing = map.get(job.fingerprint);
    if (!existing || job.skills.length > existing.skills.length) {
      map.set(job.fingerprint, job);
    }
  }
  return [...map.values()];
}

export function isIndiaIngestionConfigured(): boolean {
  return env.jobIngestionEnabled && (isAdzunaConfigured() || isJsearchConfigured());
}

export async function recommendIndiaJobs(
  resumeId: string,
  userId: string,
  resume: CanonicalResume,
  resumeSkills: readonly string[],
): Promise<IndiaRecommendationResult> {
  if (!env.jobIngestionEnabled) {
    return { jobs: [], total: 0, ingestionStatus: "no_keys", publishersUsed: [] };
  }

  if (!isAdzunaConfigured() && !isJsearchConfigured()) {
    return { jobs: [], total: 0, ingestionStatus: "no_keys", publishersUsed: [] };
  }

  if (!ingestionRateLimit.allow(userId)) {
    return { jobs: [], total: 0, ingestionStatus: "rate_limited", publishersUsed: [] };
  }

  const plan = buildIndiaQueryPlan(resume);
  const ttlMs = env.jobCacheTtlMinutes * 60_000;
  const now = new Date();

  const cached = await getFetchCache(resumeId, plan.queryHash);
  if (cached && cached.expiresAt > now) {
    const rows = await findIngestedByIds(cached.listingIds);
    const jobs = rankIngestedListings(rows, resumeSkills);
    return {
      jobs,
      total: jobs.length,
      ingestionStatus: jobs.length > 0 ? "ok" : "no_results",
      publishersUsed: [...new Set(rows.map((r) => r.publisher))],
    };
  }

  ingestionRateLimit.record(userId);

  const collected: IngestedJob[] = [];
  const publishersUsed: string[] = [];

  for (const variant of plan.variants) {
    const tasks: Promise<IngestedJob[]>[] = [];
    if (isJsearchConfigured()) tasks.push(fetchJsearchIndia(variant));
    if (isAdzunaConfigured()) tasks.push(fetchAdzunaIndia(variant));
    const batches = await Promise.all(tasks);
    for (const batch of batches) {
      for (const job of batch) {
        if (!locationMatchesUserPref(job.location, variant.where) && !variant.remote) continue;
        collected.push(job);
        if (!publishersUsed.includes(job.publisher)) publishersUsed.push(job.publisher);
      }
    }
  }

  const deduped = dedupeIngested(collected);
  const ids = await upsertIngestedJobs(deduped);
  const expiresAt = new Date(now.getTime() + ttlMs);
  await saveFetchCache({
    resumeId,
    userId,
    queryHash: plan.queryHash,
    listingIds: ids,
    fetchedAt: now,
    expiresAt,
  });

  const rows = await findIngestedByIds(ids);
  const jobs = rankIngestedListings(rows, resumeSkills);

  return {
    jobs,
    total: jobs.length,
    ingestionStatus: jobs.length > 0 ? "ok" : "no_results",
    publishersUsed,
  };
}