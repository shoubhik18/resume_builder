import taxonomyData from "./taxonomy.json";
import { NormalizedSkill } from "./normalizer";

export interface ClassifiedSkill {
  skill: string;
  normalizedName: string;
  primaryCategory: string;
  secondaryCategories: string[];
  confidence: number;
  requiresReview?: boolean;
}

export type SkillCategoryMap = Record<string, ClassifiedSkill[]>;

const CONFIDENCE_TAXONOMY_EXACT = 0.99;
const CONFIDENCE_TAXONOMY_ALIAS = 0.98;
const CONFIDENCE_UNKNOWN = 0.45;
const FALLBACK_CATEGORY = "Other Technical Skills";

/**
 * Classifies a normalized skill into its primary and secondary categories,
 * with confidence score calculation.
 */
export function classifySkill(item: NormalizedSkill): ClassifiedSkill {
  if (item.isKnown && item.definition) {
    const isExact = item.original.toLowerCase() === item.definition.canonical.toLowerCase();
    return {
      skill: item.original,
      normalizedName: item.definition.canonical,
      primaryCategory: item.definition.primaryCategory,
      secondaryCategories: item.definition.secondaryCategories || [],
      confidence: isExact ? CONFIDENCE_TAXONOMY_EXACT : CONFIDENCE_TAXONOMY_ALIAS,
      requiresReview: false,
    };
  }

  // Check if any category keywords match the unknown skill (e.g. "... Framework", "... Database")
  const lower = item.normalizedName.toLowerCase();
  if (lower.includes("database") || lower.includes("dbms")) {
    return {
      skill: item.original,
      normalizedName: item.normalizedName,
      primaryCategory: "Databases",
      secondaryCategories: ["Computer Science Fundamentals"],
      confidence: 0.85,
      requiresReview: false,
    };
  }

  if (lower.includes("cloud") || lower.includes("aws") || lower.includes("azure")) {
    return {
      skill: item.original,
      normalizedName: item.normalizedName,
      primaryCategory: "Cloud & Cloud Platforms",
      secondaryCategories: [],
      confidence: 0.82,
      requiresReview: false,
    };
  }

  if (lower.includes("algorithm") || lower.includes("data structure")) {
    return {
      skill: item.original,
      normalizedName: item.normalizedName,
      primaryCategory: "Computer Science Fundamentals",
      secondaryCategories: ["Data Structures & Algorithms"],
      confidence: 0.92,
      requiresReview: false,
    };
  }

  // Safe fallback: Unknown skills go to "Other Technical Skills" with low confidence
  return {
    skill: item.original,
    normalizedName: item.normalizedName,
    primaryCategory: FALLBACK_CATEGORY,
    secondaryCategories: [],
    confidence: CONFIDENCE_UNKNOWN,
    requiresReview: true,
  };
}

/**
 * Groups classified skills into a category map.
 * Ensures:
 * 1. Only categories containing at least 1 skill are created (no empty categories).
 * 2. Skills are displayed under their primaryCategory.
 * 3. The category order adheres to the standard taxonomy order.
 */
export function groupSkillsByCategory(skills: ClassifiedSkill[]): SkillCategoryMap {
  const result: SkillCategoryMap = {};
  const standardCategories = taxonomyData.categories as string[];

  // Group by primary category
  for (const skill of skills) {
    const cat = skill.primaryCategory || FALLBACK_CATEGORY;
    if (!result[cat]) {
      result[cat] = [];
    }
    result[cat].push(skill);
  }

  // Sort categories according to taxonomy preference order, placing non-empty ones first
  const orderedResult: SkillCategoryMap = {};
  for (const cat of standardCategories) {
    if (result[cat] && result[cat].length > 0) {
      orderedResult[cat] = result[cat];
    }
  }

  // Append any extra category that wasn't in standardCategories (e.g. custom or fallback)
  for (const [cat, items] of Object.entries(result)) {
    if (!orderedResult[cat] && items.length > 0) {
      orderedResult[cat] = items;
    }
  }

  return orderedResult;
}
