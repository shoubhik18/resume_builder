import { clean, findDateRange } from "../v2/text-utils";
import { COMPANY_RE, INDIA_CITY_RE, ROLE_RE } from "./keywords";

export type EmploymentType = "full_time" | "part_time" | "internship" | "contract" | "freelance" | "other";

const INTERN_RE = /\b(intern|internship|trainee|apprentice)\b/i;
const TYPE_ONLY = /^(?:full[\s-]?time|part[\s-]?time|internship|intern|contract|contractual|freelance|remote|hybrid|on[\s-]?site|wfh|permanent)$/i;

function stripDate(text: string): string {
  const range = findDateRange(text);
  let out = clean(text);
  if (range?.text) out = out.replace(range.text, " ");
  return out.replace(/\(\s*\)|\[\s*\]/g, " ").replace(/\s+/g, " ").trim();
}

function split(text: string, extra: RegExp): string[] {
  return text
    .split(extra)
    .map((part) => part.replace(/^[\s,|–—-]+|[\s,|–—-]+$/g, "").trim())
    .filter((part) => part && /[A-Za-z]/.test(part));
}

const isLocation = (part: string) => INDIA_CITY_RE.test(part) && part.split(/\s+/).length <= 4 && !ROLE_RE.test(part);

export function experienceFields(headerTexts: string[], internshipSection: boolean): {
  title: string | null;
  company: string | null;
  location: string | null;
  type: EmploymentType;
} {
  const raw = headerTexts.map((t) => t.replace(/\t/g, " | ")).join(" | ");
  const all = clean(raw);
  let title: string | null = null;
  let company: string | null = null;
  let location: string | null = null;

  const parts: string[] = [];
  for (const line of headerTexts) {
    let body = stripDate(line.replace(/\t/g, " | "));
    const placeInParens = body.match(/\(([^()]+)\)[\s|·,–-]*$/);
    if (placeInParens && isLocation(placeInParens[1]) && !location) {
      location = placeInParens[1].trim();
      body = body.replace(placeInParens[0], "").trim();
    }
    const at = body.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
    if (at && !title && !company) {
      title = at[1].replace(/[,|]+$/, "").trim();
      const rest = split(at[2], /\s*(?:\||,|\s[–—-]\s)\s*/);
      company = rest[0] ?? null;
      parts.push(...rest.slice(1));
      continue;
    }
    parts.push(...split(body, /\s*(?:\||,|\s[–—-]\s|•|·)\s*/));
  }

  const usable: string[] = [];
  for (const part of parts) {
    if (TYPE_ONLY.test(part)) continue;
    if (!location && isLocation(part) && part !== title && part !== company) {
      location = part;
      continue;
    }
    usable.push(part);
  }
  if (!title) title = usable.find((p) => ROLE_RE.test(p) && p !== company) ?? null;
  if (!company) company = usable.find((p) => COMPANY_RE.test(p) && p !== title) ?? null;
  const others = usable.filter((p) => p !== title && p !== company);
  if (title && !company) company = others[0] ?? null;
  else if (company && !title) title = others[0] ?? null;
  else if (!title && !company) {
    company = others[0] ?? null;
    title = others[1] ?? null;
  }

  let type: EmploymentType = "full_time";
  const fullTimeNamed = /\bfull[\s-]?time\b/i.test(all);
  if (internshipSection || (INTERN_RE.test(all) && !fullTimeNamed)) type = "internship";
  else if (/\bpart[\s-]?time\b/i.test(all)) type = "part_time";
  else if (/\bcontract(?:ual)?\b/i.test(all)) type = "contract";
  else if (/\bfreelanc/i.test(all)) type = "freelance";

  return { title, company, location, type };
}

/** A comma or plus separated list of short items with no sentence in it: "React, FastAPI, PostgreSQL". */
export function isTechList(text: string): boolean {
  const body = text.trim();
  if (/[.!?]$/.test(body) || /^[a-z]/.test(body)) return false;
  const items = body.split(/\s*(?:,|\s\+\s|\|)\s*/).filter(Boolean);
  const itemWords = (item: string) => item.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (items.some((item) => /^(?:and|with|using|for)\b/i.test(item))) return false;
  if (items.length >= 3) return items.every((item) => itemWords(item).length <= 4);
  // Two items only when both read like product names: "React.js, Modern CSS3".
  return items.length === 2 && items.every((item) => itemWords(item).length <= 3 && itemWords(item).every((w) => /^[A-Z0-9]|[.\d]/.test(w)));
}

const NOT_ORG = /[,+]|https?:|www\.|github|link|demo|team size|technolog/i;

export function projectFields(headerTexts: string[]): { name: string | null; organization: string | null } {
  const parts = headerTexts.flatMap((line) => split(stripDate(line.replace(/\t/g, " | ")), /\s*(?:\||•)\s*/));
  let organization: string | null = null;
  const remaining: string[] = [];
  for (const part of parts) {
    const client = part.match(/^(?:client|for|company|organi[sz]ation)\s*[:\-]?\s+(.+)$/i);
    if (client && !organization) {
      organization = client[1].trim();
      continue;
    }
    if (isTechList(part)) continue;
    remaining.push(part);
  }
  let name = (remaining[0] ?? null)?.replace(/^(?:project(?:\s+(?:name|title))?)\s*[:\-]\s*/i, "").trim() || null;
  const dashed = name?.match(/^(.+?)\s[–—-]\s(.+)$/);
  if (dashed && !organization && COMPANY_RE.test(dashed[2]) && !ROLE_RE.test(dashed[2])) {
    name = dashed[1].trim();
    organization = dashed[2].trim();
  }
  if (!organization) organization = remaining.slice(1).find((p) => COMPANY_RE.test(p) && !ROLE_RE.test(p) && !NOT_ORG.test(p)) ?? null;
  const second = remaining[1];
  if (!organization && remaining.length === 2 && second && !ROLE_RE.test(second) && !NOT_ORG.test(second) && second.split(/\s+/).length <= 6) {
    organization = second;
  }
  return { name, organization };
}
