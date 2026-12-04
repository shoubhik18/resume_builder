import { describe, expect, it } from 'vitest';
import type { BuilderResume } from '@/types/resume';
import {
  builderResumeToMockMateImport,
  mapExperienceLevelForMockMate,
  pickDefaultResumeId,
} from './canonicalToMockmateProfile';

const baseResume = (): BuilderResume =>
  ({
    id: 'r1',
    title: 'My CV',
    templateId: 'modern',
    createdAt: 1,
    updatedAt: 2,
    experienceLevel: 'entry',
    theme: {} as BuilderResume['theme'],
    sectionOrder: [],
    hiddenSections: [],
    personal: {
      fullName: 'Alex Dev',
      jobTitle: 'Backend Engineer',
      email: 'alex@example.com',
      phone: '',
      location: 'India',
      website: '',
      linkedin: '',
      github: '',
    },
    summary: 'Built APIs at scale.',
    experience: [
      {
        id: 'e1',
        jobTitle: 'Software Engineer',
        company: 'Acme',
        location: '',
        startDate: 'Jan 2023',
        endDate: 'Present',
        isCurrent: true,
        description: '',
        bullets: ['Shipped payments API'],
      },
    ],
    education: [],
    projects: [
      {
        id: 'p1',
        title: 'Queue Worker',
        role: '',
        link: '',
        startDate: '',
        endDate: '',
        isOngoing: false,
        description: 'Async jobs',
        bullets: [],
        technologies: ['Node.js', 'Redis'],
      },
    ],
    skills: [{ id: 's1', name: 'Backend', skills: ['Node.js', 'PostgreSQL'] }],
    certifications: [],
    languages: [],
    achievements: [],
    interests: '',
    references: [],
  }) as BuilderResume;

describe('mapExperienceLevelForMockMate', () => {
  it('maps gethired levels to mockmate labels', () => {
    expect(mapExperienceLevelForMockMate('fresher')).toBe('Entry');
    expect(mapExperienceLevelForMockMate('entry')).toBe('Junior');
    expect(mapExperienceLevelForMockMate('experienced')).toBe('Intermediate');
    expect(mapExperienceLevelForMockMate('senior')).toBe('Senior');
  });
});

describe('builderResumeToMockMateImport', () => {
  it('flattens skills and builds keywords', () => {
    const payload = builderResumeToMockMateImport(baseResume(), {
      sourceResumeId: 'resume-uuid',
      email: 'alex@example.com',
    });
    expect(payload.experience_level).toBe('Junior');
    expect(payload.skills).toEqual(expect.arrayContaining(['Node.js', 'PostgreSQL']));
    expect(payload.work_experience.keywords.job_titles).toEqual(
      expect.arrayContaining(['Backend Engineer', 'Software Engineer']),
    );
    expect(payload.resume_text).toContain('Alex Dev');
    expect(payload.source_resume_id).toBe('resume-uuid');
  });
});

describe('pickDefaultResumeId', () => {
  it('chooses the most recently updated resume', () => {
    const a = { ...baseResume(), id: 'old', updatedAt: 100 };
    const b = { ...baseResume(), id: 'new', updatedAt: 500 };
    expect(pickDefaultResumeId([a, b])).toBe('new');
  });
});