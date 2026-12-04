import { skillKey } from "../recommendation/scoring.js";

/** Job skills: explicit list first, else resume skills mentioned in the JD text. */
export function resolveJobSkills(explicit: string[], description: string, resumeSkills: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const add = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = skillKey(trimmed);
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };
  for (const s of explicit) add(s);
  if (result.length >= 3) return result;

  const lower = description.toLowerCase();
  for (const skill of resumeSkills) {
    const trimmed = skill.trim();
    if (!trimmed) continue;
    if (lower.includes(trimmed.toLowerCase())) add(trimmed);
  }
  return result;
}