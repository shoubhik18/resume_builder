export const EXPERIENCE_LEVELS = ["fresher", "entry", "experienced", "senior"] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const SECTION_KEYS = [
  "contact",
  "summary",
  "education",
  "skills",
  "projects",
  "internship",
  "work",
  "certificates",
] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

/** Base weights. Custom is a bonus and is not part of this 100. */
export const BASE_WEIGHTS: Record<ExperienceLevel, Record<SectionKey, number>> = {
  fresher: { contact: 6, summary: 8, education: 18, skills: 22, projects: 24, internship: 14, work: 0, certificates: 8 },
  entry: { contact: 5, summary: 7, education: 16, skills: 20, projects: 17, internship: 14, work: 14, certificates: 7 },
  experienced: { contact: 4, summary: 10, education: 10, skills: 20, projects: 8, internship: 0, work: 42, certificates: 6 },
  senior: { contact: 3, summary: 12, education: 8, skills: 17, projects: 5, internship: 0, work: 50, certificates: 5 },
};

export const CUSTOM_BONUS: Record<ExperienceLevel, number> = {
  fresher: 3,
  entry: 2,
  experienced: 3,
  senior: 5,
};

export const ENTRY_WORK_WEIGHT = 14;
export const ENTRY_REMAINING_BASE = 86;

export const PROJECT_COUNT_TARGETS: Record<ExperienceLevel, number> = {
  fresher: 3,
  entry: 2,
  experienced: 1,
  senior: 1,
};

export const CERTIFICATE_COUNT_TARGETS: Record<ExperienceLevel, number> = {
  fresher: 3,
  entry: 2,
  experienced: 2,
  senior: 1,
};

export const SKILL_CATEGORY_KEYS = [
  "programming_languages",
  "web",
  "backend",
  "frameworks",
  "cloud",
  "other",
] as const;

export type SkillCategoryKey = (typeof SKILL_CATEGORY_KEYS)[number];

export const SKILL_CATEGORY_LABELS: Record<SkillCategoryKey, string> = {
  programming_languages: "Programming languages",
  web: "Web",
  backend: "Backend",
  frameworks: "Frameworks",
  cloud: "Cloud",
  other: "Other technologies, tools and platforms",
};

/** A bucket is either empty or satisfied. One recognized skill is enough. */
export function skillCountFraction(count: number): number {
  return count > 0 ? 1 : 0;
}

/** ATS scoring v2: depth by count per category. */
export function skillCountFractionV2(count: number): number {
  if (count <= 0) return 0;
  if (count === 1) return 0.4;
  if (count === 2) return 0.7;
  return 1;
}

export function skillCountFractionForVersion(count: number, version: 1 | 2): number {
  return version >= 2 ? skillCountFractionV2(count) : skillCountFraction(count);
}

export const QUALITATIVE_PROMPT_VERSION = "qualitative-ats-v2";

type LevelPoints = Record<ExperienceLevel, number>;

export const CONTACT_POINTS: Record<string, LevelPoints> = {
  name: { fresher: 15, entry: 15, experienced: 15, senior: 15 },
  email: { fresher: 20, entry: 20, experienced: 20, senior: 20 },
  phone: { fresher: 20, entry: 20, experienced: 20, senior: 20 },
  linkedin: { fresher: 15, entry: 20, experienced: 25, senior: 30 },
  github: { fresher: 15, entry: 10, experienced: 5, senior: 5 },
  location: { fresher: 10, entry: 10, experienced: 10, senior: 5 },
  portfolio: { fresher: 5, entry: 5, experienced: 5, senior: 5 },
};

export const SUMMARY_POINTS: Record<string, LevelPoints> = {
  present: { fresher: 20, entry: 15, experienced: 10, senior: 10 },
  word_count: { fresher: 15, entry: 15, experienced: 10, senior: 10 },
  target_role: { fresher: 20, entry: 20, experienced: 15, senior: 10 },
  key_skills: { fresher: 25, entry: 20, experienced: 15, senior: 10 },
  background: { fresher: 10, entry: 10, experienced: 20, senior: 25 },
  achievement: { fresher: 0, entry: 10, experienced: 20, senior: 25 },
  no_filler: { fresher: 10, entry: 10, experienced: 10, senior: 10 },
};

export const EDUCATION_POINTS: Record<string, LevelPoints> = {
  recent_degree: { fresher: 14, entry: 20, experienced: 30, senior: 40 },
  recent_college: { fresher: 14, entry: 18, experienced: 25, senior: 35 },
  recent_years: { fresher: 12, entry: 14, experienced: 20, senior: 25 },
  recent_cgpa: { fresher: 10, entry: 8, experienced: 10, senior: 0 },
  twelfth_institution: { fresher: 14, entry: 12, experienced: 5, senior: 0 },
  twelfth_years: { fresher: 10, entry: 8, experienced: 3, senior: 0 },
  twelfth_cgpa: { fresher: 6, entry: 5, experienced: 2, senior: 0 },
  tenth_school: { fresher: 10, entry: 8, experienced: 3, senior: 0 },
  tenth_years: { fresher: 6, entry: 5, experienced: 2, senior: 0 },
  tenth_cgpa: { fresher: 4, entry: 2, experienced: 0, senior: 0 },
};

export const SKILL_POINTS: Record<SkillCategoryKey, LevelPoints> = {
  programming_languages: { fresher: 30, entry: 25, experienced: 20, senior: 15 },
  web: { fresher: 20, entry: 20, experienced: 15, senior: 10 },
  backend: { fresher: 15, entry: 18, experienced: 20, senior: 20 },
  frameworks: { fresher: 15, entry: 15, experienced: 15, senior: 15 },
  cloud: { fresher: 5, entry: 7, experienced: 15, senior: 20 },
  other: { fresher: 15, entry: 15, experienced: 15, senior: 20 },
};

export const PROJECT_POINTS: Record<string, LevelPoints> = {
  count: { fresher: 20, entry: 15, experienced: 10, senior: 10 },
  tech_stack: { fresher: 20, entry: 20, experienced: 20, senior: 20 },
  name_bullets: { fresher: 20, entry: 20, experienced: 20, senior: 15 },
  action_verbs: { fresher: 10, entry: 10, experienced: 10, senior: 10 },
  result: { fresher: 15, entry: 20, experienced: 25, senior: 30 },
  link: { fresher: 15, entry: 15, experienced: 15, senior: 15 },
};

/** Internship points are the same for Fresher and Entry. Experienced and Senior do not score internship. */
export const INTERNSHIP_POINTS = {
  name: 25,
  duration: 15,
  dates: 20,
  action_verbs: 25,
  results: 15,
} as const;

/** Work points are Entry / Experienced / Senior. Fresher does not score work. */
export const WORK_POINTS: Record<string, Record<"entry" | "experienced" | "senior", number>> = {
  title: { entry: 10, experienced: 8, senior: 5 },
  company: { entry: 10, experienced: 7, senior: 5 },
  dates: { entry: 10, experienced: 10, senior: 5 },
  bullets: { entry: 15, experienced: 10, senior: 10 },
  action_verbs: { entry: 20, experienced: 15, senior: 10 },
  results: { entry: 20, experienced: 25, senior: 25 },
  technologies: { entry: 15, experienced: 15, senior: 10 },
  leadership: { entry: 0, experienced: 10, senior: 30 },
};

export const CERTIFICATE_POINTS: Record<string, LevelPoints> = {
  count: { fresher: 40, entry: 35, experienced: 30, senior: 25 },
  name: { fresher: 20, entry: 20, experienced: 25, senior: 25 },
  issuer: { fresher: 20, entry: 25, experienced: 25, senior: 30 },
  date: { fresher: 20, entry: 20, experienced: 20, senior: 20 },
};

export const CUSTOM_POINTS = {
  heading: 20,
  item_text: 40,
  item_detail: 30,
  dates: 10,
} as const;

export const OPTIONAL_CHECK_IDS = new Set([
  "contact.portfolio",
  "education.recent_cgpa",
  "education.twelfth_cgpa",
  "education.tenth_cgpa",
]);

export const AI_CHECK_SUFFIXES = new Set([
  "background",
  "achievement",
  "no_filler",
  "action_verbs",
  "result",
  "results",
  "leadership",
]);

export function levelPoints(table: Record<string, LevelPoints>, check: string, level: ExperienceLevel): number {
  return table[check][level];
}

export function workPoints(check: string, level: ExperienceLevel): number {
  if (level === "fresher") return 0;
  return WORK_POINTS[check][level];
}

export function internshipPoints(check: keyof typeof INTERNSHIP_POINTS, level: ExperienceLevel): number {
  if (level === "experienced" || level === "senior") return 0;
  return INTERNSHIP_POINTS[check];
}
