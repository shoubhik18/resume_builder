import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { linkedinResumeOptimizations } from "@/db/schema";
import { getResumeSnapshot, getOwnedResumeId } from "@/services/resume/resume-snapshot";
import { mapSnapshotToLinkedInStructured } from "@/services/linkedin/map-to-linkedin-structured";
import { generateLinkedInOptimizations } from "@/services/linkedin/resume-content/linkedinOptimizerService";
import { optimizeAbout } from "@/services/linkedin/resume-content/aboutOptimizer";

export class LinkedInResumeServiceError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "LinkedInResumeServiceError";
  }
}

async function assertOwnedResume(resumeId: string, userId: string): Promise<void> {
  const owned = await getOwnedResumeId(resumeId, userId);
  if (!owned) {
    throw new LinkedInResumeServiceError(404, "Resume not found.");
  }
}

export async function getResumeLinkedInOptimization(resumeId: string, userId: string) {
  await assertOwnedResume(resumeId, userId);
  const [row] = await db
    .select()
    .from(linkedinResumeOptimizations)
    .where(eq(linkedinResumeOptimizations.resumeId, resumeId))
    .limit(1);

  if (!row) {
    throw new LinkedInResumeServiceError(
      404,
      "No LinkedIn optimization found for this resume. Generate one first."
    );
  }

  return row;
}

export async function createResumeLinkedInOptimization(
  resumeId: string,
  userId: string,
  targetRole?: string
) {
  await assertOwnedResume(resumeId, userId);
  const snapshot = await getResumeSnapshot(resumeId);
  if (!snapshot.resume) {
    throw new LinkedInResumeServiceError(404, "Resume not found.");
  }

  const structured = mapSnapshotToLinkedInStructured(snapshot);
  const effectiveRole =
    targetRole?.trim() ||
    snapshot.resume.targetRole?.trim() ||
    structured.experience[0]?.role ||
    undefined;

  return generateLinkedInOptimizations(resumeId, userId, structured, effectiveRole);
}

export async function regenerateResumeLinkedInAbout(
  resumeId: string,
  userId: string,
  targetRole?: string
) {
  await assertOwnedResume(resumeId, userId);
  const [optRecord] = await db
    .select()
    .from(linkedinResumeOptimizations)
    .where(eq(linkedinResumeOptimizations.resumeId, resumeId))
    .limit(1);

  if (!optRecord) {
    throw new LinkedInResumeServiceError(404, "No existing LinkedIn optimization. Generate full optimization first.");
  }

  const snapshot = await getResumeSnapshot(resumeId);
  const structured = mapSnapshotToLinkedInStructured(snapshot);
  const role = targetRole?.trim() || optRecord.targetRole || undefined;
  const existingAbout = optRecord.about as Record<string, unknown>;

  const newAbout = await optimizeAbout(structured, role, {
    previousConcise: existingAbout?.conciseVariant as string | undefined,
    previousDetailed: existingAbout?.detailedVariant as string | undefined,
  });

  const [updated] = await db
    .update(linkedinResumeOptimizations)
    .set({ about: newAbout, updatedAt: new Date() })
    .where(and(eq(linkedinResumeOptimizations.resumeId, resumeId), eq(linkedinResumeOptimizations.userId, userId)))
    .returning();

  return updated ?? { ...optRecord, about: newAbout };
}