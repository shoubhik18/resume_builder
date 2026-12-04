import type { ExtractedDocument, ExtractedLine } from "./types";
import type { LLMParse } from "./schema";
import { readEducationIdentity } from "./education-fields";
import { clean, findDateRange, splitTopLevel, type DateRange } from "./text-utils";
import { checkAssignments } from "./validate";
import type { ParseIssue } from "./issues";

export type LinkKind = "linkedin" | "github" | "portfolio" | "other";
export type SourceLine = {
  id: number;
  text: string;
  bullet: boolean;
  page: number;
  bold?: boolean;
  caps?: boolean;
  sizeRel?: -1 | 0 | 1;
  indentLevel?: number;
  x?: number;
  textX?: number;
  size?: number;
  y?: number;
  lineHeight?: number;
};
export type V2ParserLabel = "v2-local" | "v2-local+gemini" | "v2-local+groq" | "v2-gemini" | "v2-groq";

export type ParsedResumeV2 = {
  contact: { fullName: string | null; email: string | null; phone: string | null; location: string | null; links: { url: string; kind: LinkKind }[] };
  summary: string | null;
  experience: { title: string | null; company: string | null; location: string | null; employmentType: string; dates: DateRange | null; headerText: string; bullets: string[]; sourceLineIds: number[] }[];
  projects: { name: string | null; organization: string | null; dates: DateRange | null; technologies: string[]; bullets: string[]; sourceLineIds: number[] }[];
  education: { institution: string | null; degree: string | null; fieldOfStudy: string | null; dates: DateRange | null; gpa: string | null; bullets: string[]; sourceLineIds: number[] }[];
  skills: { category: string | null; items: string[] }[];
  certifications: { text: string; dates: DateRange | null }[];
  achievements: { text: string }[];
  languages: string[];
  customSections: { title: string; style: "bullets" | "text"; items: string[] }[];
  unmatchedText: string[];
  warnings: string[];
  issues: ParseIssue[];
  needsReview: boolean;
  sourceLines: SourceLine[];
  assignment?: LLMParse;
  meta: {
    parser: V2ParserLabel;
    parserVersion: string;
    lineCount: number;
    attempts: number;
    pageCount: number;
    localConfidence?: number;
    localReasons?: string[];
    aiReason?: string | null;
  };
};

const INTERN_RE = /\b(intern|internship|trainee|apprentice)\b/i;
const TECH_LABEL = /^\s*(?:tech(?:nology|nologies)?(?:\s+stack|\s+used)?|stack|tools?(?:\s+used)?|built\s+with)\s*[:\-–]\s*/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\+?\d[\d\s().-]{8,}\d/g;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s,;|)]+|\b(?:linkedin\.com\/in|github\.com)\/[^\s,;|)]+/gi;
const GPA = /(?:cgpa|gpa|percentage|grade)\s*[:\-]?\s*([\d.]+\s*(?:\/\s*\d+|%)?)/i;
const ORG_LIKE =
  /\b(technologies|solutions|systems|labs|software|services|pvt\.?\s*ltd\.?|inc\.?|llp|llc|academy|university|college)\b/i;

/** When the model leaves company null, the next line is often "Org, City, Country". */
export function promoteCompanyFromLeadBullet(
  company: string | null,
  location: string | null,
  bullets: string[],
): { company: string | null; location: string | null; bullets: string[] } {
  if (company?.trim()) return { company, location, bullets };
  const first = bullets[0]?.trim();
  if (!first || first.length > 140) return { company, location, bullets };
  if (/^[•●\-]\s/.test(first)) return { company, location, bullets };
  const parts = first.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return { company, location, bullets };
  const orgish = ORG_LIKE.test(parts[0]) || /^[A-Z]/.test(parts[0]);
  const locish = parts.length >= 2 && /\b(india|usa|uk|hyderabad|bangalore|remote)\b/i.test(first);
  if (!orgish && !locish) return { company, location, bullets };
  return {
    company: parts[0],
    location: location?.trim() || parts.slice(1).join(", "),
    bullets: bullets.slice(1),
  };
}

function linkKind(url: string): LinkKind {
  if (/linkedin\.com/i.test(url)) return "linkedin";
  if (/github\.com/i.test(url)) return "github";
  return "other";
}

export function assemble(
  p: LLMParse,
  doc: ExtractedDocument,
  meta: { parser: V2ParserLabel; attempts: number; parserVersion: string },
  extraWarnings: string[] = [],
): ParsedResumeV2 {
  const lines: ExtractedLine[] = doc.lines;
  const t = (id: number) => lines[id]?.text ?? "";
  const texts = (ids: number[]) => ids.map(t).filter(Boolean);
  const joined = (ids: number[]) => clean(texts(ids).join(" "));
  const bulletsOf = (ids: number[]) => [...new Set(texts(ids).map(clean).filter(Boolean))];

  const contactText = (p.contact.contactLineIds.length ? texts(p.contact.contactLineIds) : lines.slice(0, 12).map((l) => l.text)).join("\n");
  const email = contactText.match(EMAIL)?.[0] ?? doc.links.find((u) => u.startsWith("mailto:"))?.slice(7) ?? null;
  const phone = (contactText.match(PHONE) ?? []).map(clean).find((s) => { const d = s.replace(/\D/g, ""); return d.length >= 10 && d.length <= 13; }) ?? null;
  const urls = new Map<string, string>();
  for (const raw of [...(contactText.match(URL_RE) ?? []), ...doc.links.filter((u) => !u.startsWith("mailto:"))]) {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    urls.set(url.toLowerCase().replace(/\/$/, ""), url.replace(/[.,]$/, ""));
  }
  const links = [...urls.values()].map((url) => ({ url, kind: linkKind(url) }));

  const experience = p.experience.map((e) => {
    const headerText = joined(e.headerLineIds);
    const rawBullets = bulletsOf(e.bulletLineIds);
    const promoted = promoteCompanyFromLeadBullet(e.company, e.location, rawBullets);
    return {
      title: e.title,
      company: promoted.company,
      location: promoted.location,
      employmentType: INTERN_RE.test(e.title ?? "") && !/\bfull[\s-]?time\b/i.test(e.title ?? "") ? "internship" : e.type,
      dates: findDateRange(headerText),
      headerText,
      bullets: promoted.bullets,
      sourceLineIds: [...e.headerLineIds, ...e.bulletLineIds],
    };
  });

  const projects = p.projects.map((x) => {
    const tech: string[] = [];
    const bullets: string[] = [];
    for (const id of [...x.techLineIds, ...x.bulletLineIds]) {
      const text = clean(t(id));
      if (!text) continue;
      const labelled = TECH_LABEL.test(text);
      if (labelled || x.techLineIds.includes(id)) tech.push(...splitTopLevel(text.replace(TECH_LABEL, "").replace(/\s+\+\s+/g, ", ")));
      else bullets.push(text);
    }
    if (!tech.length) {
      for (const part of texts(x.headerLineIds).flatMap((h) => h.split(/\s*[|\t]\s*/))) {
        if ((part.match(/,/g) ?? []).length >= 2 && !/[.!?]$/.test(part.trim())) tech.push(...splitTopLevel(part));
      }
    }
    return {
      name: x.name,
      organization: x.organization,
      dates: findDateRange(joined(x.headerLineIds)),
      technologies: [...new Set(tech)],
      bullets: [...new Set(bullets)],
      sourceLineIds: [...x.headerLineIds, ...x.techLineIds, ...x.bulletLineIds],
    };
  });

  const education = p.education.map((e) => {
    const header = joined(e.headerLineIds);
    const identity = readEducationIdentity(texts(e.headerLineIds).map(clean).join(" | "));
    const all = `${header} ${joined(e.bulletLineIds)}`;
    return {
      institution: e.institution || identity.institution,
      degree: e.degree || identity.degree,
      fieldOfStudy: e.fieldOfStudy || identity.fieldOfStudy,
      dates: findDateRange(header),
      gpa: all.match(GPA)?.[1]?.trim() ?? null,
      bullets: bulletsOf(e.bulletLineIds),
      sourceLineIds: [...e.headerLineIds, ...e.bulletLineIds],
    };
  });

  const skills: ParsedResumeV2["skills"] = [];
  for (const g of p.skills) {
    // Lines that do not open with "Label:" continue the line above (a wrapped skill list).
    const blocks: string[] = [];
    for (const id of g.lineIds) {
      const text = clean(t(id));
      if (!text) continue;
      if (blocks.length && !/^[^:]{2,40}:\s*\S/.test(text)) blocks[blocks.length - 1] += ` ${text}`;
      else blocks.push(text);
    }
    for (const text of blocks) {
      const m = text.match(/^([^:]{2,40}):\s*(.+)$/);
      skills.push(m ? { category: m[1].trim(), items: splitTopLevel(m[2]) } : { category: g.category, items: splitTopLevel(text) });
    }
  }

  const missing = checkAssignments(p, lines.length).missing;
  const warnings = [...extraWarnings];
  if (missing.length) warnings.push(`${missing.length} line(s) were not assigned and are kept in unmatchedText`);

  const usedContactKeys = [p.contact.fullName, email, phone, p.contact.location]
    .filter((v): v is string => !!v)
    .map((v) => v.toLowerCase().replace(/[^a-z0-9]+/g, ""));
  const contactOrphans = (p.contact.contactLineIds.length ? texts(p.contact.contactLineIds) : [])
    .map(clean)
    .filter((line) => {
      if (!line) return false;
      const key = line.toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (usedContactKeys.some((u) => u.length > 2 && key.includes(u))) return false;
      if (URL_RE.test(line) || EMAIL.test(line)) return false;
      return true;
    });

  return {
    contact: { fullName: p.contact.fullName, email, phone, location: p.contact.location, links },
    summary: p.summaryLineIds.length ? joined(p.summaryLineIds) : null,
    experience,
    projects,
    education,
    skills,
    certifications: p.certifications.map((c) => ({ text: joined(c.lineIds), dates: findDateRange(joined(c.lineIds)) })).filter((c) => c.text),
    achievements: p.achievements.map((c) => ({ text: joined(c.lineIds) })).filter((c) => c.text),
    languages: p.languages.flatMap((c) => splitTopLevel(joined(c.lineIds))),
    customSections: p.customSections.map((c) => ({ title: c.title, style: c.style, items: c.style === "text" ? [joined(c.lineIds)] : bulletsOf(c.lineIds) })),
    unmatchedText: [...missing.map(t).map(clean).filter(Boolean), ...contactOrphans],
    warnings,
    issues: [],
    needsReview: false,
    sourceLines: lines.map((l) => ({
      id: l.id,
      text: l.text,
      bullet: l.bullet,
      page: l.page,
      bold: l.bold,
      caps: l.caps,
      sizeRel: l.sizeRel,
      indentLevel: l.indentLevel,
      x: l.x,
      textX: l.textX,
      size: l.size,
      y: l.y,
      lineHeight: l.lineHeight,
    })),
    meta: { ...meta, lineCount: lines.length, pageCount: doc.pageCount },
  };
}
