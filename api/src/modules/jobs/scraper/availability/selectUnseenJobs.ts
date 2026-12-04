import { computeContentHash } from "../dedup/contentHash.js";

/**
 * Stored jobs (of one platform) that a scrape of that platform did not see,
 * matched by the same identities as deduplication: URL, site job id, or
 * content hash. These are the expiry candidates; each is still confirmed
 * against the site before anything is deleted.
 */
export function selectUnseenJobs<
  T extends { jobUrl: string; platformJobId: string | null; contentHash: string },
>(
  stored: readonly T[],
  scraped: readonly { jobUrl: string; platformJobId?: string | null; rawText: string }[],
): T[] {
  const urls = new Set(scraped.map((job) => job.jobUrl));
  const ids = new Set(scraped.flatMap((job) => (job.platformJobId ? [job.platformJobId] : [])));
  const hashes = new Set(scraped.map((job) => computeContentHash(job.rawText)));

  return stored.filter(
    (job) =>
      !urls.has(job.jobUrl) &&
      !(job.platformJobId && ids.has(job.platformJobId)) &&
      !hashes.has(job.contentHash),
  );
}
