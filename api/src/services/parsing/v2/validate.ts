import type { ExtractedLine } from "./types";
import type { LLMParse } from "./schema";
import { norm } from "./text-utils";

export function allIds(p: LLMParse): number[] {
  return [
    ...p.contact.contactLineIds,
    ...p.summaryLineIds,
    ...p.experience.flatMap((e) => [...e.headerLineIds, ...e.bulletLineIds]),
    ...p.projects.flatMap((x) => [...x.headerLineIds, ...x.techLineIds, ...x.bulletLineIds]),
    ...p.education.flatMap((e) => [...e.headerLineIds, ...e.bulletLineIds]),
    ...p.skills.flatMap((s) => s.lineIds),
    ...p.certifications.flatMap((c) => c.lineIds),
    ...p.achievements.flatMap((c) => c.lineIds),
    ...p.languages.flatMap((c) => c.lineIds),
    ...p.customSections.flatMap((c) => c.lineIds),
    ...p.sectionHeadingLineIds,
    ...p.ignoredLineIds,
  ];
}

export type AssignmentCheck = { ok: boolean; duplicates: number[]; missing: number[]; outOfRange: number[] };

export function checkAssignments(p: LLMParse, n: number): AssignmentCheck {
  const count = new Map<number, number>();
  for (const id of allIds(p)) count.set(id, (count.get(id) ?? 0) + 1);
  const duplicates = [...count].filter(([, c]) => c > 1).map(([id]) => id);
  const outOfRange = [...count.keys()].filter((id) => id >= n);
  const missing: number[] = [];
  for (let i = 0; i < n; i++) if (!count.has(i)) missing.push(i);
  const tolerated = Math.max(2, Math.floor(n * 0.03));
  return { ok: duplicates.length === 0 && outOfRange.length === 0 && missing.length <= tolerated, duplicates, missing, outOfRange };
}

/** Stray bullet lines the model forgot: attach them to the entry whose line range contains them. */
export function autoAttachMissing(p: LLMParse, lines: ExtractedLine[]): LLMParse {
  const c = structuredClone(p);
  const used = new Set(allIds(c));
  const entries = [...c.experience, ...c.projects, ...c.education] as { headerLineIds: number[]; bulletLineIds: number[] }[];
  for (const l of lines) {
    if (used.has(l.id) || !l.bullet) continue;
    const owner = entries.find((e) => {
      const ids = [...e.headerLineIds, ...e.bulletLineIds];
      if (!ids.length) return false;
      const inside = Math.min(...ids) < l.id && l.id < Math.max(...ids);
      return inside || e.bulletLineIds.includes(l.id - 1);
    });
    if (owner) {
      owner.bulletLineIds.push(l.id);
      owner.bulletLineIds.sort((a, b) => a - b);
      used.add(l.id);
    }
  }
  return c;
}

const textOf = (lines: ExtractedLine[], ids: number[]) => norm(ids.map((i) => lines[i]?.text ?? "").join(" "));
const grounded = (v: string | null, hay: string) => {
  if (!v) return true;
  const n = norm(v);
  return n.length === 0 || hay.includes(n);
};

/** Short string fields must appear verbatim (ignoring case and punctuation) in the lines they reference. */
export function findUngrounded(p: LLMParse, lines: ExtractedLine[]): string[] {
  const bad: string[] = [];
  const chk = (label: string, v: string | null, ids: number[]) => {
    if (!grounded(v, textOf(lines, ids))) bad.push(`${label}="${v}"`);
  };
  chk("contact.fullName", p.contact.fullName, p.contact.contactLineIds);
  p.experience.forEach((e, i) => {
    chk(`experience[${i}].title`, e.title, e.headerLineIds);
    chk(`experience[${i}].company`, e.company, e.headerLineIds);
  });
  p.projects.forEach((x, i) => {
    chk(`projects[${i}].name`, x.name, x.headerLineIds);
    chk(`projects[${i}].organization`, x.organization, [...x.headerLineIds, ...x.techLineIds, ...x.bulletLineIds]);
  });
  p.education.forEach((e, i) => {
    chk(`education[${i}].institution`, e.institution, e.headerLineIds);
    chk(`education[${i}].degree`, e.degree, e.headerLineIds);
  });
  return bad;
}

export function orderWarnings(p: LLMParse): string[] {
  const w: string[] = [];
  const scan = (name: string, entries: { headerLineIds: number[]; bulletLineIds: number[] }[]) => {
    entries.forEach((e, i) => {
      if (e.headerLineIds.length && e.bulletLineIds.some((b) => b < Math.min(...e.headerLineIds))) w.push(`${name}[${i}]: bullet before its header`);
      const next = entries[i + 1];
      const mine = [...e.headerLineIds, ...e.bulletLineIds];
      if (next?.headerLineIds.length && mine.length && Math.max(...mine) > Math.min(...next.headerLineIds)) w.push(`${name}[${i}] overlaps ${name}[${i + 1}]`);
    });
  };
  scan("experience", p.experience);
  scan("projects", p.projects);
  scan("education", p.education);
  return w;
}

export function buildFeedback(c: AssignmentCheck, ungrounded: string[]): string {
  const parts: string[] = [];
  if (c.duplicates.length) parts.push(`These line ids were used more than once: ${c.duplicates.slice(0, 60).join(", ")}. Each id must appear exactly once.`);
  if (c.missing.length) parts.push(`These line ids were not assigned anywhere: ${c.missing.slice(0, 80).join(", ")}. Assign every one of them.`);
  if (c.outOfRange.length) parts.push(`These ids do not exist: ${c.outOfRange.join(", ")}.`);
  if (ungrounded.length) parts.push(`These values are not written verbatim in the lines you referenced: ${ungrounded.slice(0, 20).join("; ")}. Copy text exactly or use null.`);
  return `\n\nYour previous answer had problems. Fix them and return the FULL corrected JSON.\n- ${parts.join("\n- ")}`;
}
