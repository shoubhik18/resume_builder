import { describe, expect, it } from 'vitest';
import { normalizeExperienceContent } from './experience-content';

describe('normalizeExperienceContent', () => {
  it('clears duplicate description when bullets match', () => {
    const result = normalizeExperienceContent('Built APIs\nLed team', ['Built APIs', 'Led team']);
    expect(result.description).toBe('');
    expect(result.bullets).toHaveLength(2);
  });

  it('does not put a removed description line back onto the bullet list', () => {
    const result = normalizeExperienceContent('Built APIs\nLed team\nRemoved this line', ['Built APIs', 'Led team']);
    expect(result.bullets).toEqual(['Built APIs', 'Led team']);
  });
});