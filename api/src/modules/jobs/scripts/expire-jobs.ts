// src/modules/jobs/scripts/expire-jobs.ts
//
// Checks stored jobs against their site and deletes the ones the site has
// taken down (the raw job, its job and embeddings). Works for every platform
// that has a checker in src/modules/jobs/scraper/availability; jobs of other
// platforms are reported as unsupported and left alone. Only a positive
// "taken down" signal deletes; errors and rate limits are "unknown" and kept.
//
// The scraper already runs this automatically after each scrape, for the
// jobs that scrape did not see. Use this script for a full sweep.
//
//   npm run jobs:expire -- --limit 40                # dry run on a sample
//   npm run jobs:expire -- --apply                   # check everything, delete expired
//   npm run jobs:expire -- --platform "Google Careers" --concurrency 4 --apply
//
// Works in batches: each batch is checked, backed up
// (backups/expired-jobs-<date>.jsonl) and deleted before the next starts, so
// stopping midway is safe; rerun to resume.

import { parseArgs } from "node:util";

import { rawJobRepository } from "../scraper/repositories/rawJob.repository.js";
import { jobExpiryService } from "../scraper/services/jobExpiry.service.js";

const positiveInt = (name: string, value: string | undefined, fallback?: number) => {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} must be a positive whole number`);
  return n;
};

async function main() {
  const { values } = parseArgs({
    options: {
      apply: { type: "boolean", default: false },
      platform: { type: "string" },
      limit: { type: "string" },
      concurrency: { type: "string" },
    },
    strict: true,
  });

  const apply = values.apply;
  const limit = positiveInt("limit", values.limit);
  const concurrency = positiveInt("concurrency", values.concurrency, 4)!;

  const candidates = await rawJobRepository.findForAvailabilityCheck({
    ...(values.platform ? { platform: values.platform } : {}),
    ...(limit ? { limit } : {}),
  });

  console.log(`\nJobs to check: ${candidates.length} (${apply ? "APPLY: expired jobs will be deleted" : "dry run"})`);

  const startedAt = Date.now();

  const totals = await jobExpiryService.expire(candidates, {
    apply,
    concurrency,
    onProgress: (done, total, t) => {
      const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
      console.log(
        `[${done}/${total}] open ${t.open}, expired ${t.expired}${apply ? ` (deleted ${t.deleted})` : ""}, ` +
          `unknown ${t.unknown}, unsupported ${t.unsupported} — ${minutes} min`,
      );
    },
  });

  console.log("\nSummary:", totals);

  if (totals.stoppedEarly) {
    console.error("Stopped early: too many unknown results in a row (rate limited?). Rerun later to resume.");
    process.exitCode = 1;
  }

  if (!apply) console.log("\nDry run: nothing was deleted. Add --apply to delete the expired jobs.");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
