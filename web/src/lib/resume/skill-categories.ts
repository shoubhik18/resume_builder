import type { SkillCategory } from '@/types/resume';

export const EXTRACTION_SKILL_KEYS: SkillCategory[] = [
  'languages',
  'frontend',
  'backend',
  'database',
  'cloud',
  'devops',
  'testing',
  'ai',
  'operatingSystems',
  'mobile',
  'tools',
  'softSkills',
  'miscellaneous',
];

export const EXTRACTION_SKILL_LABELS: Record<SkillCategory, string> = {
  languages: 'Programming Languages',
  frontend: 'Frontend Technologies',
  backend: 'Backend & APIs',
  database: 'Databases & Storage',
  cloud: 'Cloud Platforms',
  devops: 'DevOps & CI/CD',
  testing: 'Testing & QA',
  ai: 'AI & Machine Learning',
  operatingSystems: 'Operating Systems',
  mobile: 'Mobile Development',
  tools: 'Developer Tools',
  softSkills: 'Leadership & Soft Skills',
  miscellaneous: 'Additional Skills',
};

const KEY_SET = new Set<string>(EXTRACTION_SKILL_KEYS);

const LABEL_TO_KEY: Record<string, SkillCategory> = Object.fromEntries(
  (Object.entries(EXTRACTION_SKILL_LABELS) as Array<[SkillCategory, string]>).map(([key, label]) => [
    label.toLowerCase(),
    key,
  ])
) as Record<string, SkillCategory>;

const HEADING_ALIASES: Record<string, SkillCategory> = {
  programming: 'languages',
  'programming languages': 'languages',
  languages: 'languages',
  frameworks: 'frontend',
  'web development': 'frontend',
  'front end': 'frontend',
  'front-end': 'frontend',
  frontend: 'frontend',
  backend: 'backend',
  'back end': 'backend',
  databases: 'database',
  database: 'database',
  cloud: 'cloud',
  devops: 'devops',
  testing: 'testing',
  qa: 'testing',
  ai: 'ai',
  aiml: 'ai',
  'ai/ml': 'ai',
  'operating systems': 'operatingSystems',
  operatingsystems: 'operatingSystems',
  mobile: 'mobile',
  tools: 'tools',
  'other tools': 'tools',
  'developer tools': 'tools',
  soft: 'softSkills',
  softskills: 'softSkills',
  'soft skills': 'softSkills',
  miscellaneous: 'miscellaneous',
  other: 'miscellaneous',
  technical: 'miscellaneous',
  'other technical skills': 'miscellaneous',
  other_technical_skills: 'miscellaneous',
};

function normalizeHeading(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s*&\s*/g, ' & ')
    .replace(/\s+/g, ' ');
}

export function normalizeExtractionSkillCategory(raw: string | null | undefined): SkillCategory {
  if (!raw || !String(raw).trim()) return 'miscellaneous';
  const trimmed = String(raw).trim();
  if (KEY_SET.has(trimmed)) return trimmed as SkillCategory;
  const lower = normalizeHeading(trimmed);
  if (KEY_SET.has(lower)) return lower as SkillCategory;
  if (LABEL_TO_KEY[lower]) return LABEL_TO_KEY[lower];
  if (HEADING_ALIASES[lower]) return HEADING_ALIASES[lower];

  if (lower.includes('programming language')) return 'languages';
  if (lower.includes('frontend') || lower.includes('front end') || lower.includes('web development')) return 'frontend';
  if (lower.includes('backend') || lower.includes('back end')) return 'backend';
  if (lower.includes('database')) return 'database';
  if (lower.includes('devops') || lower.includes('ci/cd') || lower.includes('container')) return 'devops';
  if (lower.includes('cloud')) return 'cloud';
  if (lower.includes('test') || lower.includes('qa')) return 'testing';
  if (lower.includes('ai') || lower.includes('machine learning') || lower.includes('data science')) return 'ai';
  if (lower.includes('operating system')) return 'operatingSystems';
  if (lower.includes('mobile') || lower.includes('android') || lower.includes('ios')) return 'mobile';
  if (lower.includes('soft skill') || lower.includes('interpersonal') || lower.includes('leadership')) return 'softSkills';
  if (lower.includes('tool') || lower.includes('version control') || lower.includes('ide')) return 'tools';
  if (lower.includes('framework') || lower.includes('library')) return 'frontend';
  return 'miscellaneous';
}

export function emptySkillBuckets(): Record<SkillCategory, string[]> {
  return {
    languages: [],
    frontend: [],
    backend: [],
    database: [],
    cloud: [],
    devops: [],
    testing: [],
    ai: [],
    operatingSystems: [],
    mobile: [],
    tools: [],
    softSkills: [],
    miscellaneous: [],
  };
}

export function skillCategoryLabel(key: string): string {
  const normalized = normalizeExtractionSkillCategory(key);
  return EXTRACTION_SKILL_LABELS[normalized];
}

export function skillGroupsFromCategorized(
  categorized: Record<string, string[] | undefined> | null | undefined
): Array<{ id: string; name: string; skills: string[] }> {
  const buckets = emptySkillBuckets();
  const seen = new Set<string>();
  if (categorized) {
    for (const [rawKey, list] of Object.entries(categorized)) {
      if (!Array.isArray(list)) continue;
      const key = normalizeExtractionSkillCategory(rawKey);
      for (const skill of list) {
        const name = String(skill || '').trim();
        if (!name) continue;
        const dedupe = name.toLowerCase();
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        buckets[key].push(name);
      }
    }
  }
  return EXTRACTION_SKILL_KEYS.filter((key) => buckets[key].length > 0).map((key) => ({
    id: `skill-grp-${key}`,
    name: EXTRACTION_SKILL_LABELS[key],
    skills: buckets[key],
  }));
}

export function skillGroupsFromRows(
  rows: Array<{ name?: string; skillName?: string; category?: string }>
): Array<{ id: string; name: string; skills: string[] }> {
  const buckets = emptySkillBuckets();
  const seen = new Set<string>();
  for (const row of rows) {
    const name = String(row.skillName || row.name || '').trim();
    if (!name) continue;
    const dedupe = name.toLowerCase();
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    buckets[normalizeExtractionSkillCategory(row.category)].push(name);
  }
  return EXTRACTION_SKILL_KEYS.filter((key) => buckets[key].length > 0).map((key) => ({
    id: `skill-grp-${key}`,
    name: EXTRACTION_SKILL_LABELS[key],
    skills: buckets[key],
  }));
}

/** Parse sortable date from human or ISO strings. Ongoing/present → far future. */
export function parseResumeDate(value: string | null | undefined, ongoing = false): number {
  if (ongoing) return Number.MAX_SAFE_INTEGER;
  const text = String(value || '').trim();
  if (!text || /present|current|ongoing|now/i.test(text)) return Number.MAX_SAFE_INTEGER;
  const iso = Date.parse(text);
  if (!Number.isNaN(iso)) return iso;
  const monthYear = text.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i);
  if (monthYear) {
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const month = months.findIndex((m) => monthYear[1].toLowerCase().startsWith(m));
    return new Date(Number(monthYear[2]), Math.max(0, month), 1).getTime();
  }
  const yearOnly = text.match(/^(\d{4})$/);
  if (yearOnly) return new Date(Number(yearOnly[1]), 0, 1).getTime();
  return 0;
}

export function formatResumeDate(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/present|current|ongoing/i.test(trimmed)) return 'Present';
    if (/^[A-Za-z]{3,9}\s+\d{4}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed) || /^\d{4}-\d{2}$/.test(trimmed)) {
      const d = new Date(trimmed.length === 7 ? `${trimmed}-01` : trimmed);
      if (!Number.isNaN(d.getTime())) {
        if (d.getUTCMonth() === 0 && d.getUTCDate() === 1) return String(d.getUTCFullYear());
        return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      }
    }
    return trimmed;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  return '';
}

export function sortExperienceNewestFirst<T extends { startDate?: string; endDate?: string; isCurrent?: boolean }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const aEnd = parseResumeDate(a.endDate, Boolean(a.isCurrent));
    const bEnd = parseResumeDate(b.endDate, Boolean(b.isCurrent));
    if (bEnd !== aEnd) return bEnd - aEnd;
    return parseResumeDate(b.startDate) - parseResumeDate(a.startDate);
  });
}

/** Split multi-line or bullet-delimited strings into individual bullet points. */
export function splitBulletLines(items: string[]): string[] {
  const result: string[] = [];
  for (const raw of items) {
    if (!raw) continue;
    const pieces = raw
      .split(/\r?\n+|(?<=[.!?\s])\s*[•●\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]\s+/)
      .map(line => line.replace(/^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]+\s*/, '').trim())
      .filter(Boolean);
    if (pieces.length > 0) {
      result.push(...pieces);
    }
  }
  return result;
}

/** Avoid rendering the same responsibility as both a paragraph and a bullet list. */
export function dedupeDescriptionBullets(description: string, bullets: string[]): { description: string; bullets: string[] } {
  const cleanBullets = splitBulletLines(bullets);
  const desc = (description || '').trim();
  if (!desc) return { description: '', bullets: cleanBullets };
  if (cleanBullets.length === 0) {
    const descLines = splitBulletLines([desc]);
    if (descLines.length > 1 || /^[•●\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]/.test(desc)) {
      return { description: '', bullets: descLines };
    }
    return { description: desc, bullets: [] };
  }

  const bulletSet = new Set(cleanBullets.map((b) => b.toLowerCase()));
  const descLines = desc.split(/\n+/).map((l) => l.replace(/^[•●\-]\s*/, '').trim()).filter(Boolean);
  const allLinesAreBullets = descLines.length > 0 && descLines.every((line) => bulletSet.has(line.toLowerCase()));
  if (allLinesAreBullets) return { description: '', bullets: cleanBullets };

  const joinedBullets = cleanBullets.join('\n').toLowerCase();
  if (desc.toLowerCase() === joinedBullets) return { description: '', bullets: cleanBullets };

  return { description: desc, bullets: cleanBullets };
}
