import React from 'react';
import { pdf } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import type { BuilderResume } from '@/types/resume';
import { ensurePdfFontsRegistered } from '../fonts';
import { ResumePdfDocument } from './index';

function fixture(templateId: string): BuilderResume {
  return {
    id: 'test',
    title: 'Test Resume',
    templateId,
    createdAt: 0,
    updatedAt: 0,
    theme: {
      fontFamily: 'Helvetica',
      fontSize: 11,
      lineHeight: 1.4,
      primaryColor: '#0284C7',
      sectionSpacing: 12,
      margin: 36,
      sidebarWidth: 34,
    },
    sectionOrder: [
      'personal',
      'summary',
      'experience',
      'education',
      'skills',
      'projects',
    ],
    hiddenSections: [],
    personal: {
      fullName: 'Ada Lovelace',
      jobTitle: 'Software Engineer',
      email: 'ada@example.com',
      phone: '+1-555-0100',
      location: 'London',
      website: '',
      linkedin: 'https://linkedin.com/in/ada',
      github: 'https://github.com/ada',
    },
    summary: 'Engineer with experience building reliable systems and tools.',
    experience: [
      {
        id: 'e1',
        jobTitle: 'Software Engineer',
        company: 'Analytical Engines',
        location: 'London',
        startDate: 'Jan 2020',
        endDate: 'Present',
        isCurrent: true,
        description: '',
        bullets: ['Built computation engines used across research labs.'],
      },
    ],
    education: [
      {
        id: 'ed1',
        institution: 'University of London',
        degree: 'BSc',
        fieldOfStudy: 'Mathematics',
        startDate: '2016',
        endDate: '2019',
        isCurrent: false,
        details: '',
      },
    ],
    projects: [
      {
        id: 'p1',
        title: 'Note Engine',
        role: 'Lead',
        link: '',
        startDate: '2021',
        endDate: '2022',
        isOngoing: false,
        description: '',
        bullets: ['Designed a note-taking workflow for analysts.'],
        technologies: ['TypeScript', 'React'],
      },
    ],
    skills: [
      {
        id: 's1',
        name: 'Languages',
        skills: ['TypeScript', 'Python', 'SQL'],
      },
    ],
    certifications: [],
    languages: [],
    achievements: [],
    interests: '',
    references: [],
    customSections: [],
  };
}

async function pdfBytes(templateId: string): Promise<Uint8Array> {
  ensurePdfFontsRegistered();
  const resume = fixture(templateId);
  const element = React.createElement(ResumePdfDocument, { resume }) as React.ReactElement;
  const blob = await pdf(element as any).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

function fingerprint(bytes: Uint8Array): string {
  const text = new TextDecoder('latin1').decode(bytes);
  // Structural markers that differ across families
  return [
    bytes.length,
    (text.match(/\/Type\s*\/Page[^s]/g) || []).length,
    /0F172A|\#0F172A|rgb/i.test(text) ? 1 : 0,
    text.includes('react-pdf') ? 1 : 0,
    // stream length sum as rough layout hash
    [...text.matchAll(/\/Length\s+(\d+)/g)].reduce((a, m) => a + Number(m[1] || 0), 0),
  ].join(':');
}

describe('distinct PDF template families', () => {
  const ids = [
    'ms-word',
    'google-docs-spearmint',
    'novoresume',
    'rezi-compact',
    'myperfectresume-timeline',
    'adobe-express',
    'venngage',
    'resume-genius',
    'visme',
    'flowcv',
  ];

  it('produces clearly different PDF payloads across gallery families', async () => {
    const fps = new Map<string, string>();
    for (const id of ids) {
      const bytes = await pdfBytes(id);
      expect(bytes.byteLength).toBeGreaterThan(800);
      fps.set(id, fingerprint(bytes));
    }

    const unique = new Set(fps.values());
    // Expect most of the 10 gallery picks to hash differently (allow 1 collision)
    expect(unique.size).toBeGreaterThanOrEqual(8);

    // Spot-check known structural differences by size bands
    const size = (id: string) => Number(fps.get(id)!.split(':')[0]);
    expect(size('adobe-express')).not.toBe(size('ms-word'));
    expect(size('venngage')).not.toBe(size('ms-word'));
    expect(size('visme')).not.toBe(size('ms-word'));
    expect(size('resume-genius')).not.toBe(size('adobe-express'));
    expect(size('flowcv')).not.toBe(size('rezi-compact'));
    expect(size('novoresume')).not.toBe(size('rezi-compact'));
  }, 60_000);
});
