import { categorizedFromSkillRows } from "@/services/parsing/extraction-skill-categories";
import type { getResumeSnapshot } from "@/services/resume/resume-snapshot";

import type {
  Achievement,
  CanonicalResume,
  Certification,
  Education,
  Experience,
  Project,
} from "./schemas/canonicalResume.schema.js";

/** A GetHired resume as read from its tables (see getResumeSnapshot). */
export type ResumeSnapshot = Awaited<ReturnType<typeof getResumeSnapshot>>;

export const SNAPSHOT_ADAPTER_VERSION = "gethired-tables-1";

const text = (value: string | null | undefined): string => value?.trim() ?? "";

const optional = (value: string | null | undefined): string | undefined => text(value) || undefined;

/** Month precision is all the embedding text needs ("2023-04"). */
const month = (value: Date | null | undefined): string | undefined =>
  value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 7) : undefined;

const list = (value: string | null | undefined): string[] =>
  text(value)
    .split(/[,\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => String(item ?? "").trim()).filter(Boolean) : [];

const byDisplayOrder = <T extends { displayOrder?: number | null }>(rows: T[]): T[] =>
  [...rows].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

/** Free-text location; the formatter joins city/state/country, so the whole text goes in city. */
const location = (value: string | null | undefined) => {
  const city = optional(value);
  return city ? { city } : undefined;
};

export function employmentType(value: string | null | undefined): Experience["employmentType"] {
  const normalized = text(value).toLowerCase().replace(/[\s_-]+/g, "");
  if (!normalized) return "Full-time";
  if (normalized.startsWith("full")) return "Full-time";
  if (normalized.startsWith("part")) return "Part-time";
  if (normalized.startsWith("intern")) return "Internship";
  if (normalized.startsWith("contract")) return "Contract";
  if (normalized.startsWith("freelanc")) return "Freelance";
  if (normalized.startsWith("temp")) return "Temporary";
  if (normalized.startsWith("apprentic")) return "Apprenticeship";
  if (normalized.startsWith("volunt")) return "Volunteer";
  if (normalized.startsWith("self")) return "Self-employed";
  return "Other";
}

export function educationLevel(degree: string | null | undefined): Education["educationLevel"] {
  const value = text(degree).toLowerCase();
  if (/\b(ph\.?\s?d|doctor|doctorate)\b/.test(value)) return "Doctorate";
  if (/\b(master|m\.?\s?tech|m\.?\s?e\b|m\.?\s?sc|mba|m\.?\s?s\b|m\.?\s?a\b|mca)/.test(value)) return "Master";
  if (/\b(bachelor|b\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|bca|bba|b\.?\s?com|b\.?\s?s\b|b\.?\s?a\b)/.test(value)) return "Bachelor";
  if (/\bassociate\b/.test(value)) return "Associate";
  if (/\bdiploma\b/.test(value)) return "Diploma";
  if (/\b(high school|secondary|12th|10th|hsc|ssc)\b/.test(value)) return "High School";
  if (/\bcertificat/.test(value)) return "Certification";
  return "Other";
}

function grade(value: string | null | undefined): Education["grade"] {
  const raw = optional(value);
  if (!raw) return undefined;
  if (raw.includes("%")) return { value: raw, type: "Percentage" };
  const numeric = Number.parseFloat(raw);
  if (Number.isFinite(numeric) && numeric <= 10) return { value: raw, type: "CGPA" };
  return { value: raw, type: "Other" };
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.split(/\s+/).filter(Boolean);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

/**
 * Converts a GetHired resume (its structured tables) into the resume shape the
 * job pipeline embeds section by section. Only fields that end up in the
 * embedding text are mapped; contact details are left out on purpose.
 */
export function fromResumeSnapshot(snapshot: ResumeSnapshot): CanonicalResume {
  const { resume, personal } = snapshot;
  if (!resume) throw new Error("Resume snapshot has no resume row.");

  const fullName = text(personal?.fullName);
  const targetRole = text(resume.targetRole);
  const summary = text(resume.professionalSummary);

  const experience: Experience[] = byDisplayOrder(snapshot.experiences)
    .filter((row) => text(row.jobTitle) || text(row.company))
    .map((row) => ({
      company: text(row.company),
      jobTitle: text(row.jobTitle),
      employmentType: employmentType(row.employmentType),
      location: location(row.location),
      startDate: month(row.startDate) ?? "",
      endDate: row.currentlyWorking ? undefined : month(row.endDate),
      isCurrent: Boolean(row.currentlyWorking),
      description: text(row.description),
      responsibilities: strings(row.bulletPoints),
      achievements: [],
      technologies: [],
      domain: [],
    }));

  const education: Education[] = byDisplayOrder(snapshot.education)
    .filter((row) => text(row.degree) || text(row.institution))
    .map((row) => ({
      institution: text(row.institution),
      degree: text(row.degree),
      fieldOfStudy: optional(row.fieldOfStudy),
      educationLevel: educationLevel(row.degree),
      startDate: month(row.startDate),
      endDate: month(row.endDate),
      isCurrentlyStudying: false,
      grade: grade(row.gpa),
      location: location(row.location),
      achievements: list(row.honors),
      coursework: list(row.relevantCoursework),
    }));

  const projects: Project[] = byDisplayOrder(snapshot.projects)
    .filter((row) => text(row.name) || text(row.description))
    .map((row) => ({
      title: text(row.name),
      description: text(row.description),
      startDate: month(row.projectDate),
      isOngoing: false,
      technologies: list(row.technologies),
      domain: [],
      responsibilities: strings(row.bulletPoints),
      achievements: [],
      githubUrl: optional(row.githubUrl),
      liveUrl: optional(row.projectUrl),
    }));

  const certifications: Certification[] = byDisplayOrder(snapshot.certifications)
    .filter((row) => text(row.name))
    .map((row) => ({
      name: text(row.name),
      issuingOrganization: text(row.issuer),
      issueDate: month(row.issueDate),
      expiryDate: month(row.expirationDate),
      credentialId: optional(row.credentialId),
      credentialUrl: optional(row.credentialUrl),
      skills: [],
    }));

  const achievements: Achievement[] = byDisplayOrder(snapshot.achievements)
    .filter((row) => text(row.title))
    .map((row) => ({
      title: text(row.title),
      description: optional(row.description),
      date: month(row.achievementDate),
      organization: optional(row.organization),
    }));

  return {
    personal: {
      fullName,
      ...splitName(fullName),
      jobTitle: optional(personal?.professionalTitle) ?? (targetRole || undefined),
    },
    summary: [targetRole ? `Target role: ${targetRole}` : "", summary].filter(Boolean).join("\n"),
    skills: categorizedFromSkillRows(byDisplayOrder(snapshot.skills)),
    experience,
    education,
    projects,
    certifications,
    achievements,
    languages: [],
    metadata: {
      parserVersion: SNAPSHOT_ADAPTER_VERSION,
      extractedAt: (resume.updatedAt ?? new Date()).toISOString(),
    },
  };
}
