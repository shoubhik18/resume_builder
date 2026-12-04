import type { BuilderResume, SectionKey } from '@/types/resume';
import { DEFAULT_SECTION_TITLES, getSectionTitle } from '@/lib/templates';

export { getSectionTitle, DEFAULT_SECTION_TITLES };

export function sectionHasContent(resume: BuilderResume, key: SectionKey): boolean {
  if (key === 'personal') return true;
  if (key === 'summary') return Boolean(resume.summary?.trim());
  if (key === 'experience') {
    return (resume.experience || []).some(
      (exp) => !/intern/i.test(`${exp.employmentType || ''} ${exp.jobTitle || ''}`)
    );
  }
  if (key === 'internships') {
    return (resume.experience || []).some((exp) =>
      /intern/i.test(`${exp.employmentType || ''} ${exp.jobTitle || ''}`)
    );
  }
  if (key === 'education') return Boolean(resume.education?.length);
  if (key === 'projects') return Boolean(resume.projects?.length);
  if (key === 'skills') return Boolean(resume.skills?.some((g) => g.skills.length > 0));
  if (key === 'certifications') return Boolean(resume.certifications?.length);
  if (key === 'languages') return Boolean(resume.languages?.length);
  if (key === 'achievements') return Boolean(resume.achievements?.length);
  if (key === 'interests') return Boolean(resume.interests?.trim());
  if (key === 'references') return Boolean(resume.references?.length);
  if (
    typeof key === 'string' &&
    (key.startsWith('custom-') || key === 'leadership' || key === 'volunteer' || key === 'publications')
  ) {
    const cs = resume.customSections?.find((c) => c.id === key);
    return Boolean(cs?.content?.trim() || (cs?.items && cs.items.length > 0));
  }
  return false;
}

export function getVisibleSections(resume: BuilderResume, targetKeys?: SectionKey[]): SectionKey[] {
  const hidden = new Set(resume.hiddenSections || []);
  const all = (resume.sectionOrder || []).filter((k) => !hidden.has(k) && sectionHasContent(resume, k));
  if (!targetKeys) return all;
  return all.filter((k) => targetKeys.includes(k));
}

function isInternship(exp: BuilderResume['experience'][number]): boolean {
  return /intern/i.test(`${exp.employmentType || ''} ${exp.jobTitle || ''}`);
}

export function sortedExperience(resume: BuilderResume, internshipsOnly: boolean) {
  const filtered = (resume.experience || []).filter((exp) =>
    internshipsOnly ? isInternship(exp) : !isInternship(exp)
  );
  return [...filtered].sort((a, b) => {
    const aOngoing = a.isCurrent || /present/i.test(a.endDate || '');
    const bOngoing = b.isCurrent || /present/i.test(b.endDate || '');
    if (aOngoing !== bOngoing) return aOngoing ? -1 : 1;
    const parse = (value?: string) => {
      if (!value) return 0;
      const t = Date.parse(value);
      return Number.isNaN(t) ? 0 : t;
    };
    const endDiff = parse(b.endDate) - parse(a.endDate);
    if (endDiff !== 0) return endDiff;
    return parse(b.startDate) - parse(a.startDate);
  });
}

export function formatDateRange(
  start?: string,
  end?: string,
  isCurrent?: boolean
): string {
  const endLabel = isCurrent || /present/i.test(end || '') ? 'Present' : end;
  return [start, endLabel].filter(Boolean).join(' – ');
}

export function contactLine(resume: BuilderResume): string {
  return [
    resume.personal.email,
    resume.personal.phone,
    resume.personal.location,
    resume.personal.linkedin,
    resume.personal.website,
    resume.personal.github,
  ]
    .filter(Boolean)
    .join('  |  ');
}

/** A4 in points (72 dpi) — react-pdf native units. */
export const A4_PT = { width: 595.28, height: 841.89 } as const;

export function themeMarginPt(resume: BuilderResume): number {
  const cssPx = resume.theme?.margin ?? 36;
  return Math.max(18, Math.min(52, (cssPx * 72) / 96));
}

export function themeFontSizePt(resume: BuilderResume): number {
  const cssPx = resume.theme?.fontSize ?? 14;
  return Math.max(7.2, Math.min(12.5, (cssPx * 9.5) / 14));
}

export function themeLineHeight(resume: BuilderResume, fallback = 1.35): number {
  const lh = resume.theme?.lineHeight;
  return typeof lh === 'number' && !isNaN(lh) ? Math.max(1.15, Math.min(1.85, lh)) : fallback;
}

export function themeSectionSpacingPt(resume: BuilderResume): number {
  const spacingPx = resume.theme?.sectionSpacing ?? 16;
  return Math.max(4, Math.min(18, (spacingPx * 8) / 16));
}

/** Avoid duplicated "CGPA:" when grade is already labeled in stored details. */
export function normalizeEducationDetailsLine(details?: string | null): string {
  const text = String(details || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n+/g, ' ')
    .trim();
  if (!text) return '';
  return text.replace(/\bCGPA:\s*CGPA:/gi, 'CGPA:').replace(/\s{2,}/g, ' ').trim();
}

export function buildEducationDetailsLine(input: {
  grade?: unknown;
  honors?: unknown;
  details?: unknown;
}): string {
  const gradeRaw = input.grade != null ? String(input.grade).trim() : '';
  const honors = input.honors != null ? String(input.honors).trim() : '';
  const details = input.details != null ? String(input.details).trim() : '';
  const grade =
    gradeRaw && !/^cgpa:/i.test(gradeRaw) && !/^gpa:/i.test(gradeRaw) ? `CGPA: ${gradeRaw}` : gradeRaw;
  const pieces = [grade, honors, details].filter(Boolean);
  return normalizeEducationDetailsLine(pieces.join(' · '));
}

/** Split combined "Degree · School" strings from legacy parses. */
export function splitEducationDegreeAndSchool(
  degree: string,
  institution?: string
): { degree: string; institution: string } {
  const inst = (institution || '').trim();
  const deg = (degree || '').trim();
  if (inst) return { degree: deg, institution: inst };
  const dot = deg.indexOf(' · ');
  if (dot < 0) return { degree: deg, institution: '' };
  return {
    degree: deg.slice(0, dot).trim(),
    institution: deg.slice(dot + 3).trim(),
  };
}

export function themeFontFamily(resume: BuilderResume): string {
  const font = (resume.theme?.fontFamily || '').toLowerCase().trim();
  if (
    font.includes('serif') ||
    font.includes('times') ||
    font.includes('merriweather') ||
    font.includes('georgia') ||
    font.includes('garamond') ||
    font.includes('playfair') ||
    font.includes('lora') ||
    font.includes('baskerville') ||
    font.includes('bitter') ||
    font.includes('crimson')
  ) {
    return 'Times-Roman';
  }
  if (
    font.includes('mono') ||
    font.includes('courier') ||
    font.includes('code') ||
    font.includes('console')
  ) {
    return 'Courier';
  }
  return 'Helvetica';
}

export function primaryColor(resume: BuilderResume, fallback = '#0F172A'): string {
  return resume.theme?.primaryColor || fallback;
}
