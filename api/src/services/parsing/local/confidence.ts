import type { LLMParse } from "../v2/schema";
import type { ExtractedLine } from "../v2/types";
import { findDateRange } from "../v2/text-utils";
import { readEducationIdentity } from "../v2/education-fields";

export type LocalConfidence = { overall: number; sections: Record<string, number>; reasons: string[] };

const clamp = (v: number) => Math.max(0, Math.min(1, Number(v.toFixed(3))));

export function scoreConfidence(
  p: LLMParse,
  lines: ExtractedLine[],
  ctx: { headingCount: number; unknownHeadings: number; otherLines: number },
): LocalConfidence {
  const reasons: string[] = [];
  const text = (ids: number[]) => ids.map((id) => lines[id]?.text ?? "").join(" ");
  let overall = 1;

  if (ctx.headingCount === 0) {
    overall -= 0.25;
    reasons.push("no section headings; sections were inferred from content");
  }
  if (ctx.unknownHeadings > 0) {
    overall -= Math.min(0.2, 0.05 * ctx.unknownHeadings);
    reasons.push(`${ctx.unknownHeadings} heading(s) found by style only`);
  }
  if (!p.contact.fullName) {
    overall -= 0.15;
    reasons.push("name not found");
  }

  let experience = 1;
  for (const e of p.experience) {
    if (!findDateRange(text(e.headerLineIds))) experience -= 0.1;
    if (!e.title || !e.company) experience -= 0.1;
  }
  const hiddenHeaders = p.experience.flatMap((e) => e.bulletLineIds).filter((id) => {
    const l = lines[id];
    return l && !l.bullet && !/^[^|:]{2,30}:\s/.test(l.text) && Boolean(findDateRange(l.text)?.start);
  });
  overall -= Math.min(0.5, 0.25 * hiddenHeaders.length);
  experience = clamp(experience - 0.3 * hiddenHeaders.length);
  if (hiddenHeaders.length) reasons.push(`${hiddenHeaders.length} job bullet(s) look like job headers`);
  else if (experience < 1) reasons.push("some jobs lack a date, title, or company");

  let education = 1;
  for (const e of p.education) {
    const id = readEducationIdentity(text(e.headerLineIds));
    if (!id.institution && !id.degree) education -= 0.15;
  }
  education = clamp(education);
  if (education < 1) reasons.push("some education entries lack a school or degree");

  let projects = 1;
  for (const x of p.projects) if (!x.name) projects -= 0.15;
  const mergedProjects = p.projects.filter((x) => {
    if (!x.techLineIds.length) return false;
    const firstTech = Math.min(...x.techLineIds);
    return x.bulletLineIds.some((b) => b < firstTech) && x.bulletLineIds.some((b) => b > firstTech);
  }).length;
  if (mergedProjects) {
    overall -= Math.min(0.5, 0.25 * mergedProjects);
    reasons.push(`${mergedProjects} project(s) have bullets after their tech line, so a project title was probably missed`);
  }
  projects = clamp(projects - 0.3 * mergedProjects);

  overall -= (1 - experience) * 0.4 + (1 - education) * 0.2 + (1 - projects) * 0.2;

  if (!p.experience.length && !p.projects.length && !p.education.length) {
    overall -= 0.3;
    reasons.push("no jobs, projects, or education found");
  }
  // Overlapping PDF text glues a bullet onto the previous word ("trusted-domain• Enterprise"); real separators are spaced.
  const scrambled = lines.filter((l) => /[\p{L}\p{N}).,\]][•●▪]/u.test(l.text)).length;
  if (scrambled >= 3) {
    overall -= 0.4;
    reasons.push(`${scrambled} lines mix text from different places (the PDF text layer overlaps)`);
  }
  if (lines.length && ctx.otherLines / lines.length > 0.1) {
    overall -= 0.2;
    reasons.push("many lines could not be placed in a known section");
  }

  return { overall: clamp(overall), sections: { experience, education, projects }, reasons };
}
