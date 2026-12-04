import { describe, expect, it } from 'vitest';
import type { BuilderResume } from '@/types/resume';
import { applyRewrite, buildRewriteRequest, rewritableIssues } from './ats-rewrites';

function resume(): BuilderResume {
  return {
    id: 'r1',
    title: 'Resume',
    templateId: 't',
    createdAt: 0,
    updatedAt: 0,
    theme: {} as BuilderResume['theme'],
    sectionOrder: [],
    hiddenSections: [],
    personal: { fullName: 'Asha Rao', jobTitle: 'Full Stack Developer', email: '', phone: '', location: '', website: '', linkedin: '', github: '' },
    summary: 'I am a developer.',
    experience: [
      { id: 'e1', jobTitle: 'Junior Software Engineer (Full-Time) / Trainee Intern', company: 'AIdeas', location: '', startDate: 'Mar 2026', endDate: 'Present', isCurrent: true, employmentType: 'Full-time', description: 'Product team for the HRMS.', bullets: ['• Worked on APIs', 'Handled 3 releases'] },
      { id: 'e2', jobTitle: 'Web Intern', company: 'Nova', location: '', startDate: '', endDate: '', isCurrent: false, employmentType: 'Internship', description: 'Made landing pages\nFixed bugs', bullets: [] },
    ],
    education: [],
    projects: [
      { id: 'p1', title: 'CRM', role: '', link: '', startDate: '', endDate: '', isOngoing: false, description: 'Made a CRM', bullets: [''], technologies: ['Next.js'] },
    ],
    skills: [{ id: 's1', name: 'Frontend', skills: ['React', 'Next.js'] }],
    certifications: [],
    languages: [],
    achievements: [],
    interests: '',
    references: [],
  };
}

describe('ATS rewrite helpers', () => {
  it('keeps only gaps that better wording can close', () => {
    const issues = [
      { code: 'work.action_verbs', section: 'work', recommendation: 'Use action verbs.' },
      { code: 'work.dates', section: 'work', recommendation: 'Add dates.' },
      { code: 'projects.result', section: 'projects', recommendation: 'Add results.' },
    ];
    expect(rewritableIssues('experience', issues).map((i) => i.code)).toEqual(['work.action_verbs']);
  });

  it('sends the jobs shown in the section, with bullets or the description as lines', () => {
    const work = buildRewriteRequest(resume(), 'experience', []);
    expect(work.items).toEqual([
      { id: 'e1', label: 'Junior Software Engineer (Full-Time) / Trainee Intern at AIdeas (Mar 2026 - Present)', lines: ['Worked on APIs', 'Handled 3 releases'] },
    ]);
    const interns = buildRewriteRequest(resume(), 'internships', []);
    expect(interns.items[0]).toMatchObject({ id: 'e2', lines: ['Made landing pages', 'Fixed bugs'] });
    expect(work.skills).toEqual(['React', 'Next.js']);
    expect(work.targetRole).toBe('Full Stack Developer');
  });

  it('replaces bullets and keeps a narrative description that sat beside them', () => {
    const next = applyRewrite(resume(), 'experience', { id: 'e1', original: ['Worked on APIs', 'Handled 3 releases'], suggested: ['Built REST APIs', 'Delivered 3 releases'], rationale: '' });
    expect(next?.experience[0]).toMatchObject({ bullets: ['Built REST APIs', 'Delivered 3 releases'], description: 'Product team for the HRMS.' });
  });

  it('moves description-only content into bullets on replace', () => {
    const next = applyRewrite(resume(), 'internships', { id: 'e2', original: ['Made landing pages', 'Fixed bugs'], suggested: ['Built landing pages', 'Fixed UI bugs'], rationale: '' });
    expect(next?.experience[1]).toMatchObject({ bullets: ['Built landing pages', 'Fixed UI bugs'], description: '' });
    const project = applyRewrite(resume(), 'projects', { id: 'p1', original: ['Made a CRM'], suggested: ['Built a CRM in Next.js', 'Designed contacts'], rationale: '' });
    expect(project?.projects[0]).toMatchObject({ bullets: ['Built a CRM in Next.js', 'Designed contacts'], description: '' });
  });

  it('refuses a stale rewrite after the user edited the text', () => {
    const edited = { ...resume(), summary: 'I build web apps.' };
    expect(applyRewrite(edited, 'summary', { id: 'summary', original: ['I am a developer.'], suggested: ['Full Stack Developer skilled in React.'], rationale: '' })).toBeNull();
    expect(applyRewrite(resume(), 'summary', { id: 'summary', original: ['I am a developer.'], suggested: ['Full Stack Developer skilled in React.'], rationale: '' })?.summary)
      .toBe('Full Stack Developer skilled in React.');
  });
});
