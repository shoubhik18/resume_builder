import { isMeaningfulText } from "./resume-text";

export interface ReparseScoreState {
  atsScore: number | null;
  experienceLevel: string | null;
  experienceLevelConfirmedAt: Date | string | null;
}

export interface ArchivedScore {
  atsScore: number | null;
  experienceLevel: string | null;
  experienceLevelConfirmedAt: string | null;
}

export interface ReparseScoreTransition {
  previous: ArchivedScore;
  live: {
    atsScore: null;
    experienceLevel: null;
    experienceLevelConfirmedAt: null;
    scoreStatus: "awaiting_confirmation";
  };
}

export interface ReparseSnapshot {
  resume?: {
    professionalSummary?: string | null;
    targetRole?: string | null;
    customSections?: unknown;
    unmatchedText?: unknown;
    detectedOrder?: unknown;
    canonicalResume?: unknown;
    atsScore?: number | null;
    experienceLevel?: string | null;
  } | null;
  personal?: Record<string, unknown> | null;
  experiences?: unknown[];
  education?: unknown[];
  skills?: unknown[];
  projects?: unknown[];
  certifications?: unknown[];
  achievements?: unknown[];
}

/**
 * Resume-row fields the re-parse handler replaces.
 * Restoration copies these back from the same snapshot and does not recalculate them.
 */
export const REPARSE_RESUME_FIELDS = [
  "professionalSummary",
  "targetRole",
  "customSections",
  "unmatchedText",
  "detectedOrder",
  "atsScore",
  "experienceLevel",
  "experienceLevelConfirmedAt",
  "recommendedExperienceLevel",
  "recommendedExperienceYears",
  "atsAnalysis",
  "canonicalResume",
] as const;

function confirmedAt(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * The live score is always cleared. The previous score is recorded for display
 * and is not the gate for creating a version.
 */
export function reparseScoreTransition(current: ReparseScoreState): ReparseScoreTransition {
  const hasScore = typeof current.atsScore === "number";
  return {
    previous: {
      atsScore: hasScore ? current.atsScore : null,
      experienceLevel: current.experienceLevel,
      experienceLevelConfirmedAt: confirmedAt(current.experienceLevelConfirmedAt),
    },
    live: {
      atsScore: null,
      experienceLevel: null,
      experienceLevelConfirmedAt: null,
      scoreStatus: "awaiting_confirmation",
    },
  };
}

const IGNORED_CONTENT_KEYS = new Set([
  "parser_metadata",
  "missing_information",
  "id",
  "resumeId",
  "userId",
  "createdAt",
  "updatedAt",
]);

function meaningfulNode(value: unknown, key = ""): boolean {
  if (IGNORED_CONTENT_KEYS.has(key)) return false;
  if (typeof value === "string") return isMeaningfulText(value);
  if (Array.isArray(value)) return value.some((item) => meaningfulNode(item));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(([childKey, child]) => meaningfulNode(child, childKey));
  }
  return false;
}

function hasRows(rows: unknown[] | undefined): boolean {
  return Array.isArray(rows) && rows.length > 0;
}

/** True when replacing the resume would discard content, a score, or a confirmed level. */
export function shouldArchiveBeforeReparse(snapshot: ReparseSnapshot | null | undefined): boolean {
  if (!snapshot) return false;
  const resume = snapshot.resume;
  if (!resume) return false;
  if (typeof resume.atsScore === "number" || Boolean(resume.experienceLevel)) return true;
  if (isMeaningfulText(resume.professionalSummary) || isMeaningfulText(resume.targetRole)) return true;
  if (meaningfulNode(resume.customSections) || meaningfulNode(resume.unmatchedText) || meaningfulNode(resume.detectedOrder)) return true;
  if (meaningfulNode(resume.canonicalResume)) return true;
  if (snapshot.personal && meaningfulNode(snapshot.personal)) return true;
  return (
    hasRows(snapshot.experiences) ||
    hasRows(snapshot.education) ||
    hasRows(snapshot.skills) ||
    hasRows(snapshot.projects) ||
    hasRows(snapshot.certifications) ||
    hasRows(snapshot.achievements)
  );
}

/** Fields a version snapshot can put back without recalculating the stored score. */
export function restoredResumeFields(resume: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!resume) return {};
  const fields: Record<string, unknown> = {};
  for (const key of REPARSE_RESUME_FIELDS) {
    if (!(key in resume)) continue;
    if (key === "experienceLevelConfirmedAt") {
      const value = resume[key];
      if (!value) {
        fields[key] = null;
      } else {
        const date = value instanceof Date ? value : new Date(String(value));
        fields[key] = Number.isNaN(date.getTime()) ? null : date;
      }
      continue;
    }
    fields[key] = resume[key] ?? null;
  }
  return fields;
}

export function restoredScoreFields(resume: Record<string, unknown> | null | undefined): Record<string, unknown> {
  return restoredResumeFields(resume);
}

export interface ReparseDraft {
  versions: unknown[];
  resume: Record<string, unknown>;
  children: unknown[];
}

/**
 * Models the single database transaction used by the re-parse route.
 * A failure at any step returns the original draft unchanged.
 */
export function commitParsedResume(
  current: ReparseDraft,
  change: { archive: boolean; snapshot: unknown; nextResume: Record<string, unknown>; nextChildren: unknown[] },
  failAt?: "version" | "resume" | "children"
): ReparseDraft {
  const draft: ReparseDraft = {
    versions: [...current.versions],
    resume: { ...current.resume },
    children: [...current.children],
  };
  try {
    if (change.archive) {
      if (failAt === "version") throw new Error("version insert failed");
      draft.versions.push(change.snapshot);
    }
    if (failAt === "resume") throw new Error("resume update failed");
    draft.resume = { ...draft.resume, ...change.nextResume };
    if (failAt === "children") throw new Error("child replace failed");
    draft.children = change.nextChildren;
    return draft;
  } catch {
    return current;
  }
}
