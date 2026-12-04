/**
 * Nightly / manual sync of Foundit, Shine, Instahyre, Internshala via Apify.
 * Usage: npm run jobs:sync-india [-- --keywords "software engineer,data analyst" --locations "Bengaluru,Mumbai"]
 */
import * as dotenv from "dotenv";

dotenv.config();

import { runApifyIndiaSync } from "../ingestion/adapters/apifyIndia.adapter.js";
import { upsertIngestedJobs } from "../ingestion/ingestedJob.repository.js";
import { runJobMigrations } from "../db/migrate.js";

function parseArg(name: string, fallback: string): string[] {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return fallback.split(",").map((s) => s.trim()).filter(Boolean);
  const value = process.argv[idx + 1];
  if (!value) return [];
  return value.split(",").map((s) => s.trim()).filter(Boolean);
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required.");
    process.exit(1);
  }
  await runJobMigrations(connectionString);

  const keywords = parseArg("--keywords", "software engineer,backend developer,data analyst");
  const locations = parseArg("--locations", "Bengaluru,Mumbai,Hyderabad,Delhi,Pune");

  const jobs = await runApifyIndiaSync({ keywords, locations, maxJobsPerBoard: 40 });
  const ids = await upsertIngestedJobs(jobs);
  console.log(`India sync: ${jobs.length} job(s) upserted (${ids.length} listing id(s)).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});