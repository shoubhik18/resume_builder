export type StoredExperienceLevel = 'fresher' | 'entry' | 'experienced' | 'senior';

export interface StoredAtsFields {
  atsScore?: number | null;
  experienceLevel?: StoredExperienceLevel | null;
  recommendedExperienceLevel?: StoredExperienceLevel | null;
  recommendedExperienceYears?: number | null;
  scoreStatus?: 'awaiting_confirmation' | 'confirmed' | null;
  aiEvaluation?: 'available' | 'unavailable' | null;
  previousConfirmedScore?: number | null;
  previousExperienceLevel?: StoredExperienceLevel | null;
}

/** One display format everywhere (resume list, dashboard, ATS hero). */
export function formatAtsScoreDisplay(score: number): string {
  if (!Number.isFinite(score)) return '—';
  const rounded = Math.round(score * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function storedAtsLabel(resume: StoredAtsFields | null | undefined, unavailable = false): string {
  if (unavailable) return 'Score unavailable';
  if (!hasStoredAtsScore(resume)) return 'Confirmation required';
  return formatAtsScoreDisplay(resume.atsScore);
}

export function hasStoredAtsScore(resume: StoredAtsFields | null | undefined): resume is StoredAtsFields & { atsScore: number } {
  return Boolean(resume) && resume?.scoreStatus === 'confirmed' && typeof resume.atsScore === 'number';
}

const LEVELS: StoredExperienceLevel[] = ['fresher', 'entry', 'experienced', 'senior'];

function asLevel(value: unknown): StoredExperienceLevel | null {
  return LEVELS.includes(value as StoredExperienceLevel) ? (value as StoredExperienceLevel) : null;
}

export function previousScoreLabel(resume: StoredAtsFields | null | undefined): string | null {
  if (!resume || hasStoredAtsScore(resume) || typeof resume.previousConfirmedScore !== 'number') return null;
  const level = resume.previousExperienceLevel ? ` (${resume.previousExperienceLevel})` : '';
  return `Previous score ${resume.previousConfirmedScore}${level}`;
}

export function mapStoredAtsFields(row: {
  atsScore?: number | null;
  experienceLevel?: string | null;
  recommendedExperienceLevel?: string | null;
  recommendedExperienceYears?: number | null;
  atsAnalysis?: {
    aiEvaluation?: 'available' | 'unavailable' | null;
    recommendedExperienceLevel?: string | null;
    recommendedExperienceYears?: number | null;
    previousConfirmedScore?: number | null;
    previousExperienceLevel?: string | null;
  } | null;
} | null | undefined): StoredAtsFields {
  const awaiting = typeof row?.atsScore !== 'number' || !row?.experienceLevel;
  const analysis = row?.atsAnalysis;
  return {
    atsScore: row?.atsScore ?? null,
    experienceLevel: asLevel(row?.experienceLevel),
    recommendedExperienceLevel: asLevel(row?.recommendedExperienceLevel) || asLevel(analysis?.recommendedExperienceLevel),
    recommendedExperienceYears: row?.recommendedExperienceYears ?? analysis?.recommendedExperienceYears ?? null,
    scoreStatus: awaiting ? 'awaiting_confirmation' : 'confirmed',
    aiEvaluation: analysis?.aiEvaluation ?? null,
    previousConfirmedScore: awaiting && typeof analysis?.previousConfirmedScore === 'number' ? analysis.previousConfirmedScore : null,
    previousExperienceLevel: awaiting ? asLevel(analysis?.previousExperienceLevel) : null,
  };
}
