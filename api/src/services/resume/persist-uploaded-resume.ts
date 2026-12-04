import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";
import { db } from "@/db";
import {
  achievements,
  certifications,
  education,
  experiences,
  personalInformation,
  projects,
  resumeParseIssues,
  resumeUploads,
  resumeVersions,
  resumes,
  skills,
} from "@/db/schema";
import { awaitingConfirmation } from "@/services/ats/four-level-scorer";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import type { ParseIssue, ParsedResumeV2 } from "@/services/parsing/v2";
import { DatabaseMappedResume, mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";
import { ReviewedResumeForm } from "@/services/resume/apply-reviewed-resume";
import { saveReviewedCanonical } from "@/services/resume/review-save";
import { commitAfterObjectUpload } from "@/services/storage/resume-file-storage";

type ResumeWriter = Pick<typeof db, "insert" | "delete">;

export async function replaceMappedResumeChildren(tx: ResumeWriter, resumeId: string, mapped: DatabaseMappedResume) {
  await tx.delete(skills).where(eq(skills.resumeId, resumeId));
  await tx.delete(experiences).where(eq(experiences.resumeId, resumeId));
  await tx.delete(education).where(eq(education.resumeId, resumeId));
  await tx.delete(projects).where(eq(projects.resumeId, resumeId));
  await tx.delete(certifications).where(eq(certifications.resumeId, resumeId));
  await tx.delete(achievements).where(eq(achievements.resumeId, resumeId));
  await insertMappedResumeChildren(tx, mapped);
}

export async function insertMappedResumeChildren(tx: ResumeWriter, mapped: DatabaseMappedResume) {
  const personal = mapped.personal;
  if (Object.values(personal).some((value) => value !== null && value !== personal.resumeId)) {
    await tx
      .insert(personalInformation)
      .values({ ...personal, updatedAt: new Date() })
      .onConflictDoUpdate({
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

function clip(value: string, max: number, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, max);
}

export async function persistParsedResumeUpload(input: {
  userId: string;
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  resumeName: string;
  targetRole: string | null;
  canonical: CanonicalResume;
  extractedText: string;
  v2?: {
    result: ParsedResumeV2;
    issues: ParseIssue[];
  } | null;
}) {
  const resumeId = randomUUID();
  const uploadId = randomUUID();
  const mapped = mapCanonicalResumeToDatabaseRows(input.canonical, resumeId);
  const extractionStatus = input.canonical.parser_metadata?.extraction_status;
  const uploadStatus =
    extractionStatus === "empty"
      ? "failed"
      : extractionStatus === "suspiciously_short"
        ? "low_confidence"
        : "complete";

  const pending = awaitingConfirmation(input.canonical);
  const saved = await commitAfterObjectUpload({
    userId: input.userId,
    resumeId,
    uploadId,
    body: input.buffer,
    commit: ({ bucket, key }) =>
      db.transaction(async (tx) => {
        const [resume] = await tx
          .insert(resumes)
          .values({
            id: resumeId,
            userId: input.userId,
            name: clip(input.resumeName, 255, "Uploaded Resume"),
            targetRole: input.targetRole ? input.targetRole.slice(0, 255) : mapped.resumeUpdate.targetRole,
            template: "classic",
            professionalSummary: mapped.resumeUpdate.professionalSummary,
            atsScore: null,
            experienceLevel: null,
            recommendedExperienceLevel: pending.recommendedExperienceLevel,
            recommendedExperienceYears: pending.recommendedExperienceYears,
            atsAnalysis: pending,
            canonicalResume: input.canonical,
            customSections: mapped.resumeUpdate.customSections || [],
            unmatchedText: mapped.resumeUpdate.unmatchedText || [],
            detectedOrder: mapped.resumeUpdate.detectedOrder || [],
          })
          .returning();

        await tx.insert(resumeUploads).values({
          id: uploadId,
          resumeId,
          originalName: clip(input.originalName, 255, "resume.pdf"),
          storedPath: key,
          mimeType: clip(input.mimeType, 100, "application/pdf"),
          fileSize: input.buffer.length,
          status: uploadStatus,
          extractedText: input.extractedText,
          extractedLines: input.v2?.result.sourceLines ?? null,
          parseResult: input.v2?.result ?? null,
          parserVersion: input.v2?.result.meta.parserVersion ?? null,
          fileData: null,
          storageProvider: "s3",
          s3Bucket: bucket,
          s3Key: key,
        });

        await insertMappedResumeChildren(tx, mapped);
        if (input.v2?.issues.length) {
          await tx.insert(resumeParseIssues).values(
            input.v2.issues.map((issue) => ({
              resumeId,
              issueType: issue.type,
              severity: issue.severity,
              message: issue.message,
              lineIds: issue.lineIds,
              resolved: false,
            })),
          );
        }
        return { resume, analysis: null };
      }),
  });

  await db
    .insert(resumeVersions)
    .values({
      resumeId,
      label: "Initial Upload (Version 1)",
      snapshot: JSON.stringify(input.canonical),
    })
    .catch(() => {
      console.warn("[Upload] Could not create initial snapshot.");
    });

  return saved;
}

export async function persistReviewedCanonical(resumeId: string, review: ReviewedResumeForm) {
  return saveReviewedCanonical(db, resumeId, review);
}
