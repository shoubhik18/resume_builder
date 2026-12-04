// src/modules/jobs/scripts/dedupe-raw-jobs.ts
//
// Removes duplicate raw jobs across all platforms, using the same rules as
// ingestion (src/modules/jobs/scraper/dedup): same URL, same platform + site job
// id, or same normalized text. In each group the most recently scraped copy
// is kept. Deleting a raw job deletes its job and embeddings (cascade).
// Also rewrites contentHash to the real text hash on rows that still hold a
// legacy value (it used to be the URL), so ingestion can match on it.
//
//   npm run jobs:dedupe --         # dry run
//   npm run jobs:dedupe -- --apply    # backup to backups/, then delete
//
// Needs Postgres only.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { inArray } from "drizzle-orm";

import { db } from "../db/client.js";
import { jobs, rawJobs } from "../db/schema.js";
import { computeContentHash } from "../scraper/dedup/contentHash.js";
import { groupDuplicateRawJobs } from "../scraper/dedup/rawJobDeduplication.js";
import { rawJobRepository } from "../scraper/repositories/rawJob.repository.js";

const SAMPLE_GROUPS = 15;

async function main() {
  const unknown = process.argv.slice(2).filter((arg) => arg !== "--apply");

  if (unknown.length > 0) {
    throw new Error(`Unknown option(s): ${unknown.join(" ")}. The only option is --apply.`);
  }

  const apply = process.argv.includes("--apply");

  const rows = (await rawJobRepository.findAllForDeduplication()).map((row) => ({
    ...row,
    storedHash: row.contentHash,
    contentHash: computeContentHash(row.rawText),
  }));
  const byId = new Map(rows.map((row) => [row.id, row]));

  const groups = groupDuplicateRawJobs(rows);
  const removeIds = groups.flatMap((group) => group.remove);
  const removed = new Set(removeIds);

  const hashUpdates = rows
    .filter((row) => !removed.has(row.id) && row.storedHash !== row.contentHash)
    .map((row) => ({ id: row.id, contentHash: row.contentHash }));

  const byRule: Record<string, number> = {};
  for (const group of groups) {
    const rule = group.matchedOn.join(" + ");
    byRule[rule] = (byRule[rule] ?? 0) + group.remove.length;
  }

  const byPlatform: Record<string, number> = {};
  for (const id of removeIds) {
    const platform = byId.get(id)?.platform ?? "(none)";
    byPlatform[platform] = (byPlatform[platform] ?? 0) + 1;
  }

  console.log(`\nRaw jobs scanned: ${rows.length}`);
  console.log(`Duplicate groups: ${groups.length}`);
  console.log(`Raw jobs to delete (with their jobs and embeddings): ${removeIds.length}`);
  console.log("Deleted rows by matching rule:", byRule);
  console.log("Deleted rows by platform:", byPlatform);
  console.log(`contentHash values to rewrite: ${hashUpdates.length}`);

  if (groups.length > 0) {
    const describe = (id: string) => {
      const row = byId.get(id)!;
      return `${row.scrapedAt.toISOString().slice(0, 10)}  ${row.jobTitle.slice(0, 45)}  …${row.jobUrl.slice(-45)}`;
    };

    console.log(`\nFirst ${Math.min(SAMPLE_GROUPS, groups.length)} groups (KEEP first, then delete):`);
    for (const group of groups.slice(0, SAMPLE_GROUPS)) {
      console.log(`\n  [${group.matchedOn.join(" + ")}]`);
      console.log(`  KEEP    ${describe(group.keep)}`);
      for (const id of group.remove) console.log(`  delete  ${describe(id)}`);
    }
  }

  if (!apply) {
    console.log("\nDry run: nothing was changed. Add --apply to delete the duplicates.");
    return;
  }

  if (removeIds.length === 0 && hashUpdates.length === 0) {
    console.log("\nNothing to do.");
    return;
  }

  // Backup of everything that will be deleted (embeddings can be regenerated).
  const backupRaw = removeIds.length
    ? await db.select().from(rawJobs).where(inArray(rawJobs.id, removeIds))
    : [];
  const backupJobs = removeIds.length
    ? await db.select().from(jobs).where(inArray(jobs.rawJobId, removeIds))
    : [];

  mkdirSync("backups", { recursive: true });
  const backupPath = join("backups", `raw-job-dedupe-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(backupPath, JSON.stringify({ groups, rawJobs: backupRaw, jobs: backupJobs }, null, 2));
  console.log(`\nBackup written: ${backupPath} (${backupRaw.length} raw jobs, ${backupJobs.length} jobs)`);

  await rawJobRepository.removeDuplicates(removeIds, hashUpdates);

  console.log(`Deleted ${removeIds.length} duplicate raw jobs; rewrote ${hashUpdates.length} contentHash values.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
