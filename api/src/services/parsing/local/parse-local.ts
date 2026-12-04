import type { LLMParse } from "../v2/schema";
import type { ExtractedDocument, ExtractedLine } from "../v2/types";
import { allIds, autoAttachMissing } from "../v2/validate";
import { readContact } from "./contact";
import { findDateRange } from "../v2/text-utils";
import { buildEducation, buildExperience, buildProjects, inferImplicitBlocks, isExperienceHeader, type Entry } from "./entries";
import { experienceFields, projectFields } from "./fields";
import { detectHeadings, inlineSection } from "./headings";
import { scoreConfidence, type LocalConfidence } from "./confidence";
import { segment } from "./segment";
import type { LineHints } from "./line-model";

export type LocalParse = { parse: LLMParse; confidence: LocalConfidence };

const ids = (ls: ExtractedLine[]) => ls.map((l) => l.id);
const asc = (xs: number[]) => [...xs].sort((a, b) => a - b);

function emptyParse(): LLMParse {
  return {
    contact: { fullName: null, location: null, contactLineIds: [] },
    summaryLineIds: [],
    experience: [],
    projects: [],
    education: [],
    skills: [],
    certifications: [],
    achievements: [],
    languages: [],
    customSections: [],
    sectionHeadingLineIds: [],
    ignoredLineIds: [],
  };
}

function toExperience(e: Entry, internship: boolean): LLMParse["experience"][number] {
  const f = experienceFields(e.header.map((l) => l.text), internship);
  return { ...f, headerLineIds: ids(e.header), bulletLineIds: asc(ids([...e.bullets, ...e.tech])) };
}

function toProject(e: Entry): LLMParse["projects"][number] {
  const f = projectFields(e.header.map((l) => l.text));
  return { ...f, headerLineIds: ids(e.header), techLineIds: ids(e.tech), bulletLineIds: ids(e.bullets) };
}

function toEducation(e: Entry): LLMParse["education"][number] {
  return { institution: null, degree: null, fieldOfStudy: null, headerLineIds: ids(e.header), bulletLineIds: asc(ids([...e.bullets, ...e.tech])) };
}

/** "Backend: Flask, REST APIs," followed by "Session Management" on the next line is one category. */
function skillGroups(lines: ExtractedLine[]): LLMParse["skills"] {
  const groups: LLMParse["skills"] = [];
  for (const l of lines) {
    const opens = l.bullet || /^[^:]{2,40}:\s*\S/.test(l.text) || !groups.length;
    if (opens) groups.push({ category: null, lineIds: [l.id] });
    else groups[groups.length - 1].lineIds.push(l.id);
  }
  return groups;
}

const NESTED_PROJECTS = /^(?:key\s+|major\s+|notable\s+|client\s+)?projects?\b[^.]*:$|\bprojects?\s+(?:delivered|handled|worked on|undertaken|completed)\b/i;

/** Jobs, plus project lists written inside a job ("Key Projects Delivered at Tri Tech:"), which move to Projects. */
function addExperience(p: LLMParse, lines: ExtractedLine[], internship: boolean, hints?: LineHints | null) {
  let rest = lines;
  while (rest.length) {
    const label = rest.findIndex((l, i) => i > 0 && !l.bullet && NESTED_PROJECTS.test(l.text.trim()) && l.text.split(/\s+/).length <= 8 && !findDateRange(l.text));
    if (label < 0) {
      p.experience.push(...buildExperience(rest, hints).map((e) => toExperience(e, internship)));
      return;
    }
    const jobs = buildExperience(rest.slice(0, label), hints).map((e) => toExperience(e, internship));
    p.experience.push(...jobs);
    let end = rest.findIndex((l, i) => i > label && !l.bullet && Boolean(findDateRange(l.text)) && isExperienceHeader(l));
    if (end < 0) end = rest.length;
    p.sectionHeadingLineIds.push(rest[label].id);
    const company = jobs[jobs.length - 1]?.company ?? null;
    p.projects.push(...buildProjects(rest.slice(label + 1, end), hints).map(toProject).map((x) => ({ ...x, organization: x.organization ?? company })));
    rest = rest.slice(end);
  }
}

/** Every line ends up somewhere: the entry just above it, or an "Other" section. */
export function ensureCoverage(p: LLMParse, lines: ExtractedLine[]): number {
  const used = new Set(allIds(p));
  const headings = new Set(p.sectionHeadingLineIds);
  const other: number[] = [];
  const owners = [
    ...p.experience.map((e) => ({ ids: () => [...e.headerLineIds, ...e.bulletLineIds], push: (id: number) => e.bulletLineIds.push(id) })),
    ...p.projects.map((x) => ({ ids: () => [...x.headerLineIds, ...x.techLineIds, ...x.bulletLineIds], push: (id: number) => x.bulletLineIds.push(id) })),
    ...p.education.map((e) => ({ ids: () => [...e.headerLineIds, ...e.bulletLineIds], push: (id: number) => e.bulletLineIds.push(id) })),
  ];
  for (const l of lines) {
    if (used.has(l.id)) continue;
    let best: { last: number; push: (id: number) => void } | null = null;
    for (const o of owners) {
      const own = o.ids();
      if (!own.length) continue;
      const last = Math.max(...own.filter((id) => id < l.id), -1);
      if (last < 0) continue;
      if (!best || last > best.last) best = { last, push: o.push };
    }
    const headingBetween = best ? [...headings].some((h) => h > best!.last && h < l.id) : true;
    if (best && !headingBetween) best.push(l.id);
    else other.push(l.id);
    used.add(l.id);
  }
  for (const e of [...p.experience, ...p.education]) e.bulletLineIds = asc(e.bulletLineIds);
  for (const x of p.projects) x.bulletLineIds = asc(x.bulletLineIds);
  if (other.length) p.customSections.push({ title: "Other", style: "bullets", lineIds: other });
  return other.length;
}

export function parseLocal(doc: ExtractedDocument, hints?: LineHints | null): LocalParse {
  const lines = doc.lines;
  const p = emptyParse();
  const headings = detectHeadings(lines, hints);
  const { profile, sections } = segment(lines, headings);

  const contact = readContact(profile);
  p.contact = { fullName: contact.fullName, location: contact.location, contactLineIds: contact.contactLineIds };

  for (const block of inferImplicitBlocks(contact.rest, (t) => inlineSection(t) !== null)) {
    if (block.kind === "summary") p.summaryLineIds.push(...ids(block.lines));
    else if (block.kind === "experience") addExperience(p, block.lines, false, hints);
    else if (block.kind === "projects") p.projects.push(...buildProjects(block.lines, hints).map(toProject));
    else if (block.kind === "education") p.education.push(...buildEducation(block.lines, hints).map(toEducation));
    else p.skills.push(...block.lines.map((l) => ({ category: null, lineIds: [l.id] })));
  }

  for (const s of sections) {
    p.sectionHeadingLineIds.push(s.headingId);
    if (!s.lines.length) continue;
    switch (s.kind) {
      case "contact":
        p.contact.contactLineIds.push(...ids(s.lines));
        break;
      case "summary":
        p.summaryLineIds.push(...ids(s.lines));
        break;
      case "experience":
      case "internships":
        addExperience(p, s.lines, s.kind === "internships", hints);
        break;
      case "projects":
        p.projects.push(...buildProjects(s.lines, hints).map(toProject));
        break;
      case "education":
        p.education.push(...buildEducation(s.lines, hints).map(toEducation));
        break;
      case "skills":
        p.skills.push(...skillGroups(s.lines));
        break;
      case "certifications":
        p.certifications.push(...s.lines.map((l) => ({ lineIds: [l.id] })));
        break;
      case "achievements":
        p.achievements.push(...s.lines.map((l) => ({ lineIds: [l.id] })));
        break;
      case "languages":
        p.languages.push(...s.lines.map((l) => ({ lineIds: [l.id] })));
        break;
      default: {
        const paragraph = !s.lines.some((l) => l.bullet) && s.lines.length <= 3 && s.lines.every((l) => l.text.split(/\s+/).length >= 10);
        p.customSections.push({ title: s.title, style: paragraph ? "text" : "bullets", lineIds: ids(s.lines) });
      }
    }
  }

  p.contact.contactLineIds = asc(p.contact.contactLineIds);
  p.summaryLineIds = asc(p.summaryLineIds);
  const attached = autoAttachMissing(p, lines);
  const otherLines = ensureCoverage(attached, lines);
  const confidence = scoreConfidence(attached, lines, {
    headingCount: headings.length,
    unknownHeadings: headings.filter((h) => !h.keyword).length,
    otherLines,
  });
  return { parse: attached, confidence };
}
