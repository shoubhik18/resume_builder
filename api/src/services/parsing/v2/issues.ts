import type { ParsedResumeV2 } from "./assemble";

export type ParseIssue = {
  type: string;
  severity: "low" | "medium" | "high";
  message: string;
  lineIds: number[];
};

const ORG_LIKE = /\b(technologies|solutions|systems|labs|software|services|pvt\.?\s*ltd\.?|inc\.?|llp|llc)\b/i;
const key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const ym = (d: { year: number; month: number | null }) => d.year * 12 + (d.month ?? 1);

export function buildIssues(r: ParsedResumeV2): ParseIssue[] {
  const issues: ParseIssue[] = [];

  r.experience.forEach((e, i) => {
    const n = i + 1;
    if (!e.title && !e.company)
      issues.push({ type: "incomplete_experience", severity: "high", message: `Experience #${n} has neither a title nor a company.`, lineIds: e.sourceLineIds });
    if (!e.bullets.length)
      issues.push({ type: "missing_responsibilities", severity: "medium", message: `Experience #${n} has no bullets.`, lineIds: e.sourceLineIds });
    if (!e.dates)
      issues.push({ type: "missing_dates", severity: "low", message: `Experience #${n} has no dates.`, lineIds: e.sourceLineIds });
    else if (e.dates.start && e.dates.end && ym(e.dates.end) < ym(e.dates.start))
      issues.push({ type: "date_order", severity: "high", message: `Experience #${n} ends before it starts.`, lineIds: e.sourceLineIds });
  });

  r.projects.forEach((p, i) => {
    const n = i + 1;
    if (p.technologies.some((t) => ORG_LIKE.test(t)))
      issues.push({ type: "possible_client_in_tech_stack", severity: "high", message: `Project #${n} lists what looks like a company in its technologies.`, lineIds: p.sourceLineIds });
    if (!p.bullets.length)
      issues.push({ type: "missing_project_details", severity: "medium", message: `Project #${n} has no bullets.`, lineIds: p.sourceLineIds });
  });

  const seen = new Set<string>();
  const dupLines: number[] = [];
  for (const group of [...r.experience, ...r.projects]) {
    for (const b of group.bullets) {
      const k = key(b);
      if (seen.has(k)) dupLines.push(...group.sourceLineIds);
      seen.add(k);
    }
  }
  if (dupLines.length)
    issues.push({ type: "duplicate_bullets", severity: "high", message: "The same bullet appears more than once.", lineIds: [...new Set(dupLines)] });

  if (r.unmatchedText.length)
    issues.push({ type: "unassigned_text", severity: "medium", message: `${r.unmatchedText.length} line(s) could not be placed: "${r.unmatchedText[0].slice(0, 60)}"`, lineIds: [] });
  if (r.warnings.some((w) => w.startsWith("validation did not fully pass")))
    issues.push({ type: "validation_failed", severity: "high", message: "The parse did not pass all consistency checks after retries.", lineIds: [] });

  return issues;
}
