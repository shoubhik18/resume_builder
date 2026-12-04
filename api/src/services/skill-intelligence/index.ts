import {
  extractRawSkillItems,
  deduplicateSkills,
  normalizeSkillName,
  cleanRawSkill,
} from "./normalizer";
import {
  classifySkill,
  ClassifiedSkill,
  groupSkillsByCategory,
  SkillCategoryMap,
} from "./classifier";
import {
  analyzeSkillEvidence,
  SkillWithEvidence,
  ResumeSectionContext,
  EvidenceStrength,
} from "./evidence-analyzer";

export * from "./normalizer";
export * from "./classifier";
export * from "./evidence-analyzer";

export interface SkillCategoryGroup {
  category: string;
  skills: Array<{
    name: string;
    original: string;
    confidence: number;
    evidenceStrength: EvidenceStrength;
    requiresReview?: boolean;
    secondaryCategories?: string[];
    evidenceCount: number;
  }>;
}

export interface SkillProfile {
  categories: SkillCategoryGroup[];
  skillsByCategory: Record<
    string,
    Array<{
      name: string;
      confidence: number;
      evidenceStrength: EvidenceStrength;
    }>
  >;
  summary: {
    totalSkills: number;
    demonstratedSkills: number;
    unverifiedSkills: number;
    evidenceRatio: number;
    isUnorganizedSingleList: boolean;
    organizationRecommendation?: string;
  };
  allSkills: SkillWithEvidence[];
}

/**
 * Checks if raw skills lines represent an unorganized single list
 * (i.e. no internal category delimiters like "Languages:", "Frontend:", etc.)
 */
export function checkIsUnorganizedSingleList(rawInput: string | string[]): boolean {
  const lines = Array.isArray(rawInput) ? rawInput : [rawInput];
  if (lines.length === 0) return false;

  let hasExplicitSubheadings = false;
  let totalSkillCount = 0;

  for (const line of lines) {
    if (!line) continue;
    // Check if line starts with a specific technical category heading (e.g. "Languages:", "Databases:")
    const match = line.match(
      /^(?:programming(?:\s+languages)?|frontend|backend|databases?|cloud|devops|tools|fundamentals|frameworks|web)[:\-—]/i
    );
    if (match) {
      hasExplicitSubheadings = true;
    }
    const tokens = line.split(/[,;•|]+/).filter((t) => t.trim().length > 1);
    totalSkillCount += tokens.length;
  }

  // If candidate has 5+ skills but no sub-categories, it is an unorganized single list
  return !hasExplicitSubheadings && totalSkillCount >= 5;
}

/**
 * Main intelligence pipeline:
 * Raw Skills -> Extraction -> Normalization -> Classification ->
 * Category Assignment -> Duplicate Detection -> Evidence Matching -> Structured Profile
 */
export function analyzeResumeSkills(
  rawInput: string | string[],
  context: ResumeSectionContext = {}
): SkillProfile {
  // 1. Extract raw items from potentially messy strings/lines
  const rawItems = extractRawSkillItems(rawInput);

  // 2. Normalization & duplicate removal
  const normalizedItems = deduplicateSkills(rawItems);

  // 3. Classification against taxonomy with confidence scoring
  const classifiedSkills: ClassifiedSkill[] = normalizedItems.map(classifySkill);

  // 4. Evidence matching against experience, projects, education, certs
  const skillsWithEvidence: SkillWithEvidence[] = analyzeSkillEvidence(
    classifiedSkills,
    context
  );

  // 5. Group by primary category
  const categoryMap: SkillCategoryMap = groupSkillsByCategory(skillsWithEvidence);

  // Build structured groups
  const categories: SkillCategoryGroup[] = [];
  const skillsByCategory: Record<
    string,
    Array<{
      name: string;
      confidence: number;
      evidenceStrength: EvidenceStrength;
    }>
  > = {};

  for (const [catName, items] of Object.entries(categoryMap)) {
    if (items.length === 0) continue; // Do NOT show empty categories

    const mappedSkills = items.map((item) => {
      const withEv = item as SkillWithEvidence;
      return {
        name: item.normalizedName,
        original: item.skill,
        confidence: item.confidence,
        evidenceStrength: withEv.evidenceStrength || "weak",
        requiresReview: item.requiresReview,
        secondaryCategories: item.secondaryCategories,
        evidenceCount: withEv.evidence ? withEv.evidence.length : 0,
      };
    });

    categories.push({
      category: catName,
      skills: mappedSkills,
    });

    skillsByCategory[catName] = mappedSkills.map((s) => ({
      name: s.name,
      confidence: s.confidence,
      evidenceStrength: s.evidenceStrength,
    }));
  }

  // Compute summary stats
  const totalSkills = skillsWithEvidence.length;
  const demonstratedSkills = skillsWithEvidence.filter(
    (s) => s.evidenceStrength === "strong" || s.evidenceStrength === "medium"
  ).length;
  const unverifiedSkills = totalSkills - demonstratedSkills;
  const evidenceRatio = totalSkills > 0 ? Math.round((demonstratedSkills / totalSkills) * 100) : 0;

  const isUnorganizedSingleList = checkIsUnorganizedSingleList(rawInput);
  let organizationRecommendation: string | undefined;

  if (isUnorganizedSingleList) {
    const topCategories = categories.slice(0, 6).map((c) => c.category);
    const catListStr =
      topCategories.length > 0
        ? topCategories.join(", ")
        : "Programming Languages, Frontend & Web, Databases, Cloud, Version Control, and Computer Science Fundamentals";
    organizationRecommendation = `Your technical skills are currently presented as a single list. Consider grouping them into categories such as ${catListStr} to improve readability and ATS interpretation.`;
  }

  return {
    categories,
    skillsByCategory,
    summary: {
      totalSkills,
      demonstratedSkills,
      unverifiedSkills,
      evidenceRatio,
      isUnorganizedSingleList,
      organizationRecommendation,
    },
    allSkills: skillsWithEvidence,
  };
}
