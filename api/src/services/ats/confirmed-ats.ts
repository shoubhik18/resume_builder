import { db } from "@/db";
import { resumes } from "@/db/schema";
import { eq } from "drizzle-orm";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import { getResumeSnapshot } from "@/services/resume/resume-snapshot";
import { ExperienceLevel } from "./four-level-spec";
import { FourLevelScore, scoreConfirmedResume } from "./four-level-scorer";
import { evaluateQualitativeAts } from "./qualitative-ats";
import { canonicalForScoring } from "./scoring-view";
import { scoringSnapshotFromDb, syncCanonicalFromDatabase } from "@/services/resume/canonical-sync";

export async function rescoreConfirmedResume(resumeId: string): Promise<{ updated: boolean; score: number | null; analysis: FourLevelScore | null }> {
  const snapshot = await getResumeSnapshot(resumeId);
  const level = snapshot.resume?.experienceLevel as ExperienceLevel | null | undefined;
  const currentScore = snapshot.resume?.atsScore ?? null;
  if (!snapshot.resume || !level) return { updated: false, score: currentScore, analysis: null };

  const canonical = canonicalForScoring(
    (snapshot.resume.canonicalResume as CanonicalResume) || null,
    scoringSnapshotFromDb(snapshot),
  );
  const qualitative = await evaluateQualitativeAts(canonical, level);
  const scored = scoreConfirmedResume(canonical, level, qualitative);

  await db
    .update(resumes)
    .set({ atsScore: scored.overallScore, atsAnalysis: scored, canonicalResume: canonical })
    .where(eq(resumes.id, resumeId));
  return { updated: true, score: scored.overallScore, analysis: scored };
}

/** Review and ATS both need the canonical blob aligned with section tables — call before leaving the builder. */
export async function flushCanonicalAndRescore(resumeId: string) {
  await syncCanonicalFromDatabase(resumeId);
  return rescoreConfirmedResume(resumeId);
}
