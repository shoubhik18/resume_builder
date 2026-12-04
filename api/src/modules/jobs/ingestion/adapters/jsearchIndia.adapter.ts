import { env } from "@/config/env";

import { jobFingerprint } from "../fingerprint.js";
import type { IngestedJob, IndiaSearchQuery } from "../types.js";

const JSEARCH_HOST = "jsearch.p.rapidapi.com";

function jsearchUrls(query: IndiaSearchQuery): { v2: string; legacy: string } {
  const q = query.remote
    ? `${query.what} remote jobs in India`
    : `${query.what} jobs in ${query.where}`;

  const v2Params = new URLSearchParams({
    query: q,
    num_pages: "1",
    country: "in",
    language: "en",
    date_posted: "month",
  });
  if (query.remote) v2Params.set("work_from_home", "true");

  const legacyParams = new URLSearchParams({
    query: q,
    page: "1",
    num_pages: "1",
    country: "in",
    date_posted: "month",
  });
  if (query.remote) legacyParams.set("remote_jobs_only", "true");

  return {
    v2: `https://${JSEARCH_HOST}/search-v2?${v2Params.toString()}`,
    legacy: `https://${JSEARCH_HOST}/search?${legacyParams.toString()}`,
  };
}

function jsearchRows(data: unknown): unknown[] {
  if (!data || typeof data !== "object") return [];
  const root = data as Record<string, unknown>;
  const payload = root.data;
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const jobs = (payload as { jobs?: unknown[] }).jobs;
    if (Array.isArray(jobs)) return jobs;
  }
  return [];
}

function pickApplyLink(row: Record<string, unknown>): string {
  const direct = String(row.job_apply_link ?? "").trim();
  if (direct) return direct;
  const applyOptions = row.apply_options;
  if (Array.isArray(applyOptions) && applyOptions.length > 0) {
    const first = applyOptions[0] as { apply_link?: string };
    if (first?.apply_link) return String(first.apply_link);
  }
  return String(row.job_google_link ?? "").trim();
}

export function isJsearchConfigured(): boolean {
  return Boolean(env.jsearchApiKey);
}

export async function fetchJsearchIndia(query: IndiaSearchQuery): Promise<IngestedJob[]> {
  if (!isJsearchConfigured()) return [];

  const headers = {
    "X-RapidAPI-Key": env.jsearchApiKey,
    "X-RapidAPI-Host": JSEARCH_HOST,
  };
  const urls = jsearchUrls(query);
  let response = await fetch(urls.v2, { signal: AbortSignal.timeout(25_000), headers });
  if (response.status === 404) {
    response = await fetch(urls.legacy, { signal: AbortSignal.timeout(25_000), headers });
  }
  if (!response.ok) {
    console.warn(`JSearch IN search failed: ${response.status}`);
    return [];
  }

  const data: unknown = await response.json();
  const rows = jsearchRows(data);

  return rows
    .map((row): IngestedJob | null => {
      const item = row as Record<string, unknown>;
      const title = String(item.job_title ?? "").trim();
      const company = String(item.employer_name ?? "").trim();
      const location = String(item.job_city ?? item.job_country ?? query.where ?? "India").trim() || "India";
      const description = String(item.job_description ?? "").trim();
      const applyUrl = pickApplyLink(item);
      const id = String(item.job_id ?? applyUrl ?? title);
      const publisher = String(item.job_publisher ?? "Job board").trim();

      if (!title || !company || !applyUrl) return null;

      const skills: string[] = [];
      const highlights = item.job_highlights;
      if (highlights && typeof highlights === "object") {
        const quals = (highlights as { Qualifications?: string[] }).Qualifications;
        if (Array.isArray(quals)) skills.push(...quals.map(String));
      }
      const required = item.job_required_skills;
      if (Array.isArray(required)) skills.push(...required.map(String));

      const minSalary = typeof item.job_min_salary === "number" ? item.job_min_salary : undefined;
      const maxSalary = typeof item.job_max_salary === "number" ? item.job_max_salary : undefined;
      let compensationText: string | undefined;
      const currency = String(item.job_salary_currency ?? "INR");
      if (minSalary != null || maxSalary != null) {
        const period = String(item.job_salary_period ?? "YEAR").toLowerCase();
        const min = minSalary ?? maxSalary;
        const max = maxSalary ?? minSalary;
        compensationText =
          min != null && max != null && min !== max
            ? `${currency} ${min.toLocaleString("en-IN")} – ${max.toLocaleString("en-IN")} / ${period}`
            : `${currency} ${(min ?? max)!.toLocaleString("en-IN")} / ${period}`;
      }

      let postedAt: Date | undefined;
      const posted = item.job_posted_at_datetime_utc;
      if (typeof posted === "string") {
        const d = new Date(posted);
        if (!Number.isNaN(d.getTime())) postedAt = d;
      }

      const remote = item.job_is_remote === true;
      const workMode = remote ? "Remote" : undefined;

      return {
        source: "jsearch",
        externalId: id,
        fingerprint: jobFingerprint(title, company, location),
        title,
        company,
        location,
        description,
        applyUrl,
        publisher,
        skills: [...new Set(skills.map((s) => s.trim()).filter(Boolean))].slice(0, 30),
        workMode,
        employmentType: String(item.job_employment_type ?? "").trim() || undefined,
        compensationText,
        salaryMinInr: currency === "INR" ? minSalary : undefined,
        salaryMaxInr: currency === "INR" ? maxSalary : undefined,
        postedAt,
        rawPayload: item,
      };
    })
    .filter((j): j is IngestedJob => j !== null);
}