// src/modules/jobs/scripts/reprocess-jobs.ts
//
// Re-parses existing jobs with the current parser, in place (job ids are
// kept), replacing their embeddings. Dry run unless --apply is passed.
//
//   npm run jobs:reprocess -- --parser-version 1.0.0            # dry run
//   npm run jobs:reprocess -- --parser-version 1.0.0 --limit 20 --apply
//   npm run jobs:reprocess -- --raw-job-id <id> --apply
//
// Each job is updated in its own transaction, so stopping the run (Ctrl+C,
// Ollama down) is safe: rerun the same command and it picks up the jobs that
// still have the old parser version. Needs Postgres and Ollama; not Redis.

import { jobRepository } from "../pipeline/repositories/job.repository.js";
import { reprocessJob } from "../pipeline/services/jobReprocessor.js";

import { parseReprocessArgs } from "./reprocess-jobs.args.js";

const SAMPLE_SIZE = 20;

function countBy<T>(items: readonly T[], key: (item: T) => string) {
  const counts: Record<string, number> = {};
  for (const item of items) counts[key(item)] = (counts[key(item)] ?? 0) + 1;
  return counts;
}

/** Runs fn with the pipeline's per-job console output silenced. */
async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const { log, dir, warn } = console;
  console.log = console.dir = console.warn = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { log, dir, warn });
  }
}

async function main() {
  const args = parseReprocessArgs(process.argv.slice(2));
  const candidates = await jobRepository.findForReprocess(args.filter, args.limit);

  console.log(`\nSelection: ${JSON.stringify(args.filter)}${args.limit ? `, limit ${args.limit}` : ""}`);
  console.log(`Jobs matched: ${candidates.length}`);

  if (candidates.length === 0) return;

  console.log("By platform:", countBy(candidates, (c) => c.platform ?? "(none)"));
  console.log("By raw job status:", countBy(candidates, (c) => c.rawStatus));
  console.log(`\nFirst ${Math.min(SAMPLE_SIZE, candidates.length)}:`);
  console.table(
    candidates.slice(0, SAMPLE_SIZE).map((c) => ({
      jobId: c.jobId,
      rawJobId: c.rawJobId,
      parser: c.parserVersion,
      rawStatus: c.rawStatus,
      title: c.title.slice(0, 60),
    })),
  );

  if (!args.apply) {
    console.log("\nDry run: nothing was changed. Add --apply to reprocess these jobs.");
    return;
  }

  const rejected: { jobId: string; title: string; reason: string }[] = [];
  let reprocessed = 0;
  const startedAt = Date.now();

  for (const [index, candidate] of candidates.entries()) {
    const label = `[${index + 1}/${candidates.length}] ${candidate.jobId}`;

    try {
      const result = await quietly(() => reprocessJob(candidate.jobId));

      if (result.outcome === "reprocessed") {
        reprocessed++;
        console.log(`${label} ✅ ${candidate.title.slice(0, 60)}`);
      } else {
        rejected.push({ jobId: candidate.jobId, title: candidate.title, reason: result.reason });
        console.log(`${label} ⚠️ rejected, left unchanged: ${result.reason.slice(0, 120)}`);
      }
    } catch (error) {
      console.error(`${label} ❌ stopping: ${error instanceof Error ? error.message : error}`);
      console.error("The job was left unchanged. Fix the cause and rerun the same command.");
      process.exitCode = 1;
      break;
    }
  }

  const seconds = Math.round((Date.now() - startedAt) / 1000);

  console.log(`\nReprocessed: ${reprocessed}, rejected (unchanged): ${rejected.length}, in ${seconds}s`);

  if (rejected.length > 0) {
    console.log("\nRejected jobs (the current parser would not save these postings):");
    console.table(rejected.map((r) => ({ ...r, title: r.title.slice(0, 50), reason: r.reason.slice(0, 100) })));
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
