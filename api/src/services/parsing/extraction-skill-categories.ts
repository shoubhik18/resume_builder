/**
 * Canonical 13 extraction skill categories (distinct from the 6 ATS scoring buckets).
 */
export const EXTRACTION_SKILL_KEYS = [
  "languages",
  "frontend",
  "backend",
  "database",
  "cloud",
  "devops",
  "testing",
  "ai",
  "operatingSystems",
  "mobile",
  "tools",
  "softSkills",
  "miscellaneous",
] as const;

export type ExtractionSkillKey = (typeof EXTRACTION_SKILL_KEYS)[number];

const EXTRACTION_SKILL_KEY_SET = new Set<string>(EXTRACTION_SKILL_KEYS);

export const EXTRACTION_SKILL_LABELS: Record<ExtractionSkillKey, string> = {
  languages: "Programming Languages",
  frontend: "Frontend Technologies",
  backend: "Backend & APIs",
  database: "Databases & Storage",
  cloud: "Cloud Platforms",
  devops: "DevOps & CI/CD",
  testing: "Testing & QA",
  ai: "AI & Machine Learning",
  operatingSystems: "Operating Systems",
  mobile: "Mobile Development",
  tools: "Developer Tools",
  softSkills: "Leadership & Soft Skills",
  miscellaneous: "Additional Skills",
};

const LABEL_TO_KEY: Record<string, ExtractionSkillKey> = Object.fromEntries(
  (Object.entries(EXTRACTION_SKILL_LABELS) as Array<[ExtractionSkillKey, string]>).map(([key, label]) => [
    label.toLowerCase(),
    key,
  ])
) as Record<string, ExtractionSkillKey>;

/** Map source headings and legacy aliases onto the 13 extraction keys. */
const HEADING_ALIASES: Record<string, ExtractionSkillKey> = {
  "programming languages": "languages",
  programming: "languages",
  "languages used": "languages",
  "coding languages": "languages",
  languages: "languages",
  "programming & scripting": "languages",
  "programming and scripting": "languages",
  scripting: "languages",
  "languages & technologies": "languages",
  "languages and technologies": "languages",

  frontend: "frontend",
  "front end": "frontend",
  "front-end": "frontend",
  "frontend technologies": "frontend",
  "web development": "frontend",
  "web technologies": "frontend",
  frameworks: "frontend",
  "frameworks & libraries": "frontend",
  "frameworks and libraries": "frontend",
  libraries: "frontend",
  "libraries & frameworks": "frontend",

  backend: "backend",
  "back end": "backend",
  "back-end": "backend",
  "backend & apis": "backend",
  "backend and apis": "backend",
  "backend/apis": "backend",
  "backend & api": "backend",
  apis: "backend",
  "backend & web": "backend",
  "web & backend": "backend",
  "backend & database": "backend",
  "backend and database": "backend",

  databases: "database",
  database: "database",
  "databases & storage": "database",
  "vector databases": "database",
  "vector database": "database",

  cloud: "cloud",
  "cloud platforms": "cloud",
  "cloud platform": "cloud",
  "cloud & devops": "cloud",
  "cloud and devops": "cloud",
  "cloud/devops": "cloud",
  "data & cloud": "cloud",
  "cloud & data": "cloud",
  "data and cloud": "cloud",

  devops: "devops",
  "devops & ci/cd": "devops",
  "ci/cd & iac": "devops",
  "ci/cd and iac": "devops",
  "ci/cd": "devops",
  iac: "devops",
  "containers & orchestration": "devops",
  "containers and orchestration": "devops",
  containers: "devops",
  orchestration: "devops",

  testing: "testing",
  "testing & qa": "testing",
  qa: "testing",
  "quality assurance": "testing",

  ai: "ai",
  "ai/ml": "ai",
  "ai & ml": "ai",
  "ai and ml": "ai",
  "ai & machine learning": "ai",
  "generative ai": "ai",
  genai: "ai",
  "gen ai": "ai",
  llms: "ai",
  "machine learning": "ai",
  "deep learning": "ai",
  aiml: "ai",

  "operating systems": "operatingSystems",
  "operating system": "operatingSystems",
  os: "operatingSystems",
  operatingsystems: "operatingSystems",

  mobile: "mobile",
  "mobile development": "mobile",
  android: "mobile",
  ios: "mobile",

  tools: "tools",
  "other tools": "tools",
  "tools & platforms": "tools",
  "tools and platforms": "tools",
  "tools/platforms": "tools",
  platforms: "tools",
  "developer tools": "tools",
  "monitoring & logging": "tools",
  "monitoring and logging": "tools",
  monitoring: "tools",
  logging: "tools",
  "version control": "tools",

  "soft skills": "softSkills",
  softskills: "softSkills",
  soft: "softSkills",
  "interpersonal skills": "softSkills",
  "leadership & soft skills": "softSkills",
  "non-technical skills": "softSkills",
  "non technical skills": "softSkills",
  non_technical_skills: "softSkills",

  miscellaneous: "miscellaneous",
  other: "miscellaneous",
  "other technical skills": "miscellaneous",
  other_technical_skills: "miscellaneous",
  technical: "miscellaneous",
  "additional skills": "miscellaneous",
  fundamentals: "miscellaneous",
  "cs fundamentals": "miscellaneous",
  "core fundamentals": "miscellaneous",
  "core competencies": "miscellaneous",
};

function normalizeHeading(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s+/g, " ");
}

/**
 * Normalize any heading, DB category, display label, or taxonomy label to a 13-key.
 */
export function normalizeExtractionSkillCategory(raw: string | null | undefined): ExtractionSkillKey {
  if (!raw || !String(raw).trim()) return "miscellaneous";
  const trimmed = String(raw).trim();
  if (EXTRACTION_SKILL_KEY_SET.has(trimmed)) return trimmed as ExtractionSkillKey;

  const lower = normalizeHeading(trimmed);
  if (EXTRACTION_SKILL_KEY_SET.has(lower)) return lower as ExtractionSkillKey;
  if (LABEL_TO_KEY[lower]) return LABEL_TO_KEY[lower];
  if (HEADING_ALIASES[lower]) return HEADING_ALIASES[lower];

  // Taxonomy / classifier primaryCategory strings
  if (lower.includes("programming language")) return "languages";
  if (lower.includes("frontend") || lower.includes("front end") || lower.includes("web development")) return "frontend";
  if (lower.includes("backend") || lower.includes("back end")) return "backend";
  if (lower.includes("database")) return "database";
  if (lower.includes("devops") || lower.includes("ci/cd") || lower.includes("container") || lower.includes("orchestration")) {
    return "devops";
  }
  if (lower.includes("cloud")) return "cloud";
  if (lower.includes("test") || lower.includes("qa")) return "testing";
  if (
    lower.includes("ai") ||
    lower.includes("machine learning") ||
    lower.includes("deep learning") ||
    lower.includes("data science") ||
    lower.includes("generative")
  ) {
    return "ai";
  }
  if (lower.includes("operating system")) return "operatingSystems";
  if (lower.includes("mobile") || lower.includes("android") || lower.includes("ios")) return "mobile";
  if (lower.includes("soft skill") || lower.includes("interpersonal") || lower.includes("leadership")) {
    return "softSkills";
  }
  if (lower.includes("tool") || lower.includes("version control") || lower.includes("ide") || lower.includes("monitoring")) {
    return "tools";
  }
  if (lower.includes("framework") || lower.includes("library")) return "frontend";

  return "miscellaneous";
}

export function emptyCategorizedSkills(): Record<ExtractionSkillKey, string[]> {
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

/** Collapse a categorized map (any keys) into the 13 extraction buckets without dropping skills. */
export function normalizeCategorizedSkills(
  categorized: Record<string, string[] | undefined> | null | undefined
): Record<ExtractionSkillKey, string[]> {
  const result = emptyCategorizedSkills();
  const seen = new Set<string>();
  if (!categorized) return result;

  for (const [rawKey, list] of Object.entries(categorized)) {
    if (!Array.isArray(list)) continue;
    const key = normalizeExtractionSkillCategory(rawKey);
    for (const skill of list) {
      const name = String(skill || "").trim();
      if (!name) continue;
      const dedupe = name.toLowerCase();
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      result[key].push(name);
    }
  }
  return result;
}

/** Rebuild 13-bucket map from flat skill rows that already carry a category. */
export function categorizedFromSkillRows(
  rows: Array<{ name?: string | null; category?: string | null }>
): Record<ExtractionSkillKey, string[]> {
  const result = emptyCategorizedSkills();
  const seen = new Set<string>();
  for (const row of rows) {
    const name = String(row.name || "").trim();
    if (!name) continue;
    const dedupe = name.toLowerCase();
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    result[normalizeExtractionSkillCategory(row.category)].push(name);
  }
  return result;
}
