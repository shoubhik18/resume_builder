import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  achievements,
  certifications,
  education,
  experiences,
  projects,
  resumes,
  skills,
} from "@/db/schema";
import { env } from "@/config/env";
import { canonicalExperienceCounts, type SectionCounts } from "@/services/resume/data-guard";

export async function snapshotCounts(resumeId: string): Promise<SectionCounts> {
  const [resumeRows, expCount, eduCount, projCount, skillCount, certCount, achCount] = await Promise.all([
    db.select({ canonicalResume: resumes.canonicalResume }).from(resumes).where(eq(resumes.id, resumeId)).limit(1),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(experiences)
      .where(eq(experiences.resumeId, resumeId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(education)
      .where(eq(education.resumeId, resumeId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(projects)
      .where(eq(projects.resumeId, resumeId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(skills)
      .where(eq(skills.resumeId, resumeId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(certifications)
      .where(eq(certifications.resumeId, resumeId)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(achievements)
      .where(eq(achievements.resumeId, resumeId)),
  ]);

  const canonical = resumeRows[0]?.canonicalResume;
  const { canonProfessional, canonInternship } = canonicalExperienceCounts(canonical as never);

  return {
    experienceRows: expCount[0]?.count ?? 0,
    canonProfessional,
    canonInternship,
    education: eduCount[0]?.count ?? 0,
    projects: projCount[0]?.count ?? 0,
    skills: skillCount[0]?.count ?? 0,
    certifications: certCount[0]?.count ?? 0,
    achievements: achCount[0]?.count ?? 0,
  };
}

export async function traced<T>(step: string, resumeId: string, fn: () => Promise<T>): Promise<T> {
  if (env.resumeDataGuard === "off") return fn();
  const before = await snapshotCounts(resumeId);
  const result = await fn();
  const after = await snapshotCounts(resumeId);
  const payload = JSON.stringify({ before, after });
  if (before.experienceRows !== after.experienceRows || before.canonProfessional !== after.canonProfessional) {
    console.log(`[data-trace] ${step} resume=${resumeId} ${payload}`);
  }
  return result;
}