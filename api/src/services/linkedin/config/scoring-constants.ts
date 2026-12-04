export const SCORING_VERSION = '2.0.0';
export const PROMPT_VERSION = '2.0.0';
export const COACHING_PROMPT_VERSION = '1.0.0';

export const MIN_DATA_COVERAGE_THRESHOLD = 75; // percent

export type ScoreCategory =
  | 'EXCELLENT'
  | 'GOOD'
  | 'AVERAGE'
  | 'NEEDS_IMPROVEMENT'
  | 'POOR'
  | 'PROVISIONAL';

export function getScoreCategory(score: number, dataCoverage: number): ScoreCategory {
  if (dataCoverage < MIN_DATA_COVERAGE_THRESHOLD) {
    return 'PROVISIONAL';
  }
  if (score >= 90) return 'EXCELLENT';
  if (score >= 75) return 'GOOD';
  if (score >= 60) return 'AVERAGE';
  if (score >= 40) return 'NEEDS_IMPROVEMENT';
  return 'POOR';
}
