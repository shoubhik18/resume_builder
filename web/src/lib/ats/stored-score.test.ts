import { describe, expect, it } from 'vitest';
import { formatAtsScoreDisplay, hasStoredAtsScore, mapStoredAtsFields, previousScoreLabel, storedAtsLabel } from './stored-score';

describe('stored ATS score display', () => {
  it('treats a number without confirmed status as pending', () => {
    expect(hasStoredAtsScore({ atsScore: 82 })).toBe(false);
    expect(storedAtsLabel({ atsScore: 82 })).toBe('Confirmation required');
  });

  it('shows only a confirmed numeric score as current', () => {
    const resume = { atsScore: 82, scoreStatus: 'confirmed' as const };
    expect(hasStoredAtsScore(resume)).toBe(true);
    expect(storedAtsLabel(resume)).toBe('82');
  });

  it('formats fractional scores consistently', () => {
    expect(formatAtsScoreDisplay(54.5)).toBe('54.5');
    expect(formatAtsScoreDisplay(78.12)).toBe('78.1');
    expect(formatAtsScoreDisplay(80)).toBe('80');
  });

  it('keeps the previous score on its own label', () => {
    const mapped = mapStoredAtsFields({
      atsScore: null,
      experienceLevel: null,
      atsAnalysis: { previousConfirmedScore: 82, previousExperienceLevel: 'senior' },
    });
    expect(mapped.scoreStatus).toBe('awaiting_confirmation');
    expect(previousScoreLabel(mapped)).toBe('Previous score 82 (senior)');
    expect(storedAtsLabel(mapped)).toBe('Confirmation required');
  });

  it('reports unavailable when the analysis could not be loaded', () => {
    expect(storedAtsLabel(null, true)).toBe('Score unavailable');
  });
});
