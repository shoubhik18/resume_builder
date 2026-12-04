import type { BuilderResume } from '@/types/resume';

import { apiGetStoredAnalysis, isServerResumeId } from '@/lib/api';

import type { StoredExperienceLevel } from './stored-score';

const CACHE_MS = 30_000;
const cache = new Map<string, { score: number; at: number }>();

/** Same score source as GET /resumes/:id/analysis (authoritative DB column). */
export async function fetchOfficialAtsScore(resumeId: string, force = false): Promise<number | null> {
  if (!isServerResumeId(resumeId)) return null;
  const hit = cache.get(resumeId);
  if (!force && hit && Date.now() - hit.at < CACHE_MS) return hit.score;

  const stored = await apiGetStoredAnalysis(resumeId);
  if (stored.scoreStatus === 'confirmed' && typeof stored.score === 'number') {
    cache.set(resumeId, { score: stored.score, at: Date.now() });
    return stored.score;
  }
  return null;
}

export function invalidateOfficialAtsScore(resumeId?: string): void {
  if (resumeId) cache.delete(resumeId);
  else cache.clear();
}

export function applyOfficialAtsScore(resume: BuilderResume, score: number | null): BuilderResume {
  if (score == null || !Number.isFinite(score)) return resume;
  return {
    ...resume,
    atsScore: score,
    scoreStatus: 'confirmed',
    experienceLevel: (resume.experienceLevel ?? undefined) as StoredExperienceLevel | undefined,
  };
}

/** Align list/summary rows with the analysis endpoint so every screen shows one number. */
export async function hydrateResumesAtsScores(resumes: BuilderResume[]): Promise<BuilderResume[]> {
  const ids = resumes.filter((r) => isServerResumeId(r.id)).map((r) => r.id);
  if (ids.length === 0) return resumes;

  const pairs = await Promise.all(
    ids.map(async (id) => {
      const score = await fetchOfficialAtsScore(id, true);
      return [id, score] as const;
    }),
  );
  const byId = new Map(pairs);

  return resumes.map((r) => {
    const score = byId.get(r.id) ?? null;
    if (score != null) return applyOfficialAtsScore(r, score);
    return r;
  });
}
