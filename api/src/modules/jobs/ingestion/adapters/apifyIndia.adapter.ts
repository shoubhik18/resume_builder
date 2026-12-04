import { env } from "@/config/env";

import { jobFingerprint } from "../fingerprint.js";
import type { IngestedJob } from "../types.js";

const ACTOR = "asgardlabs~india-jobs-api";

export function isApifyIndiaConfigured(): boolean {
  return Boolean(env.apifyApiToken?.trim());
}

interface ApifyJobRow {
  id?: string;
  provider?: string;
  jobId?: string;
  title?: string;
  company?: string;
  url?: string;
  applyUrl?: string;
  location?: { cities?: string[]; remote?: boolean; country?: string };
  experience?: { min?: number; max?: number; text?: string };
  salary?: { min?: number; max?: number; text?: string };
  skills?: string[];
  employmentType?: string;
  postedAt?: string;
}

export function mapApifyRow(row: ApifyJobRow): IngestedJob | null {
  const title = String(row.title ?? "").trim();
  const company = String(row.company ?? "").trim();
  const applyUrl = String(row.applyUrl ?? row.url ?? "").trim();
  if (!title || !company || !applyUrl) return null;

  const cities = row.location?.cities?.filter(Boolean) ?? [];
  const location = cities.length > 0 ? cities.join(", ") : row.location?.country ?? "India";
  const publisher = String(row.provider ?? "India board").trim();

  let compensationText: string | undefined;
  const salary = row.salary;
  if (salary?.text) compensationText = salary.text;
  else if (salary?.min != null || salary?.max != null) {
    compensationText = `INR ${(salary.min ?? salary.max)!.toLocaleString("en-IN")}${salary.max != null && salary.max !== salary.min ? ` – ${salary.max.toLocaleString("en-IN")}` : ""} / year`;
  }

  let postedAt: Date | undefined;
  if (row.postedAt) {
    const d = new Date(row.postedAt);
    if (!Number.isNaN(d.getTime())) postedAt = d;
  }

  const externalId = String(row.jobId ?? row.id ?? applyUrl);
  const source = `apify_${publisher.toLowerCase().replace(/\s+/g, "_")}`;

  return {
    source,
    externalId,
    fingerprint: jobFingerprint(title, company, location),
    title,
    company,
    location,
    description: salary?.text ? `${title} at ${company}. ${salary.text}` : `${title} at ${company}`,
    applyUrl,
    publisher,
    skills: Array.isArray(row.skills) ? row.skills.map(String).filter(Boolean) : [],
    employmentType: row.employmentType,
    workMode: row.location?.remote ? "Remote" : undefined,
    compensationText,
    salaryMinInr: salary?.min,
    salaryMaxInr: salary?.max,
    postedAt,
    rawPayload: row,
  };
}

/** Run Apify India Jobs actor once (keywords × cities). */
export async function runApifyIndiaSync(input: {
  keywords: string[];
  locations: string[];
  maxJobsPerBoard?: number;
}): Promise<IngestedJob[]> {
  if (!isApifyIndiaConfigured()) return [];

  const token = env.apifyApiToken;
  const url = `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;
  const body = {
    keywords: input.keywords,
    locations: input.locations.length > 0 ? input.locations : [""],
    maxJobsPerBoard: input.maxJobsPerBoard ?? 30,
    dedupeAcrossBoards: true,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(300_000),
  });

  if (!response.ok) {
    console.warn(`Apify India sync failed: ${response.status}`);
    return [];
  }

  const rows = (await response.json()) as ApifyJobRow[];
  return rows.map(mapApifyRow).filter((j): j is IngestedJob => j !== null);
}