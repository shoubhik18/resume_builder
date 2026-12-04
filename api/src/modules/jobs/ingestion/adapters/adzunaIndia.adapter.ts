import { env } from "@/config/env";

import { jobFingerprint } from "../fingerprint.js";
import type { IngestedJob, IndiaSearchQuery } from "../types.js";

const ADZUNA_BASE = "https://api.adzuna.com/v1/api/jobs/in/search/1";

function parseSalary(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return value;
}

export function isAdzunaConfigured(): boolean {
  return Boolean(env.adzunaAppId && env.adzunaAppKey);
}

export async function fetchAdzunaIndia(query: IndiaSearchQuery, resultsPerPage = 20): Promise<IngestedJob[]> {
  if (!isAdzunaConfigured()) return [];

  const params = new URLSearchParams({
    app_id: env.adzunaAppId,
    app_key: env.adzunaAppKey,
    results_per_page: String(Math.min(50, resultsPerPage)),
    what: query.what,
    content: "application/json",
  });
  if (query.where && query.where.toLowerCase() !== "india" && !query.remote) {
    params.set("where", query.where);
  }
  if (query.remote) {
    params.set("what", `${query.what} remote`);
  }

  const url = `${ADZUNA_BASE}?${params.toString()}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(25_000) });
  if (!response.ok) {
    console.warn(`Adzuna IN search failed: ${response.status}`);
    return [];
  }

  const data = (await response.json()) as { results?: unknown[] };
  const rows = Array.isArray(data.results) ? data.results : [];

  return rows
    .map((row): IngestedJob | null => {
      const item = row as Record<string, unknown>;
      const title = String(item.title ?? "").trim();
      const company = String((item.company as { display_name?: string })?.display_name ?? "").trim();
      const location =
        String((item.location as { display_name?: string })?.display_name ?? query.where ?? "India").trim() || "India";
      const description = String(item.description ?? "").trim();
      const applyUrl = String(item.redirect_url ?? "").trim();
      const id = String(item.id ?? applyUrl ?? title);
      if (!title || !company || !applyUrl) return null;

      const salaryMin = parseSalary(item.salary_min);
      const salaryMax = parseSalary(item.salary_max);
      let compensationText: string | undefined;
      if (salaryMin != null || salaryMax != null) {
        const min = salaryMin ?? salaryMax;
        const max = salaryMax ?? salaryMin;
        compensationText =
          min != null && max != null && min !== max
            ? `INR ${min.toLocaleString("en-IN")} – ${max.toLocaleString("en-IN")} / year`
            : `INR ${(min ?? max)!.toLocaleString("en-IN")} / year`;
      }

      let postedAt: Date | undefined;
      const created = item.created;
      if (typeof created === "string") {
        const d = new Date(created);
        if (!Number.isNaN(d.getTime())) postedAt = d;
      }

      return {
        source: "adzuna",
        externalId: id,
        fingerprint: jobFingerprint(title, company, location),
        title,
        company,
        location,
        description,
        applyUrl,
        publisher: "Adzuna",
        skills: [],
        employmentType: String(item.contract_type ?? "").trim() || undefined,
        compensationText,
        salaryMinInr: salaryMin,
        salaryMaxInr: salaryMax,
        postedAt,
        rawPayload: item,
      };
    })
    .filter((j): j is IngestedJob => j !== null);
}