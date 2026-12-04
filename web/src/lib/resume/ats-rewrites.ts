import type { BuilderResume } from '@/types/resume';
import type { AtsRewrite, AtsRewriteRequest, AtsRewriteSection } from '@/lib/api/api.service';
import { isInternshipEntry } from './internship';

type Issue = { code?: string; section?: string; recommendation?: string; description?: string; title?: string };

const BULLET_PREFIX = /^[\s•●▪◦\-*–—\u2022\u25E6\u25AA\u2023\u2043\u2219]+/;

// ATS checks that better wording can fix. Missing dates, links, or names need the user, not a rewrite.
const REWRITABLE_CHECK = /\.(word_count|target_role|key_skills|background|achievement|no_filler|action_verbs|results?|bullets|name_bullets|leadership)$/;

const ISSUE_SECTION: Record<AtsRewriteSection, string> = {
  summary: 'summary',
  experience: 'work',
  internships: 'internship',
  projects: 'projects',
};

export function rewriteSectionFor(section: string): AtsRewriteSection | null {
  return section === 'summary' || section === 'experience' || section === 'internships' || section === 'projects' ? section : null;
}

/** ATS gaps in this section that a rewrite can close. */
export function rewritableIssues(section: AtsRewriteSection, issues: Issue[]): Issue[] {
  return issues.filter((issue) => {
    if (String(issue.section || '').toLowerCase() !== ISSUE_SECTION[section]) return false;
    return !issue.code || REWRITABLE_CHECK.test(issue.code);
  });
}

const cleanLine = (s: string) => s.replace(BULLET_PREFIX, '').replace(/\s+/g, ' ').trim();

function itemLines(bullets: string[] | undefined, description: string | undefined): string[] {
  const fromBullets = (bullets || []).map(cleanLine).filter(Boolean);
  if (fromBullets.length) return fromBullets;
  return String(description || '').split(/\r?\n+/).map(cleanLine).filter(Boolean);
}

function experienceInSection(resume: BuilderResume, section: AtsRewriteSection) {
  return resume.experience.filter((exp) => (section === 'internships') === isInternshipEntry(exp));
}

function dates(start?: string, end?: string): string {
  const range = [start, end].filter((d) => d && d.trim()).join(' - ');
  return range ? ` (${range})` : '';
}

export function currentLines(resume: BuilderResume, section: AtsRewriteSection, id: string): string[] | null {
  if (section === 'summary') return id === 'summary' ? itemLines([], resume.summary) : null;
  if (section === 'projects') {
    const project = resume.projects.find((p) => p.id === id);
    return project ? itemLines(project.bullets, project.description) : null;
  }
  const exp = experienceInSection(resume, section).find((e) => e.id === id);
  return exp ? itemLines(exp.bullets, exp.description) : null;
}

export function buildRewriteRequest(resume: BuilderResume, section: AtsRewriteSection, issues: Issue[], jobDescription = ''): AtsRewriteRequest {
  const skills = Array.from(new Set(resume.skills.flatMap((group) => group.skills).map((s) => s.trim()).filter(Boolean)));
  const base = {
    section,
    targetRole: resume.personal.jobTitle || '',
    skills,
    issues: rewritableIssues(section, issues).map((issue) => issue.recommendation || issue.description || issue.title || '').filter(Boolean),
    jobDescription: jobDescription.trim(),
  };

  if (section === 'summary') {
    const context = [
      ...resume.experience.map((e) => `${e.jobTitle} at ${e.company}${dates(e.startDate, e.endDate)}`),
      ...resume.projects.map((p) => `Project: ${p.title}${p.technologies?.length ? ` (${p.technologies.join(', ')})` : ''}`),
      ...resume.education.map((e) => `${e.degree} ${e.fieldOfStudy}, ${e.institution}`.trim()),
    ].filter((line) => line.replace(/[\s,()at:-]/g, '')).join('\n');
    return { ...base, context, items: [{ id: 'summary', label: 'Professional summary', lines: itemLines([], resume.summary) }] };
  }

  if (section === 'projects') {
    return {
      ...base,
      items: resume.projects
        .map((p) => ({
          id: p.id,
          label: [p.title, p.organization, p.technologies?.length ? `Tech: ${p.technologies.join(', ')}` : ''].filter(Boolean).join(' | '),
          lines: itemLines(p.bullets, p.description),
        }))
        .filter((item) => item.lines.length)
        .slice(0, 8),
    };
  }

  return {
    ...base,
    items: experienceInSection(resume, section)
      .map((e) => ({ id: e.id, label: `${e.jobTitle} at ${e.company}${dates(e.startDate, e.endDate)}`, lines: itemLines(e.bullets, e.description) }))
      .filter((item) => item.lines.length)
      .slice(0, 8),
  };
}

const sameLines = (a: string[], b: string[]) => a.length === b.length && a.every((line, i) => cleanLine(line) === cleanLine(b[i]));

/**
 * Writes a rewrite into the resume. Returns null when the item is gone or was edited after the suggestion,
 * so a stale rewrite never overwrites newer text.
 */
export function applyRewrite(resume: BuilderResume, section: AtsRewriteSection, rewrite: AtsRewrite): BuilderResume | null {
  const now = currentLines(resume, section, rewrite.id);
  if (!now || !sameLines(now, rewrite.original)) return null;

  // The rewrite replaced whichever field the lines came from; a narrative description beside real bullets stays.
  const description = (bullets: string[] | undefined, current: string) => ((bullets || []).some((b) => cleanLine(b)) ? current : '');

  if (section === 'summary') return { ...resume, summary: rewrite.suggested.join(' ') };
  if (section === 'projects') {
    return {
      ...resume,
      projects: resume.projects.map((p) => (p.id === rewrite.id ? { ...p, bullets: [...rewrite.suggested], description: description(p.bullets, p.description) } : p)),
    };
  }
  return {
    ...resume,
    experience: resume.experience.map((e) => (e.id === rewrite.id ? { ...e, bullets: [...rewrite.suggested], description: description(e.bullets, e.description) } : e)),
  };
}
