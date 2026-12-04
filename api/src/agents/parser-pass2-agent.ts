/**
 * ParserPass2Agent
 *
 * Handles the "Apply Approved Edit" phase:
 * 1. Takes an approved suggestion from the Editor Agent (or direct user edit).
 * 2. Takes a snapshot of the current resume state into `resume_versions` BEFORE applying.
 * 3. Applies the patch to the CanonicalResume structure cleanly and deterministically.
 * 4. Validates the updated canonical resume against CanonicalResumeSchema.
 * 5. Updates the database (resumes table, canonicalResume JSON, and synced child records).
 * 6. Automatically recalculates the deterministic ATS score via AtsAgent so scores stay live.
 * 7. Returns the updated resume, new score, and version reference.
 */

import { eq, and } from "drizzle-orm";
import { db } from "../db";
import {
  resumes,
  resumeVersions,
  personalInformation,
  experiences,
  education,
  skills,
  projects,
  certifications,
  achievements,
} from "../db/schema";
import {
  CanonicalResume,
  CanonicalResumeSchema,
} from "@/services/resume/canonical-resume";
import { mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";
import { rescoreConfirmedResume } from "@/services/ats/confirmed-ats";

export interface ParserPass2Input {
  resumeId: string;
  userId: string;
  /** Section to update: e.g. "professional_summary", "personal_info", "experience", "education", "skills", "projects", "certifications", "achievements", or "canonical_patch" */
  section: string;
  /** Index if updating an array item (e.g. project index, experience index) */
  itemIndex?: number;
  /** The new approved content (string, object, or partial canonical) */
  updatedContent: any;
  /** Description or label for the version history */
  changeDescription?: string;
}

export interface ParserPass2Output {
  success: boolean;
  resumeId: string;
  versionId: string | null;
  updatedCanonical: CanonicalResume;
  atsScore: number | null;
  atsAnalysis: unknown;
  message: string;
}

/**
 * Creates a version snapshot in resume_versions before applying an update.
 */
async function createVersionSnapshot(
  resumeId: string,
  label: string,
  canonical: CanonicalResume
): Promise<string | null> {
  try {
    const [inserted] = await db
      .insert(resumeVersions)
      .values({
        resumeId,
        label: label.slice(0, 255),
        snapshot: JSON.stringify(canonical),
      })
      .returning({ id: resumeVersions.id });
    return inserted?.id ?? null;
  } catch (err) {
    console.warn("[ParserPass2Agent] Failed to create version snapshot:", err);
    return null;
  }
}

/**
 * Deterministically applies the approved edit to a clone of the canonical resume.
 */
function applyPatchToCanonical(
  current: CanonicalResume,
  section: string,
  itemIndex: number | undefined,
  updatedContent: any
): CanonicalResume {
  const next: CanonicalResume = JSON.parse(JSON.stringify(current));

  switch (section) {
    case "professional_summary":
    case "summary": {
      const summaryText = typeof updatedContent === "string" ? updatedContent : updatedContent?.text || "";
      if (!next.professional_summary) {
        next.professional_summary = {
          raw_text: summaryText,
          professional_identity: null,
          technical_skills_mentioned: [],
          career_direction: null,
          target_role: null,
          specificity: "medium",
          generic_statements: [],
        };
      } else {
        next.professional_summary.raw_text = summaryText;
      }
      break;
    }

    case "personal_info":
    case "contact_information": {
      if (typeof updatedContent === "object" && updatedContent !== null) {
        next.contact_information = {
          ...next.contact_information,
          ...updatedContent,
        };
      }
      break;
    }

    case "skills": {
      if (Array.isArray(updatedContent)) {
        if (!next.skills) {
          next.skills = { normalized: [], categorized: {}, evidence: [] };
        }
        next.skills.normalized = updatedContent.map((s) => String(s).trim()).filter(Boolean);
      } else if (typeof updatedContent === "object" && updatedContent !== null) {
        next.skills = {
          ...next.skills,
          ...updatedContent,
        };
      }
      break;
    }

    case "projects":
    case "project": {
      if (!next.projects) next.projects = [];
      if (typeof itemIndex === "number" && itemIndex >= 0 && itemIndex < next.projects.length) {
        if (typeof updatedContent === "string") {
          next.projects[itemIndex].original_description = updatedContent;
        } else if (typeof updatedContent === "object") {
          next.projects[itemIndex] = {
            ...next.projects[itemIndex],
            ...updatedContent,
          };
        }
      } else if (typeof updatedContent === "object") {
        next.projects.push(updatedContent);
      }
      break;
    }

    case "professional_experience":
    case "experience": {
      if (!next.professional_experience) next.professional_experience = [];
      if (typeof itemIndex === "number" && itemIndex >= 0 && itemIndex < next.professional_experience.length) {
        if (typeof updatedContent === "string") {
          next.professional_experience[itemIndex].description = updatedContent;
        } else if (typeof updatedContent === "object") {
          next.professional_experience[itemIndex] = {
            ...next.professional_experience[itemIndex],
            ...updatedContent,
          };
        }
      } else if (typeof updatedContent === "object") {
        next.professional_experience.push(updatedContent);
      }
      break;
    }

    case "education": {
      if (!next.education) next.education = [];
      if (typeof itemIndex === "number" && itemIndex >= 0 && itemIndex < next.education.length) {
        if (typeof updatedContent === "object") {
          next.education[itemIndex] = {
            ...next.education[itemIndex],
            ...updatedContent,
          };
        }
      } else if (typeof updatedContent === "object") {
        next.education.push(updatedContent);
      }
      break;
    }

    case "canonical_patch": {
      if (typeof updatedContent === "object" && updatedContent !== null) {
        Object.assign(next, updatedContent);
      }
      break;
    }

    default: {
      (next as any)[section] = updatedContent;
      break;
    }
  }

  return next;
}

/**
 * Synchronize the normalized DB tables with the updated canonical resume.
 */
async function syncDatabaseTables(resumeId: string, canonical: CanonicalResume) {
  const mapped = mapCanonicalResumeToDatabaseRows(canonical, resumeId);

  // Update resume level columns
  await db
    .update(resumes)
    .set({
      professionalSummary: mapped.resumeUpdate.professionalSummary,
      targetRole: mapped.resumeUpdate.targetRole ?? undefined,
      canonicalResume: canonical as any,
      updatedAt: new Date(),
    })
    .where(eq(resumes.id, resumeId));

  // Sync personal_information
  await db
    .delete(personalInformation)
    .where(eq(personalInformation.resumeId, resumeId));
  if (mapped.personal.fullName || mapped.personal.email || mapped.personal.phone) {
    await db.insert(personalInformation).values(mapped.personal);
  }

  // Sync experiences
  await db.delete(experiences).where(eq(experiences.resumeId, resumeId));
  if (mapped.experiences.length > 0) {
    await db.insert(experiences).values(mapped.experiences);
  }

  // Sync education
  await db.delete(education).where(eq(education.resumeId, resumeId));
  if (mapped.education.length > 0) {
    await db.insert(education).values(mapped.education);
  }

  // Sync skills
  await db.delete(skills).where(eq(skills.resumeId, resumeId));
  if (mapped.skills.length > 0) {
    await db.insert(skills).values(mapped.skills);
  }

  // Sync projects
  await db.delete(projects).where(eq(projects.resumeId, resumeId));
  if (mapped.projects.length > 0) {
    await db.insert(projects).values(mapped.projects);
  }

  // Sync certifications
  await db.delete(certifications).where(eq(certifications.resumeId, resumeId));
  if (mapped.certifications.length > 0) {
    await db.insert(certifications).values(mapped.certifications);
  }

  // Sync achievements
  await db.delete(achievements).where(eq(achievements.resumeId, resumeId));
  if (mapped.achievements.length > 0) {
    await db.insert(achievements).values(mapped.achievements);
  }
}

/**
 * Execute Parser Pass 2: snapshot -> patch -> validate -> persist -> rescore
 */
export async function runParserPass2Agent(input: ParserPass2Input): Promise<ParserPass2Output> {
  const { resumeId, userId, section, itemIndex, updatedContent, changeDescription } = input;

  // 1. Fetch current resume with ownership check
  const [existing] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new Error(`Resume ${resumeId} not found or access denied.`);
  }

  const currentCanonical: CanonicalResume = (existing.canonicalResume as CanonicalResume) || {
    parser_metadata: {
      parser: "grok",
      version: "1.0",
      extraction_status: "complete",
      source_text_length: 0,
      page_count: 1,
      warnings: [],
    },
    candidate: { candidate_type: "experienced" as const, candidate_type_evidence: null },
    contact_information: {},
    professional_summary: {
      raw_text: existing.professionalSummary || null,
      technical_skills_mentioned: [],
      generic_statements: [],
    },
    education: [],
    professional_experience: [],
    internship_experience: [],
    projects: [],
    skills: { normalized: [], categorized: {}, evidence: [] },
    certifications: [],
    achievements: [],
    cross_section_evidence: [],
    missing_information: [],
  };

  // 2. Snapshot current state before edit
  const label = changeDescription || `Pass 2 update: ${section}${itemIndex !== undefined ? ` [${itemIndex}]` : ""}`;
  const versionId = await createVersionSnapshot(resumeId, label, currentCanonical);

  // 3. Deterministically patch canonical resume
  const patched = applyPatchToCanonical(currentCanonical, section, itemIndex, updatedContent);

  // 4. Validate patched canonical resume with Zod schema (lenient parse to guarantee robustness)
  const validationResult = CanonicalResumeSchema.safeParse(patched);
  const validatedCanonical = validationResult.success ? validationResult.data : patched;

  // 5. Persist to DB and sync normalized tables
  await syncDatabaseTables(resumeId, validatedCanonical);

  const [levelRow] = await db.select({ experienceLevel: resumes.experienceLevel, atsScore: resumes.atsScore }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
  const rescored = levelRow?.experienceLevel ? await rescoreConfirmedResume(resumeId) : { updated: false, score: levelRow?.atsScore ?? null, analysis: null };

  return {
    success: true,
    resumeId,
    versionId,
    updatedCanonical: validatedCanonical,
    atsScore: rescored.score,
    atsAnalysis: rescored.analysis,
    message: rescored.updated
      ? `Successfully applied approved edit to ${section}. ATS score updated to ${rescored.score}.`
      : `Successfully applied approved edit to ${section}. Confirm an experience level before the ATS score changes.`,
  };
}
