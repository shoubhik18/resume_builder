// src/modules/jobs/scripts/export-job-fixtures.ts
//
// Read-only helper for building parser test fixtures from real scraped jobs.
//
//   List candidates:  npx tsx --tsconfig tsconfig.json src/modules/jobs/scripts/export-job-fixtures.ts list "Google Careers" [limit]
//   Export fixtures:  npx tsx --tsconfig tsconfig.json src/modules/jobs/scripts/export-job-fixtures.ts export <providerDir> <name>=<rawJobId> ...
//
// Fixtures land in src/modules/jobs/pipeline/__fixtures__/<providerDir>/<name>.raw.json

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { desc, eq, inArray } from "drizzle-orm";

import { db } from "../db/client.js";
import { rawJobs } from "../db/schema.js";

const FIXTURE_ROOT = path.resolve("src/modules/jobs/pipeline/__fixtures__");

const MARKERS = [
  "Minimum qualifications:",
  "Preferred qualifications:",
  "About the job",
  "Responsibilities",
  "Information collected and processed",
];

async function list(platform: string, limit: number) {
  const rows = await db
    .select({
      id: rawJobs.id,
      jobTitle: rawJobs.jobTitle,
      rawText: rawJobs.rawText,
    })
    .from(rawJobs)
    .where(eq(rawJobs.platform, platform))
    .orderBy(desc(rawJobs.scrapedAt))
    .limit(limit);

  console.table(
    rows.map((row) => ({
      id: row.id,
      title: row.jobTitle.slice(0, 50),
      chars: row.rawText.length,
      // Any "<amount> - <amount> (ISO)" pay line, not just "$".
      salary: /\d[\d,.]*\s*-\s*\D{0,3}\d[\d,.]*\s*\([A-Z]{3}\)/.test(row.rawText),
      multiLocation: /\n; /.test(row.rawText),
      missingMarkers: MARKERS.filter((m) => !row.rawText.includes(m)).join(" | "),
    })),
  );
}

async function exportFixtures(providerDir: string, pairs: string[]) {
  const wanted = new Map(
    pairs.map((pair) => {
      const [name, id] = pair.split("=");

      if (!name || !id) {
        throw new Error(`Expected <name>=<rawJobId>, got "${pair}"`);
      }

      return [id, name] as const;
    }),
  );

  const rows = await db
    .select()
    .from(rawJobs)
    .where(inArray(rawJobs.id, [...wanted.keys()]));

  const dir = path.join(FIXTURE_ROOT, providerDir);
  await mkdir(dir, { recursive: true });

  for (const row of rows) {
    const name = wanted.get(row.id);

    if (!name) continue;

    const fixture = {
      id: row.id,
      platform: row.platform,
      jobUrl: row.jobUrl,
      companyName: row.companyName,
      companyWebsite: row.companyWebsite,
      jobTitle: row.jobTitle,
      location: row.location,
      rawText: row.rawText,
      scrapedAt: row.scrapedAt.toISOString(),
    };

    const file = path.join(dir, `${name}.raw.json`);
    await writeFile(file, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
    console.log(`wrote ${file}`);
  }

  const missing = [...wanted.keys()].filter((id) => !rows.some((r) => r.id === id));

  if (missing.length) {
    console.warn(`not found: ${missing.join(", ")}`);
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  if (command === "list") {
    await list(args[0] ?? "Google Careers", Number(args[1] ?? 40));
  } else if (command === "export" && args[0]) {
    await exportFixtures(args[0], args.slice(1));
  } else {
    console.log("usage: list <platform> [limit] | export <providerDir> <name>=<rawJobId> ...");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
