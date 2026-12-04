import { describe, expect, it } from 'vitest';
import {
  dedupeDescriptionBullets,
  formatResumeDate,
  normalizeExtractionSkillCategory,
  skillGroupsFromRows,
  sortExperienceNewestFirst,
} from './skill-categories';
import { mapBackendCanonicalToFrontend } from '@/lib/api/api.service';

describe('skill category helpers', () => {
  it('normalizes labels used by builder save/reload', () => {
    expect(normalizeExtractionSkillCategory('Developer Tools')).toBe('tools');
    expect(normalizeExtractionSkillCategory('Frontend Technologies')).toBe('frontend');
    expect(normalizeExtractionSkillCategory('Backend & APIs')).toBe('backend');
  });

  it('groups flat skill rows into labeled buckets without collapsing into tools', () => {
    const groups = skillGroupsFromRows([
      { name: 'React', category: 'frontend' },
      { name: 'Java', category: 'backend' },
      { name: 'PostgreSQL', category: 'database' },
      { name: 'Git', category: 'tools' },
      { name: 'Communication', category: 'softSkills' },
    ]);
    expect(groups.find((g) => g.name === 'Frontend Technologies')?.skills).toContain('React');
    expect(groups.find((g) => g.name === 'Backend & APIs')?.skills).toContain('Java');
    expect(groups.find((g) => g.name === 'Developer Tools')?.skills).toEqual(['Git']);
    expect(groups.find((g) => g.name === 'Leadership & Soft Skills')?.skills).toContain('Communication');
  });

  it('sorts ongoing roles before completed ones', () => {
    const sorted = sortExperienceNewestFirst([
      { company: 'A', startDate: 'Jan 2022', endDate: 'May 2023', isCurrent: false },
      { company: 'B', startDate: 'Jun 2023', endDate: 'Present', isCurrent: true },
      { company: 'C', startDate: 'Jan 2024', endDate: 'Dec 2024', isCurrent: false },
    ]);
    expect(sorted.map((item) => item.company)).toEqual(['B', 'C', 'A']);
  });

  it('formats ISO timestamps as readable month/year dates', () => {
    expect(formatResumeDate('2024-06-15T00:00:00.000Z')).toMatch(/Jun 2024/);
    expect(formatResumeDate('Present')).toBe('Present');
  });

  it('removes duplicate description when bullets already capture it', () => {
    const result = dedupeDescriptionBullets('Built the portal.\nLed the team.', [
      'Built the portal.',
      'Led the team.',
    ]);
    expect(result.description).toBe('');
    expect(result.bullets).toHaveLength(2);
  });

  it('keeps skill categories through the frontend canonical mapper', () => {
    const mapped = mapBackendCanonicalToFrontend({
      skills: {
        categorized: {
          frontend: ['HTML', 'React'],
          backend: ['Node.js'],
          database: ['PostgreSQL'],
          tools: ['Git'],
          softSkills: ['Communication'],
        },
      },
      professional_experience: [],
      internship_experience: [],
      projects: [],
    });
    expect(mapped.skills.frontend).toEqual(expect.arrayContaining(['HTML', 'React']));
    expect(mapped.skills.backend).toContain('Node.js');
    expect(mapped.skills.tools).toEqual(['Git']);
    expect(mapped.skills.tools).not.toContain('React');
  });
});
