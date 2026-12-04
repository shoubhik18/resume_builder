import { eq } from "drizzle-orm";

import {
  achievements,
  certifications,
  education,
  experiences,
  personalInformation,
  projects,
  resumeVersions,
  resumes,
  skills,
} from "@/db/schema";
import { awaitingConfirmation } from "@/services/ats/four-level-scorer";
import { shouldArchiveBeforeReparse } from "@/services/ats/reparse-score";
import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { DatabaseMappedResume, mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";
import { prepareReviewedCanonical, ReviewedResumeForm } from "@/services/resume/apply-reviewed-resume";
import { DataLossError, shrunkSections } from "@/services/resume/data-guard";
import { snapshotCounts } from "@/services/resume/data-trace";
import { env } from "@/config/env";

export type ReviewSnapshot = {
  resume: Record<string, any>;
  personal: Record<string, any> | null;
  experiences: any[];
  education: any[];
  skills: any[];
  projects: any[];
  certifications: any[];
  achievements: any[];
};

export type ReviewSaveSuccess = {
  ok: true;
  changed: boolean;
  canonical: CanonicalResume;
  score: number | null;
  scoreStatus: "confirmed" | "awaiting_confirmation";
  experienceLevel: string | null;
  previousConfirmedScore: number | null;
};

export type ReviewSaveFailure = {
  ok: false;
  status: number;
  error: string;
  score: null;
  scoreStatus: "awaiting_confirmation";
};

export async function readReviewSnapshot(database: any, resumeId: string): Promise<ReviewSnapshot | null> {
  const [resumeRows, personalRows, experienceRows, educationRows, skillRows, projectRows, certificationRows, achievementRows] = await Promise.all([
    database.select().from(resumes).where(eq(resumes.id, resumeId)).limit(1),
    database.select().from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1),
    database.select().from(experiences).where(eq(experiences.resumeId, resumeId)),
    database.select().from(education).where(eq(education.resumeId, resumeId)),
    database.select().from(skills).where(eq(skills.resumeId, resumeId)),
    database.select().from(projects).where(eq(projects.resumeId, resumeId)),
    database.select().from(certifications).where(eq(certifications.resumeId, resumeId)),
    database.select().from(achievements).where(eq(achievements.resumeId, resumeId)),
  ]);
  const resume = resumeRows[0];
  if (!resume) return null;
  return {
    resume,
    personal: personalRows[0] ?? null,
    experiences: experienceRows,
    education: educationRows,
    skills: skillRows,
    projects: projectRows,
    certifications: certificationRows,
    achievements: achievementRows,
  };
}

function sameCanonical(stored: unknown, prepared: CanonicalResume): boolean {
  const left = CanonicalResumeSchema.safeParse(stored ?? {});
  const right = CanonicalResumeSchema.safeParse(prepared);
  if (!left.success || !right.success) return false;
  return JSON.stringify(left.data) === JSON.stringify(right.data);
}

function scoreStatusFor(score: unknown, level: unknown): "confirmed" | "awaiting_confirmation" {
  return typeof score === "number" && typeof level === "string" && level.length > 0 ? "confirmed" : "awaiting_confirmation";
}

async function replaceReviewedChildren(tx: any, resumeId: string, mapped: DatabaseMappedResume) {
  await tx.delete(skills).where(eq(skills.resumeId, resumeId));
  await tx.delete(experiences).where(eq(experiences.resumeId, resumeId));
  await tx.delete(education).where(eq(education.resumeId, resumeId));
  await tx.delete(projects).where(eq(projects.resumeId, resumeId));
  await tx.delete(certifications).where(eq(certifications.resumeId, resumeId));
  await tx.delete(achievements).where(eq(achievements.resumeId, resumeId));

  const personal = mapped.personal;
  if (Object.values(personal).some((value) => value !== null && value !== personal.resumeId)) {
    await tx.insert(personalInformation).values({ ...personal, updatedAt: new Date() }).onConflictDoUpdate({
      target: personalInformation.resumeId,
      set: { ...personal, updatedAt: new Date() },
    });
  }
  if (mapped.skills.length > 0) await tx.insert(skills).values(mapped.skills);
  if (mapped.experiences.length > 0) await tx.insert(experiences).values(mapped.experiences);
  if (mapped.education.length > 0) await tx.insert(education).values(mapped.education);
  if (mapped.projects.length > 0) await tx.insert(projects).values(mapped.projects);
  if (mapped.certifications.length > 0) await tx.insert(certifications).values(mapped.certifications);
  if (mapped.achievements.length > 0) await tx.insert(achievements).values(mapped.achievements);
}

export async function saveReviewedCanonical(
  database: any,
  resumeId: string,
  review: ReviewedResumeForm,
): Promise<ReviewSaveSuccess | ReviewSaveFailure> {
  const existing = await readReviewSnapshot(database, resumeId);
  if (!existing) return { ok: false, status: 404, error: "NOT_FOUND", score: null, scoreStatus: "awaiting_confirmation" };

  const prepared = prepareReviewedCanonical(existing.resume.canonicalResume, review);
  if (!prepared.ok) return { ok: false, status: 400, error: prepared.error, score: null, scoreStatus: "awaiting_confirmation" };

  const changed = !sameCanonical(existing.resume.canonicalResume, prepared.canonical);
  const mapped = mapCanonicalResumeToDatabaseRows(prepared.canonical, resumeId);
  const previousScore = typeof existing.resume.atsScore === "number" ? existing.resume.atsScore : null;

  if (
    env.resumeDataGuard === "enforce" &&
    mapped.experiences.length < existing.experiences.length
  ) {
    return { ok: false, status: 409, error: "DATA_LOSS_BLOCKED", score: null, scoreStatus: "awaiting_confirmation" };
  }

  const countsBefore = env.resumeDataGuard !== "off" ? await snapshotCounts(resumeId) : null;

  try {
    await database.transaction(async (tx: any) => {
      let previousVersionId: string | null = null;
      if (changed && shouldArchiveBeforeReparse(existing as any)) {
        const inserted = await tx.insert(resumeVersions).values({
          resumeId,
          label: "Before review save",
          snapshot: JSON.stringify(existing),
        }).returning();
        previousVersionId = inserted[0]?.id ?? null;
      }

      const pending = awaitingConfirmation(prepared.canonical);
      await tx.update(resumes).set({
        canonicalResume: prepared.canonical,
        professionalSummary: prepared.canonical.professional_summary?.raw_text ?? null,
        updatedAt: new Date(),
        ...(changed
          ? {
              atsScore: null,
              experienceLevel: null,
              experienceLevelConfirmedAt: null,
              recommendedExperienceLevel: pending.recommendedExperienceLevel,
              recommendedExperienceYears: pending.recommendedExperienceYears,
              atsAnalysis: {
                ...pending,
                previousConfirmedScore: previousScore,
                previousExperienceLevel: existing.resume.experienceLevel ?? null,
                previousVersionId,
              },
            }
          : {}),
      }).where(eq(resumes.id, resumeId));
      await replaceReviewedChildren(tx, resumeId, mapped);
    });
    if (countsBefore && env.resumeDataGuard !== "off") {
      const after = await snapshotCounts(resumeId);
      const lost = shrunkSections(countsBefore, after);
      if (lost.length) {
        console.error("[data-guard] review-save", { resumeId, lost });
        if (env.resumeDataGuard === "enforce") throw new DataLossError(lost);
      }
    }
  } catch (error) {
    if (error instanceof DataLossError) {
      return { ok: false, status: 409, error: "DATA_LOSS_BLOCKED", score: null, scoreStatus: "awaiting_confirmation" };
    }
    return { ok: false, status: 500, error: "SAVE_FAILED", score: null, scoreStatus: "awaiting_confirmation" };
  }

  const fresh = await readReviewSnapshot(database, resumeId);
  const score = typeof fresh?.resume.atsScore === "number" ? fresh.resume.atsScore : null;
  const experienceLevel = typeof fresh?.resume.experienceLevel === "string" ? fresh.resume.experienceLevel : null;
  return {
    ok: true,
    changed,
    canonical: prepared.canonical,
    score,
    scoreStatus: scoreStatusFor(score, experienceLevel),
    experienceLevel,
    previousConfirmedScore: changed ? previousScore : null,
  };
}

export async function confirmReviewedExperienceLevel(
  database: any,
  resumeId: string,
  experienceLevel: string,
  review: ReviewedResumeForm,
  scoreResume: (snapshot: ReviewSnapshot) => Promise<{ overallScore: number; aiEvaluation?: string }>,
): Promise<(ReviewSaveSuccess & { analysis?: { overallScore: number; aiEvaluation?: string } }) | ReviewSaveFailure> {
  const saved = await saveReviewedCanonical(database, resumeId, review);
  if (!saved.ok) return saved;

  let scored: { overallScore: number; aiEvaluation?: string };
  try {
    const snapshot = await readReviewSnapshot(database, resumeId);
    if (!snapshot) throw new Error("NOT_FOUND");
    scored = await scoreResume(snapshot);
    if (typeof scored?.overallScore !== "number") throw new Error("SCORE_FAILED");
  } catch {
    return { ok: false, status: 503, error: "SCORE_FAILED", score: null, scoreStatus: "awaiting_confirmation" };
  }

  try {
    await database.transaction(async (tx: any) => {
      await tx.update(resumes).set({
        experienceLevel,
        experienceLevelConfirmedAt: new Date(),
        atsScore: scored.overallScore,
        atsAnalysis: scored,
        updatedAt: new Date(),
      }).where(eq(resumes.id, resumeId));
    });
  } catch {
    return { ok: false, status: 500, error: "SAVE_FAILED", score: null, scoreStatus: "awaiting_confirmation" };
  }

  return {
    ok: true,
    changed: saved.changed,
    canonical: saved.canonical,
    score: scored.overallScore,
    scoreStatus: "confirmed",
    experienceLevel,
    previousConfirmedScore: null,
    analysis: scored,
  };
}
