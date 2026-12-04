// Test utility: loads a real scraped job (exported with
// src/modules/jobs/scripts/export-job-fixtures.ts) as a complete RawJob row.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { RawJob } from "../../db/schema.js";

const FIXTURE_DIR = path.dirname(fileURLToPath(import.meta.url));

interface RawJobFixture {
  id: string;
  platform: string | null;
  jobUrl: string;
  companyName: string;
  companyWebsite: string | null;
  jobTitle: string;
  location: string | null;
  rawText: string;
  scrapedAt: string;
}

const FIXED_DATE = new Date("2026-01-01T00:00:00.000Z");

export function loadRawJobFixture(provider: string, name: string): RawJob {
  const file = path.join(FIXTURE_DIR, provider, `${name}.raw.json`);
  const fixture = JSON.parse(readFileSync(file, "utf8")) as RawJobFixture;

  return {
    id: fixture.id,
    jobUrl: fixture.jobUrl,
    platform: fixture.platform,
    platformJobId: null,
    companyName: fixture.companyName,
    companyWebsite: fixture.companyWebsite,
    companyLogoUrl: null,
    jobTitle: fixture.jobTitle,
    rawHtml: null,
    rawText: fixture.rawText,
    rawJson: null,
    location: fixture.location,
    status: "PENDING",
    parserVersion: null,
    processedAt: null,
    failureReason: null,
    contentHash: `fixture:${fixture.id}`,
    metadata: null,
    scrapedAt: new Date(fixture.scrapedAt),
    createdAt: FIXED_DATE,
    updatedAt: FIXED_DATE,
  };
}

export const GOOGLE_FIXTURES = [
  "senior-swe-with-salary",
  "senior-swe-pln-warsaw",
  "account-exec-eur-dublin",
  "dc-technician-night",
  "land-dev-long",
  "financial-accountant-no-pay",
  "youtube-industry-multi-location",
] as const;
