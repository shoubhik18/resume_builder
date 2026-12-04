import type { BuilderResume } from '@/types/resume';

/** GetHired four-level model → MockMate interview calibration labels. */
export function mapExperienceLevelForMockMate(
  level?: string | null,
): string {
  const key = String(level || '').trim().toLowerCase();
  switch (key) {
    case 'fresher':
      return 'Entry';
    case 'entry':
      return 'Junior';
    case 'experienced':
      return 'Intermediate';
    case 'senior':
      return 'Senior';
    default:
      return 'Entry';
  }
}

export interface MockMateParentImportPayload {
  source_resume_id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  skills: string[];
  experience_level: string;
  years_of_experience: number;
  resume_text: string;
  projects: Array<Record<string, unknown> | string>;
  education: unknown[];
  certifications: unknown[];
  work_experience: {
    keywords: {
      tools?: string[];
      job_titles?: string[];
      technologies?: string[];
      inferred_role?: string | null;
    };
    summary: {
      resume_summary?: string;
      projects_summary?: Array<Record<string, unknown> | string>;
    };
  };
}

const MAX_RESUME_TEXT = 10_000;

function dedupeSkills(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const name = String(raw || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function flattenSkills(resume: BuilderResume): string[] {
  const collected: string[] = [];
  for (const group of resume.skills || []) {
    for (const skill of group.skills || []) {
      collected.push(skill);
    }
  }
  return dedupeSkills(collected);
}

function projectEntries(resume: BuilderResume): Array<Record<string, unknown> | string> {
  return (resume.projects || []).map((p) => {
    const bullets = (p.bullets || []).filter(Boolean);
    const desc = [p.description, ...bullets].filter(Boolean).join(' ');
    return {
      name: p.title,
      title: p.title,
      organization: p.organization || '',
      technologies: p.technologies || [],
      description: desc,
    };
  });
}

function buildResumeText(resume: BuilderResume): string {
  const lines: string[] = [];
  const personal = resume.personal;
  if (personal?.fullName) lines.push(personal.fullName);
  if (personal?.jobTitle) lines.push(personal.jobTitle);
  if (personal?.email || personal?.phone || personal?.location) {
    lines.push([personal.email, personal.phone, personal.location].filter(Boolean).join(' | '));
  }
  if (resume.summary?.trim()) {
    lines.push('');
    lines.push('SUMMARY');
    lines.push(resume.summary.trim());
  }
  if (resume.experience?.length) {
    lines.push('');
    lines.push('EXPERIENCE');
    for (const exp of resume.experience) {
      lines.push(`${exp.jobTitle} @ ${exp.company} (${exp.startDate} - ${exp.isCurrent ? 'Present' : exp.endDate})`);
      for (const b of exp.bullets || []) lines.push(`- ${b}`);
      if (exp.description) lines.push(exp.description);
    }
  }
  if (resume.projects?.length) {
    lines.push('');
    lines.push('PROJECTS');
    for (const p of resume.projects) {
      lines.push(p.title);
      if (p.technologies?.length) lines.push(`Tech: ${p.technologies.join(', ')}`);
    }
  }
  if (resume.education?.length) {
    lines.push('');
    lines.push('EDUCATION');
    for (const ed of resume.education) {
      lines.push(`${ed.degree} — ${ed.institution}`);
    }
  }
  const skills = flattenSkills(resume);
  if (skills.length) {
    lines.push('');
    lines.push('SKILLS');
    lines.push(skills.join(', '));
  }
  let text = lines.join('\n').trim();
  if (text.length > MAX_RESUME_TEXT) {
    text = `${text.slice(0, MAX_RESUME_TEXT)}... (truncated)`;
  }
  return text;
}

function jobTitles(resume: BuilderResume): string[] {
  const titles: string[] = [];
  if (resume.personal?.jobTitle) titles.push(resume.personal.jobTitle);
  for (const exp of resume.experience || []) {
    if (exp.jobTitle) titles.push(exp.jobTitle);
  }
  return dedupeSkills(titles);
}

export function builderResumeToMockMateImport(
  resume: BuilderResume,
  options: { email?: string; sourceResumeId: string },
): MockMateParentImportPayload {
  const skills = flattenSkills(resume);
  const projects = projectEntries(resume);
  const summaryText = resume.summary?.trim() || '';
  const level = mapExperienceLevelForMockMate(resume.experienceLevel);

  return {
    source_resume_id: options.sourceResumeId,
    name: resume.personal?.fullName || resume.title || null,
    email: options.email || resume.personal?.email || null,
    phone: resume.personal?.phone || null,
    location: resume.personal?.location || null,
    skills,
    experience_level: level,
    years_of_experience: 0,
    resume_text: buildResumeText(resume),
    projects,
    education: resume.education || [],
    certifications: resume.certifications || [],
    work_experience: {
      keywords: {
        tools: skills.slice(0, 40),
        technologies: skills.slice(0, 40),
        job_titles: jobTitles(resume),
        inferred_role: resume.personal?.jobTitle || jobTitles(resume)[0] || null,
      },
      summary: {
        resume_summary: summaryText,
        projects_summary: projects,
      },
    },
  };
}

export function pickDefaultResumeId(resumes: BuilderResume[]): string | null {
  if (!resumes.length) return null;
  return [...resumes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0]?.id ?? null;
}