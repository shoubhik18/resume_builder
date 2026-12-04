import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import { ACTION_VERB_RE, COMPANY_RE, DEGREE_RE, INDIA_CITY_RE, INSTITUTION_RE, ROLE_RE, TECH_LABEL_RE } from "./keywords";
import { isTechList } from "./fields";
import type { LineHints } from "./line-model";

export type Entry = { header: ExtractedLine[]; bullets: ExtractedLine[]; tech: ExtractedLine[] };

const words = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const hasDate = (l: ExtractedLine) => Boolean(findDateRange(l.text));
const hasDateRange = (l: ExtractedLine) => Boolean(findDateRange(l.text)?.start);
const sentence = (l: ExtractedLine) => ACTION_VERB_RE.test(l.text.trim()) || /[.!?]$/.test(l.text.trim());
const titleLike = (l: ExtractedLine) => !l.bullet && words(l.text) <= 8 && !sentence(l) && /^[A-Z0-9"'(]/.test(l.text.trim());
const headerHasDate = (e: Entry) => e.header.some(hasDate);

function hinted(hints: LineHints | null | undefined, l: ExtractedLine): "header" | "bullet" | null {
  const h = hints?.get(l.id);
  if (!h) return null;
  if (h.entry_header >= 0.8) return "header";
  if (h.bullet >= 0.8) return "bullet";
  return null;
}

const LABEL_LINE = /^[^|:]{2,30}:\s/;

export function isExperienceHeader(l: ExtractedLine): boolean {
  if (l.bullet || sentence(l) || TECH_LABEL_RE.test(l.text) || LABEL_LINE.test(l.text)) return false;
  const text = l.text.trim();
  if (hasDateRange(l) && (ROLE_RE.test(text) || COMPANY_RE.test(text)) && words(text) <= 24) return true;
  if (words(text) > 14) return false;
  if (/\s(?:at|@)\s/i.test(text) && (ROLE_RE.test(text) || hasDate(l))) return true;
  if (hasDate(l)) return true;
  if (l.bold && words(text) <= 10) return true;
  return (ROLE_RE.test(text) || COMPANY_RE.test(text)) && words(text) <= 10 && /^[A-Z0-9]/.test(text);
}

export function isEducationHeader(l: ExtractedLine): boolean {
  if (ACTION_VERB_RE.test(l.text.trim())) return false;
  if (/^\s*(?:cgpa|gpa|percentage|grade|marks|score|relevant coursework|coursework)\b/i.test(l.text)) return false;
  if (l.bullet) return (DEGREE_RE.test(l.text) || INSTITUTION_RE.test(l.text)) && (hasDate(l) || INSTITUTION_RE.test(l.text));
  return DEGREE_RE.test(l.text) || INSTITUTION_RE.test(l.text);
}

/** Evidence that a line opens a different job rather than a sub-heading inside the current one. */
function opensJob(l: ExtractedLine, next: ExtractedLine | undefined): boolean {
  const text = l.text.trim();
  if (hasDate(l)) return true;
  const separated = /\s(?:at|@)\s|\||\s[–—·]\s|\t/.test(text);
  if (separated && (ROLE_RE.test(text) || COMPANY_RE.test(text) || INDIA_CITY_RE.test(text))) return true;
  if (ROLE_RE.test(text) && COMPANY_RE.test(text)) return true;
  return Boolean(next && !next.bullet && hasDate(next) && isExperienceHeader(next));
}

export function buildExperience(lines: ExtractedLine[], hints?: LineHints | null): Entry[] {
  const titles = outlineTitles(lines);
  const entries: Entry[] = [];
  let cur: Entry | null = null;
  for (const [i, l] of lines.entries()) {
    const hint = hinted(hints, l);
    const outline = titles.has(l.id) && (hasDate(l) || !cur || !headerHasDate(cur));
    let header = hint ? hint === "header" : outline || isExperienceHeader(l);
    // Inside a dated job, an undated title-like line without job evidence is a sub-heading, not a new job.
    if (header && !hint && cur && headerHasDate(cur) && !opensJob(l, lines[i + 1])) header = false;
    if (header) {
      const startNew = !cur || cur.bullets.length > 0 || cur.header.length >= 3 || (hasDate(l) && headerHasDate(cur));
      if (startNew) entries.push((cur = { header: [l], bullets: [], tech: [] }));
      else cur!.header.push(l);
      continue;
    }
    if (!cur) {
      entries.push((cur = { header: [l], bullets: [], tech: [] }));
      continue;
    }
    const headerContinues = cur.bullets.length === 0 && cur.header.length < 3 && hint !== "bullet" && titleLike(l) && words(l.text) <= 6 && !LABEL_LINE.test(l.text);
    if (headerContinues || (cur.bullets.length === 0 && !l.bullet && INDIA_CITY_RE.test(l.text) && words(l.text) <= 4)) cur.header.push(l);
    else cur.bullets.push(l);
  }
  return entries;
}

/** Outer lines of a two-level outline read as titles, even when every line carries a bullet. */
export function outlineTitles(lines: ExtractedLine[]): Set<number> {
  const levels = new Set(lines.map((l) => l.indentLevel));
  const titles = new Set<number>();
  if (levels.size < 2) return titles;
  const top = Math.min(...levels);
  const techLine = (l: ExtractedLine) => TECH_LABEL_RE.test(l.text) || isTechList(l.text);
  lines.forEach((l, i) => {
    let j = i + 1;
    while (lines[j] && lines[j].indentLevel === top && techLine(lines[j])) j++;
    const next = lines[j];
    if (l.indentLevel !== top || !next || next.indentLevel <= top) return;
    if (techLine(l) || LABEL_LINE.test(l.text) || words(l.text) > 14 || /[.!?]$/.test(l.text.trim())) return;
    titles.add(l.id);
  });
  return titles;
}

export function isProjectHeader(l: ExtractedLine, sectionHasFlaggedBullets: boolean): boolean {
  if (l.bullet || TECH_LABEL_RE.test(l.text)) return false;
  const text = l.text.trim();
  if (hasDate(l) && words(text) <= 12 && !sentence(l)) return true;
  if (l.bold && words(text) <= 12 && !ACTION_VERB_RE.test(text)) return true;
  if (sectionHasFlaggedBullets && !sentence(l) && words(text) <= 12) return true;
  return titleLike(l) && words(text) <= 7;
}

export function buildProjects(lines: ExtractedLine[], hints?: LineHints | null): Entry[] {
  const flagged = lines.some((l) => l.bullet);
  const titles = outlineTitles(lines);
  const entries: Entry[] = [];
  let cur: Entry | null = null;
  for (const l of lines) {
    if (titles.has(l.id) && !hints?.get(l.id)) {
      entries.push((cur = { header: [l], bullets: [], tech: [] }));
      continue;
    }
    if (TECH_LABEL_RE.test(l.text) || (cur && cur.bullets.length === 0 && cur.tech.length === 0 && !l.bullet && isTechList(l.text))) {
      if (!cur) entries.push((cur = { header: [], bullets: [], tech: [] }));
      cur.tech.push(l);
      continue;
    }
    const hint = hinted(hints, l);
    const clientLine = /^\s*(?:client|organi[sz]ation|company)\s*[:\-]/i.test(l.text);
    if (cur && clientLine && cur.bullets.length === 0) {
      cur.header.push(l);
      continue;
    }
    // With a clear outline, only the outer titles open projects; other plain lines are wrapped text.
    const header = hint ? hint === "header" : titles.size >= 2 ? false : isProjectHeader(l, flagged);
    if (header) {
      const dateOnly = hasDate(l) && words(l.text.replace(findDateRange(l.text)?.text ?? "", "")) === 0;
      if (cur && dateOnly && cur.bullets.length === 0 && !headerHasDate(cur)) cur.header.push(l);
      else entries.push((cur = { header: [l], bullets: [], tech: [] }));
      continue;
    }
    if (!cur) entries.push((cur = sentence(l) || words(l.text) > 14 ? { header: [], bullets: [l], tech: [] } : { header: [l], bullets: [], tech: [] }));
    else cur.bullets.push(l);
  }
  return entries.filter((e) => e.header.length || e.bullets.length || e.tech.length);
}

export function buildEducation(lines: ExtractedLine[], hints?: LineHints | null): Entry[] {
  const entries: Entry[] = [];
  let cur: Entry | null = null;
  const has = (e: Entry, re: { test: (s: string) => boolean }) => e.header.some((h) => re.test(h.text));
  for (const l of lines) {
    const hint = hinted(hints, l);
    const header = hint ? hint === "header" : isEducationHeader(l);
    if (header) {
      const clash = cur && (
        cur.bullets.length > 0 ||
        (INSTITUTION_RE.test(l.text) && has(cur, INSTITUTION_RE)) ||
        (DEGREE_RE.test(l.text) && has(cur, DEGREE_RE)) ||
        (hasDate(l) && headerHasDate(cur))
      );
      if (!cur || clash) entries.push((cur = { header: [l], bullets: [], tech: [] }));
      else cur.header.push(l);
      continue;
    }
    if (!cur) {
      entries.push((cur = { header: [l], bullets: [], tech: [] }));
      continue;
    }
    const rest = words(l.text.replace(findDateRange(l.text)?.text ?? "", "").replace(/[^\p{L}]/gu, " "));
    const dateTail = hasDate(l) && (rest === 0 || (rest <= 3 && !l.bullet));
    if (dateTail && cur.bullets.length === 0 && !headerHasDate(cur)) cur.header.push(l);
    else cur.bullets.push(l);
  }
  return entries;
}

export type ImplicitBlock = { kind: "summary" | "experience" | "projects" | "education" | "skills"; lines: ExtractedLine[] };

/** Lines outside any heading: decide from content whether each starts a job, a school, or a project. */
export function inferImplicitBlocks(lines: ExtractedLine[], isInlineSkill: (text: string) => boolean): ImplicitBlock[] {
  const blocks: ImplicitBlock[] = [];
  let cur: ImplicitBlock | null = null;
  lines.forEach((l, i) => {
    const next = lines[i + 1];
    if (TECH_LABEL_RE.test(l.text) && cur?.kind === "projects") {
      cur.lines.push(l);
      return;
    }
    if (isInlineSkill(l.text)) {
      blocks.push((cur = { kind: "skills", lines: [l] }));
      cur = null;
      return;
    }
    const strongJob = !l.bullet && !sentence(l) && (
      (/\s(?:at|@)\s/i.test(l.text) && (ROLE_RE.test(l.text) || hasDate(l))) ||
      (hasDate(l) && (ROLE_RE.test(l.text) || COMPANY_RE.test(l.text)) && !isEducationHeader(l))
    );
    if (strongJob) {
      blocks.push((cur = { kind: "experience", lines: [l] }));
      return;
    }
    if (isEducationHeader(l) && (hasDate(l) || INSTITUTION_RE.test(l.text))) {
      if (cur?.kind === "education" && !hasDate(l) && cur.lines.length === 1) cur.lines.push(l);
      else blocks.push((cur = { kind: "education", lines: [l] }));
      return;
    }
    const projectStart = titleLike(l) && words(l.text) <= 6 && Boolean(next) && (TECH_LABEL_RE.test(next!.text) || next!.bullet || ACTION_VERB_RE.test(next!.text.trim()));
    const jobHeaderContinues = cur?.kind === "experience" && cur.lines.length === 1;
    if (projectStart && !jobHeaderContinues) {
      blocks.push((cur = { kind: "projects", lines: [l] }));
      return;
    }
    if (cur && cur.kind !== "summary") {
      cur.lines.push(l);
      return;
    }
    if (!cur) blocks.push((cur = { kind: "summary", lines: [l] }));
    else cur.lines.push(l);
  });
  return blocks;
}
