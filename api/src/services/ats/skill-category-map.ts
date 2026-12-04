import { CanonicalResume } from "@/services/resume/canonical-resume";
import { normalizeExtractionSkillCategory } from "@/services/parsing/extraction-skill-categories";
import { SKILL_CATEGORY_KEYS, SkillCategoryKey } from "./four-level-spec";
import { cleanText, isMeaningfulText } from "./resume-text";

export interface MappedSkills {
  categories: Record<SkillCategoryKey, string[]>;
  preservedCount: number;
}

/** Longer names first so "JavaScript" is not stored as "Java". */
const SKILL_NAMES: Array<{ name: string; buckets: SkillCategoryKey[] }> = [
  { name: "typescript", buckets: ["programming_languages"] },
  { name: "javascript", buckets: ["programming_languages"] },
  { name: "spring boot", buckets: ["backend", "frameworks"] },
  { name: "tailwind css", buckets: ["web", "frameworks"] },
  { name: "google cloud", buckets: ["cloud"] },
  { name: "postgresql", buckets: ["other"] },
  { name: "mongodb", buckets: ["other"] },
  { name: "dynamodb", buckets: ["other"] },
  { name: "kubernetes", buckets: ["cloud"] },
  { name: "terraform", buckets: ["cloud"] },
  { name: "node.js", buckets: ["backend"] },
  { name: "next.js", buckets: ["web", "frameworks"] },
  { name: "react.js", buckets: ["web", "frameworks"] },
  { name: "vue.js", buckets: ["web", "frameworks"] },
  { name: "express", buckets: ["backend", "frameworks"] },
  { name: "fastapi", buckets: ["backend", "frameworks"] },
  { name: "django", buckets: ["backend", "frameworks"] },
  { name: "python", buckets: ["programming_languages"] },
  { name: "java", buckets: ["programming_languages"] },
  { name: "golang", buckets: ["programming_languages"] },
  { name: "kotlin", buckets: ["programming_languages"] },
  { name: "swift", buckets: ["programming_languages"] },
  { name: "ruby", buckets: ["programming_languages"] },
  { name: "rust", buckets: ["programming_languages"] },
  { name: "scala", buckets: ["programming_languages"] },
  { name: "php", buckets: ["programming_languages"] },
  { name: "c++", buckets: ["programming_languages"] },
  { name: "c#", buckets: ["programming_languages"] },
  { name: "html", buckets: ["web"] },
  { name: "css", buckets: ["web"] },
  { name: "sass", buckets: ["web"] },
  { name: "scss", buckets: ["web"] },
  { name: "react", buckets: ["web", "frameworks"] },
  { name: "nextjs", buckets: ["web", "frameworks"] },
  { name: "angular", buckets: ["web", "frameworks"] },
  { name: "vue", buckets: ["web", "frameworks"] },
  { name: "redux", buckets: ["frameworks"] },
  { name: "jquery", buckets: ["frameworks"] },
  { name: "flask", buckets: ["backend", "frameworks"] },
  { name: "spring", buckets: ["backend", "frameworks"] },
  { name: "nestjs", buckets: ["backend", "frameworks"] },
  { name: "node", buckets: ["backend"] },
  { name: "nodejs", buckets: ["backend"] },
  { name: "graphql", buckets: ["backend"] },
  { name: "mysql", buckets: ["other"] },
  { name: "postgres", buckets: ["other"] },
  { name: "sqlite", buckets: ["other"] },
  { name: "redis", buckets: ["other"] },
  { name: "oracle", buckets: ["other"] },
  { name: "docker", buckets: ["cloud"] },
  { name: "jenkins", buckets: ["cloud"] },
  { name: "heroku", buckets: ["cloud"] },
  { name: "firebase", buckets: ["cloud"] },
  { name: "azure", buckets: ["cloud"] },
  { name: "aws", buckets: ["cloud"] },
  { name: "gcp", buckets: ["cloud"] },
  { name: "k8s", buckets: ["cloud"] },
  { name: "git", buckets: ["other"] },
  { name: "linux", buckets: ["other"] },
];

function headingBucket(label: string): SkillCategoryKey | null {
  const normalized = label.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!normalized) return null;
  if (/framework|library/.test(normalized) && !/front\s?end|web/.test(normalized)) return "frameworks";
  const key = normalizeExtractionSkillCategory(label);
  switch (key) {
    case "languages":
      return "programming_languages";
    case "frontend":
      return "web";
    case "backend":
      return "backend";
    case "cloud":
    case "devops":
      return "cloud";
    case "database":
    case "tools":
    case "testing":
    case "ai":
    case "operatingSystems":
    case "mobile":
    case "softSkills":
    case "miscellaneous":
      return "other";
    default:
      return null;
  }
}

function nameBuckets(raw: string): SkillCategoryKey[] {
  const normalized = raw.trim().toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ");
  if (!normalized) return [];
  const exact = SKILL_NAMES.find((entry) => entry.name === normalized);
  return exact ? exact.buckets : [];
}

function findKnownSkills(text: string): string[] {
  const haystack = ` ${text.toLowerCase().replace(/[_]+/g, " ")} `;
  const found: string[] = [];
  const used = new Set<string>();
  const ordered = [...SKILL_NAMES].sort((a, b) => b.name.length - a.name.length);
  for (const entry of ordered) {
    const needle = entry.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:^|[^a-z0-9+#])${needle}(?=$|[^a-z0-9+#])`, "i");
    if (!pattern.test(haystack) || used.has(entry.name)) continue;
    used.add(entry.name);
    found.push(entry.name);
  }
  return found;
}

function addSkill(target: Record<SkillCategoryKey, string[]>, seen: Set<string>, category: SkillCategoryKey, skill: string) {
  const text = cleanText(skill);
  if (!isMeaningfulText(text)) return;
  const key = `${category}:${text.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  target[category].push(text);
}

function placeSkill(
  target: Record<SkillCategoryKey, string[]>,
  seen: Set<string>,
  raw: string,
  heading: SkillCategoryKey | null
) {
  const fromName = nameBuckets(raw);
  const buckets = fromName.length > 0 ? fromName : heading ? [heading] : ["other" as SkillCategoryKey];
  for (const bucket of buckets) addSkill(target, seen, bucket, raw);
}

function absorbProse(target: Record<SkillCategoryKey, string[]>, seen: Set<string>, text: string) {
  for (const name of findKnownSkills(text)) {
    for (const bucket of nameBuckets(name)) addSkill(target, seen, bucket, name);
  }
}

export function mapExtractedSkills(canonical: CanonicalResume): MappedSkills {
  const categories = {
    programming_languages: [],
    web: [],
    backend: [],
    frameworks: [],
    cloud: [],
    other: [],
  } as Record<SkillCategoryKey, string[]>;
  const seen = new Set<string>();
  const categorized = canonical.skills?.categorized || {};

  for (const [label, skills] of Object.entries(categorized)) {
    const heading = headingBucket(label);
    for (const skill of skills || []) placeSkill(categories, seen, skill, heading);
  }

  for (const item of canonical.skills?.evidence || []) {
    placeSkill(categories, seen, item.skill || item.normalized_skill || "", headingBucket(item.category || ""));
  }

  for (const skill of canonical.skills?.normalized || []) {
    placeSkill(categories, seen, skill, null);
  }

  for (const project of canonical.projects || []) {
    for (const token of [...(project.technologies || []), ...(project.frameworks || []), ...(project.tools || [])]) {
      placeSkill(categories, seen, token, null);
    }
    absorbProse(
      categories,
      seen,
      [project.original_description, project.implementation_details, project.candidate_contribution, project.objective]
        .filter(Boolean)
        .join("\n")
    );
  }

  const jobs = [
    ...(canonical.professional_experience || []).map((entry) => ({
      technologies: entry.technologies || [],
      text: [...(entry.responsibilities || []), ...(entry.achievements || []), ...(entry.measurable_results || []), entry.description || ""].join("\n"),
    })),
    ...(canonical.internship_experience || []).map((entry) => ({
      technologies: [...(entry.technologies || []), ...(entry.skills || [])],
      text: [...(entry.responsibilities || []), ...(entry.achievements || []), ...(entry.measurable_results || []), entry.description || ""].join("\n"),
    })),
  ];
  for (const job of jobs) {
    for (const token of job.technologies) placeSkill(categories, seen, token, null);
    absorbProse(categories, seen, job.text);
  }

  return {
    categories,
    preservedCount: SKILL_CATEGORY_KEYS.reduce((sum, key) => sum + categories[key].length, 0),
  };
}
