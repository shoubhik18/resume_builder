import { describe, expect, it } from 'vitest';
import {
  BUILDER_LAYOUT_SECTION_ID,
  builderLayoutSection,
  parseBuilderLayoutContent,
  resolveSectionOrder,
  sanitizeSectionOrder,
} from './builder-layout';

describe('builder layout', () => {
  const fallback = ['personal', 'summary', 'experience', 'education', 'projects', 'skills'] as const;

  it('ignores parser-shaped payloads that are not builder-managed', () => {
    expect(parseBuilderLayoutContent(JSON.stringify({ sectionOrder: ['skills', 'summary'] }))).toBeNull();
    expect(resolveSectionOrder(null, [...fallback], [])).toEqual([...fallback]);
  });

  it('round-trips section order, hidden sections, and titles', () => {
    const section = builderLayoutSection({
      sectionOrder: ['personal', 'summary', 'skills', 'experience'],
      hiddenSections: ['references'],
      sectionTitles: { skills: 'Technical Skills' },
    });
    expect(section.id).toBe(BUILDER_LAYOUT_SECTION_ID);
    const parsed = parseBuilderLayoutContent(section.content);
    expect(parsed?.source).toBe('builder');
    expect(resolveSectionOrder(parsed, [...fallback], [])).toEqual([
      'personal',
      'summary',
      'skills',
      'experience',
    ]);
    expect(parsed?.hiddenSections).toEqual(['references']);
    expect(parsed?.sectionTitles.skills).toBe('Technical Skills');
  });

  it('uses detectedOrder when layout JSON is missing or empty', () => {
    expect(
      resolveSectionOrder(null, [...fallback], [], ['personal', 'summary', 'skills', 'experience'])
    ).toEqual(['personal', 'summary', 'skills', 'experience']);
  });

  it('drops the internal layout id and unknown keys, and keeps removed sections removed', () => {
    expect(
      sanitizeSectionOrder(
        ['summary', BUILDER_LAYOUT_SECTION_ID, 'not-a-section', 'skills', 'personal'],
        ['custom-1']
      )
    ).toEqual(['summary', 'skills', 'personal', 'custom-1']);
  });
});
