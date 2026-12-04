import { eq } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { CanonicalResume } from "@/services/resume/canonical-resume";
import { canonicalForScoring, type ScoringSnapshot } from "@/services/ats/scoring-view";
import { getResumeSnapshot } from "@/services/resume/resume-snapshot";

const SYNC_DELAY_MS = 1_500;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function scoringSnapshotFromDb(
  snap: Awaited<ReturnType<typeof getResumeSnapshot>>,
): ScoringSnapshot {
  return {
    personal: snap.personal,
    professionalSummary: snap.resume?.professionalSummary ?? null,
    customSections: snap.resume?.customSections ?? undefined,
    experiences: snap.experiences,
    education: snap.education,
    skills: snap.skills,
    projects: snap.projects,
    certifications: snap.certifications,
  };
}

/** Merge section tables into the stored canonical JSON (review wizard reads this blob). */
export async function syncCanonicalFromDatabase(resumeId: string): Promise<CanonicalResume | null> {
  const snap = await getResumeSnapshot(resumeId);
  if (!snap.resume) return null;
  const canonical = canonicalForScoring(
    (snap.resume.canonicalResume as CanonicalResume) || null,
    scoringSnapshotFromDb(snap),
  );
  await db.update(resumes).set({ canonicalResume: canonical, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
  return canonical;
}

/** Coalesce builder autosave bursts into one canonical refresh. */
export function scheduleCanonicalSync(resumeId: string): void {
  const existing = timers.get(resumeId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    timers.delete(resumeId);
    void syncCanonicalFromDatabase(resumeId).catch((err) =>
      console.warn(`[CanonicalSync] resumeId=${resumeId}:`, (err as Error)?.message || err),
    );
  }, SYNC_DELAY_MS);
  timers.set(resumeId, timer);
}

export function resetCanonicalSyncForTests(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
}