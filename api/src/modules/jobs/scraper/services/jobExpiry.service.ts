import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { getAvailabilityChecker } from "../availability/availabilityCheckerRegistry.js";
import { checkAvailability, type JobAvailabilityChecker } from "../availability/checkAvailability.js";
import { selectUnseenJobs } from "../availability/selectUnseenJobs.js";
import { rawJobRepository } from "../repositories/rawJob.repository.js";

export interface ExpiryCandidate {
  id: string;
  platform: string | null;
  platformJobId: string | null;
  jobUrl: string;
  jobTitle: string;
  contentHash: string;
  scrapedAt: Date;
}

export interface ExpiryTotals {
  open: number;
  expired: number;
  unknown: number;
  unsupported: number;
  deleted: number;
  /** True when the run stopped because the site seemed to be rate limiting. */
  stoppedEarly: boolean;
}

export interface ExpiryOptions {
  /** False = dry run: check, but delete nothing. */
  apply?: boolean;
  concurrency?: number;
  batchSize?: number;
  onProgress?: (done: number, total: number, totals: ExpiryTotals) => void;
}

interface ExpiryDeps {
  checkerFor: (platform: string) => JobAvailabilityChecker | undefined;
  repository: {
    findForAvailabilityCheck(filter?: { platform?: string }): Promise<ExpiryCandidate[]>;
    exportWithJobs(ids: string[]): Promise<unknown>;
    deleteByIds(ids: string[]): Promise<void>;
  };
  writeBackup: (record: unknown) => void;
  sleep?: (ms: number) => Promise<void>;
}

const SUSPICIOUS_UNKNOWN_RATIO = 0.5;
const MAX_SUSPICIOUS_BATCHES = 3;
const COOL_DOWN_MS = 60_000;

export function createJobExpiryService(deps: ExpiryDeps) {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  /**
   * Checks the candidates against their sites in batches and deletes (after
   * backing up) the ones the site confirms are taken down. Unknown results
   * are kept. Stops early if most results come back unknown three batches
   * in a row, which usually means the site is rate limiting.
   */
  async function expire(
    candidates: readonly ExpiryCandidate[],
    { apply = true, concurrency = 4, batchSize = 200, onProgress }: ExpiryOptions = {},
  ): Promise<ExpiryTotals> {
    const totals: ExpiryTotals = { open: 0, expired: 0, unknown: 0, unsupported: 0, deleted: 0, stoppedEarly: false };
    let suspiciousBatches = 0;

    for (let start = 0; start < candidates.length; start += batchSize) {
      const batch = candidates.slice(start, start + batchSize);
      const result = await checkAvailability(batch, deps.checkerFor, { concurrency });

      totals.open += result.open.length;
      totals.expired += result.expired.length;
      totals.unknown += result.unknown.length;
      totals.unsupported += result.unsupported.length;

      if (apply && result.expired.length > 0) {
        const ids = result.expired.map((job) => job.id);

        deps.writeBackup(await deps.repository.exportWithJobs(ids));
        await deps.repository.deleteByIds(ids);
        totals.deleted += ids.length;
      }

      onProgress?.(Math.min(start + batchSize, candidates.length), candidates.length, totals);

      const checked = batch.length - result.unsupported.length;

      if (checked > 0 && result.unknown.length / checked > SUSPICIOUS_UNKNOWN_RATIO) {
        if (++suspiciousBatches >= MAX_SUSPICIOUS_BATCHES) {
          totals.stoppedEarly = true;
          break;
        }

        console.warn(`Mostly unknown availability results; pausing ${COOL_DOWN_MS / 1000}s.`);
        await sleep(COOL_DOWN_MS);
      } else {
        suspiciousBatches = 0;
      }
    }

    return totals;
  }

  /**
   * After a scrape of `platform`: checks the stored jobs that scrape did not
   * see and deletes the ones the site confirms expired. Skipped (null) when
   * the scrape returned nothing — most likely a failed run — or when the
   * platform has no availability checker.
   */
  async function expireUnseen(
    platform: string,
    scraped: readonly { jobUrl: string; platformJobId?: string | null; rawText: string }[],
    options?: ExpiryOptions,
  ): Promise<ExpiryTotals | null> {
    if (scraped.length === 0 || !deps.checkerFor(platform)) return null;

    const stored = await deps.repository.findForAvailabilityCheck({ platform });

    return expire(selectUnseenJobs(stored, scraped), options);
  }

  return { expire, expireUnseen };
}

/** One backup file per day: backups/expired-jobs-YYYY-MM-DD.jsonl */
function appendBackup(record: unknown) {
  mkdirSync("backups", { recursive: true });
  appendFileSync(
    join("backups", `expired-jobs-${new Date().toISOString().slice(0, 10)}.jsonl`),
    `${JSON.stringify(record)}\n`,
  );
}

export const jobExpiryService = createJobExpiryService({
  checkerFor: getAvailabilityChecker,
  repository: rawJobRepository,
  writeBackup: appendBackup,
});
