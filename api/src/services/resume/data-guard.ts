import type { CanonicalResume } from "@/services/resume/canonical-resume";

export type SectionCounts = {
  experienceRows: number;
  canonProfessional: number;
  canonInternship: number;
  education: number;
  projects: number;
  skills: number;
  certifications: number;
  achievements: number;
};

export type SectionName = keyof SectionCounts;

export type DataGuardMode = "off" | "log" | "enforce";

export class DataLossError extends Error {
  constructor(
    readonly losses: { section: SectionName; before: number; after: number }[],
  ) {
    super(`Unexpected resume data loss: ${losses.map((l) => `${l.section} ${l.before}->${l.after}`).join(", ")}`);
    this.name = "DataLossError";
  }
}

/** Sections that had content before and have none after, without an explicit user delete. */
export function lostSections(
  before: SectionCounts,
  after: SectionCounts,
  explicitDeletes: Partial<Record<SectionName, boolean>> = {},
): SectionName[] {
  return (Object.keys(before) as SectionName[]).filter(
    (k) => before[k] > 0 && after[k] === 0 && !explicitDeletes[k],
  );
}

/** Any drop the user did not ask for. */
export function shrunkSections(
  before: SectionCounts,
  after: SectionCounts,
  explicitDeletes: Partial<Record<SectionName, boolean>> = {},
): { section: SectionName; before: number; after: number }[] {
  return (Object.keys(before) as SectionName[])
    .filter((k) => after[k] < before[k] && !explicitDeletes[k])
    .map((k) => ({ section: k, before: before[k], after: after[k] }));
}

export function canonicalExperienceCounts(canonical: CanonicalResume | null | undefined): {
  canonProfessional: number;
  canonInternship: number;
} {
  const raw = canonical as Record<string, unknown> | null | undefined;
  const pro = Array.isArray(raw?.professional_experience) ? raw.professional_experience.length : 0;
  const intern = Array.isArray(raw?.internship_experience) ? raw.internship_experience.length : 0;
  return { canonProfessional: pro, canonInternship: intern };
}