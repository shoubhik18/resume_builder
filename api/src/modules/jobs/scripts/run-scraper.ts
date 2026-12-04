// src/modules/jobs/scripts/run-scraper.ts
//
// Scrapes Google Careers once, saves new raw jobs and queues them for the worker.
//
//   npm run jobs:scraper                  # full scrape
//   npm run jobs:scraper -- --limit 20    # first 20 listings only (dev); skips the expiry sweep

import { parseArgs } from "node:util";

import { scraperService } from "../scraper/services/scraper.service.js";
import { googleProvider } from "../scraper/providers/google/google.provider.js";

function readLimit(): number | undefined {
  const { values } = parseArgs({ options: { limit: { type: "string" } }, strict: true });
  if (values.limit === undefined) return undefined;
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit must be a positive whole number");
  return limit;
}

async function main() {
  const maxJobs = readLimit();

  const result = await scraperService.scrape(googleProvider, maxJobs ? { maxJobs } : {});

  console.log("\n========================================");
  console.log("✅ Scraping Completed");
  console.log("========================================");

  console.log(`Provider      : ${result.provider}`);
  console.log(`Scraped       : ${result.scraped}`);
  console.log(`Inserted      : ${result.inserted}`);
  console.log(`Duplicates    : ${result.duplicates}`);
  console.log(`Processed     : ${result.processed}`);
  console.log(`Failed        : ${result.failed}`);
  console.log(`Duration      : ${result.durationMs} ms`);

  console.log("========================================\n");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
