import { describe, expect, it } from 'vitest';
import {
  buildEducationDetailsLine,
  normalizeEducationDetailsLine,
  splitEducationDegreeAndSchool,
} from './shared';

describe('splitEducationDegreeAndSchool', () => {
  it('keeps explicit institution', () => {
    expect(splitEducationDegreeAndSchool('B.Tech CSE', 'IIT Delhi')).toEqual({
      degree: 'B.Tech CSE',
      institution: 'IIT Delhi',
    });
  });

  it('splits legacy combined degree string', () => {
    expect(splitEducationDegreeAndSchool('B.Tech · Anna University', '')).toEqual({
      degree: 'B.Tech',
      institution: 'Anna University',
    });
  });
});

describe('normalizeEducationDetailsLine', () => {
  it('dedupes repeated CGPA label', () => {
    expect(normalizeEducationDetailsLine('CGPA: CGPA: 8.2')).toBe('CGPA: 8.2');
  });
});

describe('buildEducationDetailsLine', () => {
  it('prefixes grade when not labeled', () => {
    expect(buildEducationDetailsLine({ grade: '8.1', honors: '', details: '' })).toBe('CGPA: 8.1');
  });
});