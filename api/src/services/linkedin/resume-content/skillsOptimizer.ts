import { SkillsOptimizationResult, SkillCategoryGroup } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { deduplicateSkillList } from "./skillsTaxonomy";
import { callGeminiJson } from "./geminiClient";

/**
 * Organizes and normalizes verified skills into LinkedIn categories and suggests relevant target additions.
 * Strictly deduplicates skills so no alias or variant appears twice.
 */
export const optimizeSkills = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<SkillsOptimizationResult> => {
  const role =
    targetRole ||
    structuredData.experience[0]?.role ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Software Engineer";

  const existingSkills = deduplicateSkillList(structuredData.skills.all);

  const prompt = `
Verified candidate profile:
- Target Role: ${role}
- Education: ${structuredData.education.map((e) => `${e.degree || "Degree"} at ${e.institution}`).join("; ") || "Technical Education"}
- Current Skills Indexed: ${existingSkills.length > 0 ? existingSkills.join(", ") : "None detected on resume"}
- Categorized Skills:
${JSON.stringify(structuredData.skills.categorized, null, 2)}

SITUATION:
${
  existingSkills.length === 0
    ? "The candidate does not have explicit technical skills listed on their resume. Recommend the core foundational skills for a " + role + " to populate their LinkedIn profile."
    : "Candidate has indexed skills."
}

TASK:
1. Normalize aliases and abbreviations (e.g. "JS" -> "JavaScript", "K8s" -> "Kubernetes", "Postgres" -> "PostgreSQL") while keeping canonical names.
2. Group skills into clean LinkedIn categories: "Core Languages", "Frontend & User Interface", "Backend & Databases", "Cloud, DevOps & Infrastructure", "Tools & Methodologies", "Interpersonal & Leadership".
3. Strictly DO NOT output duplicate skills or alias variants across or within categories (e.g. NEVER output both "React" and "React", NEVER output both "Tailwind" and "Tailwind CSS", NEVER output both "Express" and "Express", NEVER output both "CSS" and "CSS3"). Always use only the single canonical name.
4. Identify 5 to 7 HIGH-RELEVANCE skills for the target role "${role}" that the candidate should "consider adding IF they possess the capability".
5. Check for duplicates or redundant skill phrasing.

Return JSON in this schema:
{
  "verifiedSkills": [
    { "category": string, "skills": string[] }
  ],
  "suggestedSkillsToConsider": string[],
  "normalizedAliases": [
    { "original": string, "normalized": string }
  ],
  "relevanceExplanation": string,
  "duplicateWarnings": string[]
}
`;

  const aiResult = await callGeminiJson<SkillsOptimizationResult>(prompt, {
    systemInstruction:
      "You are a LinkedIn skills and search algorithm specialist. Strictly distinguish between verified candidate skills and suggested skills. Never output duplicate or overlapping skill variants (e.g. do not repeat both React and React.js).",
  });

  if (aiResult && aiResult.verifiedSkills && aiResult.verifiedSkills.length > 0) {
    const globalSeen = new Set<string>();
    aiResult.verifiedSkills = aiResult.verifiedSkills
      .map((group) => {
        const uniqueSkills = deduplicateSkillList(group.skills || []).filter((s) => {
          const key = s.toLowerCase();
          if (globalSeen.has(key)) return false;
          globalSeen.add(key);
          return true;
        });
        return {
          ...group,
          skills: uniqueSkills,
        };
      })
      .filter((g) => g.skills.length > 0);

    return aiResult;
  }

  // Fallback
  const verifiedCategories: SkillCategoryGroup[] = [
    {
      category: "Languages & Frameworks",
      skills: deduplicateSkillList([
        ...structuredData.skills.categorized.languages,
        ...structuredData.skills.categorized.frontend.slice(0, 4),
      ]),
    },
    {
      category: "Backend & Cloud Architecture",
      skills: deduplicateSkillList([
        ...structuredData.skills.categorized.backendAndDatabases,
        ...structuredData.skills.categorized.cloudAndDevOps,
      ]),
    },
    {
      category: "Tools & Engineering Practices",
      skills: deduplicateSkillList([
        ...structuredData.skills.categorized.toolsAndPlatforms,
        ...structuredData.skills.categorized.softSkills,
      ]),
    },
  ].filter((c) => c.skills.length > 0);

  const fallbackVerified =
    verifiedCategories.length > 0
      ? verifiedCategories
      : [
          {
            category: "Core Suggested Skills",
            skills: ["Python", "Java", "SQL", "Git", "Data Structures", "Algorithms"],
          },
        ];

  const suggested: string[] = [
    "System Architecture",
    "Microservices Design",
    "CI/CD Automation",
    "Performance Profiling",
    "API Security & OAuth",
  ].filter((s) => !existingSkills.includes(s));

  return {
    verifiedSkills: fallbackVerified,
    suggestedSkillsToConsider: suggested,
    normalizedAliases: [
      { original: "JS", normalized: "JavaScript" },
      { original: "TS", normalized: "TypeScript" },
      { original: "K8s", normalized: "Kubernetes" },
      { original: "Postgres", normalized: "PostgreSQL" },
    ],
    relevanceExplanation: `These skills directly align with the core technical expectations for a ${role}, optimizing keyword density for LinkedIn recruiter algorithms.`,
    duplicateWarnings: [],
  };
};
