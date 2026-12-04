import taxonomyData from "./taxonomy.json";

export interface SkillDefinition {
  canonical: string;
  primaryCategory: string;
  secondaryCategories: string[];
  aliases: string[];
  parent?: string;
}

export interface NormalizedSkill {
  original: string;
  normalizedName: string;
  isKnown: boolean;
  definition?: SkillDefinition;
}

// Build fast lookup maps from the taxonomy
const aliasToSkillMap = new Map<string, SkillDefinition>();
const canonicalMap = new Map<string, SkillDefinition>();

// Explicit guard pairs: never let alias/prefix matching merge these distinct technologies
const DISTINCT_TECH_PAIRS = [
  ["java", "javascript"],
  ["react", "react native"],
  ["aws", "azure"],
  ["aws", "gcp"],
  ["azure", "gcp"],
  ["mysql", "mongodb"],
  ["c", "c++"],
  ["c", "c#"],
  ["c++", "c#"],
  ["sql", "nosql"],
];

for (const skill of taxonomyData.skills as SkillDefinition[]) {
  canonicalMap.set(skill.canonical.toLowerCase(), skill);
  for (const alias of skill.aliases) {
    aliasToSkillMap.set(alias.toLowerCase().trim(), skill);
  }
}

/**
 * Clean and standardize raw string before matching
 */
export function cleanRawSkill(raw: string): string {
  return raw
    .trim()
    .replace(/^[\s•\-\*▪▫#\d\.)]+/, "") // remove leading bullets or numbers
    .replace(/[\(\)\[\]]/g, " ") // replace brackets with space
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Normalizes an individual skill string to its canonical name.
 * Respects strict boundaries to never confuse distinct tech (e.g. Java vs JavaScript).
 */
export function normalizeSkillName(rawSkill: string): NormalizedSkill {
  const cleaned = cleanRawSkill(rawSkill);
  if (!cleaned) {
    return { original: rawSkill, normalizedName: "", isKnown: false };
  }

  const lower = cleaned.toLowerCase();

  // 1. Direct match on alias map
  if (aliasToSkillMap.has(lower)) {
    const def = aliasToSkillMap.get(lower)!;
    return {
      original: rawSkill.trim(),
      normalizedName: def.canonical,
      isKnown: true,
      definition: def,
    };
  }

  // 2. Direct match on canonical names
  if (canonicalMap.has(lower)) {
    const def = canonicalMap.get(lower)!;
    return {
      original: rawSkill.trim(),
      normalizedName: def.canonical,
      isKnown: true,
      definition: def,
    };
  }

  // 3. Exact word boundary match for multi-word or compound inputs
  // Check against all aliases, prioritizing longer alias matches first
  const sortedEntries = Array.from(aliasToSkillMap.entries()).sort(
    (a, b) => b[0].length - a[0].length
  );

  for (const [alias, def] of sortedEntries) {
    // Avoid short aliases like "c", "r", "go", "js", "ts" from loosely matching arbitrary words
    if (alias.length <= 2) {
      if (lower === alias) {
        return {
          original: rawSkill.trim(),
          normalizedName: def.canonical,
          isKnown: true,
          definition: def,
        };
      }
      continue;
    }

    // Guard against collision with distinct technologies
    const conflict = DISTINCT_TECH_PAIRS.some(
      ([a, b]) => (lower.includes(a) && alias === b) || (lower.includes(b) && alias === a)
    );
    if (conflict && lower !== alias) {
      continue;
    }

    // Use boundary pattern
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|\\b)${escaped}(\\b|$)`, "i");
    if (regex.test(lower)) {
      return {
        original: rawSkill.trim(),
        normalizedName: def.canonical,
        isKnown: true,
        definition: def,
      };
    }
  }

  // 4. Unknown skill: preserve capitalization/casing cleanly without hallucinating
  return {
    original: rawSkill.trim(),
    normalizedName: cleaned,
    isKnown: false,
  };
}

/**
 * Extracts raw skill items from potentially jumbled text or lists.
 * Handles commas, newlines, semicolons, bullets, and section headers.
 */
export function extractRawSkillItems(rawInput: string | string[]): string[] {
  const lines = Array.isArray(rawInput) ? rawInput : [rawInput];
  const items: string[] = [];

  for (const line of lines) {
    if (!line || typeof line !== "string") continue;

    // Remove headers like "Skills:", "Technical Skills:", "Core Competencies:"
    let cleanedLine = line.replace(
      /^(?:technical\s+skills?|core\s+competencies|skills?|technologies?|tools?)[:\-—–]\s*/i,
      ""
    );

    // If the line has an inline category like "Programming Languages: Python, Java"
    const colonIdx = cleanedLine.indexOf(":");
    if (colonIdx > 0 && colonIdx < 35) {
      cleanedLine = cleanedLine.slice(colonIdx + 1);
    }

    // Split by comma, semicolon, bullet symbols, pipes, or newlines
    const tokens = cleanedLine.split(/[\r\n,;•▪▫|]+/).map((t) => t.trim());
    for (const token of tokens) {
      const cleaned = cleanRawSkill(token);
      if (cleaned.length >= 1 && cleaned.length <= 80) {
        items.push(cleaned);
      }
    }
  }

  return items;
}

/**
 * Deduplicates a list of raw skills, returning unique normalized items while
 * tracking the original strings.
 */
export function deduplicateSkills(rawSkills: string[]): NormalizedSkill[] {
  const seenCanonical = new Set<string>();
  const results: NormalizedSkill[] = [];

  for (const raw of rawSkills) {
    const normalized = normalizeSkillName(raw);
    if (!normalized.normalizedName) continue;

    const lookupKey = normalized.normalizedName.toLowerCase();
    if (!seenCanonical.has(lookupKey)) {
      seenCanonical.add(lookupKey);
      results.push(normalized);
    }
  }

  return results;
}
