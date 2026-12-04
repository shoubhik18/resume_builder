import { createHash } from "crypto";

function normalizePart(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Stable dedupe key across Adzuna / JSearch for the same real-world posting. */
export function jobFingerprint(title: string, company: string, location: string): string {
  const payload = [normalizePart(title), normalizePart(company), normalizePart(location)].join("|");
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

export function queryPlanHash(parts: string[]): string {
  return createHash("sha256").update(parts.join("\n")).digest("hex").slice(0, 24);
}