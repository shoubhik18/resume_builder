import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/db";
import { achievements, certifications, education, experiences, personalInformation, projects, resumes, skills } from "@/db/schema";

export async function getResumeSnapshot(resumeId: string) {
  const [[resume], [personal], experienceRows, educationRows, skillRows, projectRows, certificationRows, achievementRows] = await Promise.all([
    db.select().from(resumes).where(eq(resumes.id, resumeId)).limit(1),
    db.select().from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1),
    db.select().from(experiences).where(eq(experiences.resumeId, resumeId)),
    db.select().from(education).where(eq(education.resumeId, resumeId)),
    db.select().from(skills).where(eq(skills.resumeId, resumeId)),
    db.select().from(projects).where(eq(projects.resumeId, resumeId)),
    db.select().from(certifications).where(eq(certifications.resumeId, resumeId)),
    db.select().from(achievements).where(eq(achievements.resumeId, resumeId)),
  ]);
  return { resume, personal: personal ?? null, experiences: experienceRows, education: educationRows, skills: skillRows, projects: projectRows, certifications: certificationRows, achievements: achievementRows };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getOwnedResumeId(resumeId: string, userId: string, includeDeleted = false) {
  if (!UUID_REGEX.test(resumeId) || !UUID_REGEX.test(userId)) {
    return null;
  }
  const [resume] = await db
    .select({ id: resumes.id })
    .from(resumes)
    .where(
      includeDeleted
        ? and(eq(resumes.id, resumeId), eq(resumes.userId, userId))
        : and(eq(resumes.id, resumeId), eq(resumes.userId, userId), isNull(resumes.deletedAt))
    )
    .limit(1);
  return resume?.id ?? null;
}