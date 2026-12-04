import { HeadlineOptimizationResult, HeadlineVariant } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

/**
 * Generates elite, recruiter-optimized LinkedIn headlines designed for the LinkedIn Recruiter
 * Search Algorithm (RPS) and Boolean keyword indexing.
 * Eliminates generic corporate fluff and ensures high keyword density and front-loaded job titles.
 */
export const optimizeHeadline = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<HeadlineOptimizationResult> => {
  // Determine primary standard role title
  const primaryRole =
    targetRole?.trim() ||
    structuredData.experience[0]?.role?.trim() ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Software Engineer";

  // Aggregate and prioritize high-signal verified technical skills
  const categorized = structuredData.skills.categorized;
  const prioritizedSkills: string[] = [];

  if (categorized) {
    if (categorized.languages?.length) prioritizedSkills.push(...categorized.languages);
    if (categorized.frontend?.length) prioritizedSkills.push(...categorized.frontend);
    if (categorized.backendAndDatabases?.length) prioritizedSkills.push(...categorized.backendAndDatabases);
    if (categorized.cloudAndDevOps?.length) prioritizedSkills.push(...categorized.cloudAndDevOps);
    if (categorized.toolsAndPlatforms?.length) prioritizedSkills.push(...categorized.toolsAndPlatforms);
    if (categorized.domainSpecialties?.length) prioritizedSkills.push(...categorized.domainSpecialties);
  }

  // Deduplicate case-insensitively while preserving original casing
  const seenSkills = new Set<string>();
  const verifiedTechList: string[] = [];

  for (const skill of [...prioritizedSkills, ...(structuredData.skills.all || [])]) {
    const trimmed = skill.trim();
    const lower = trimmed.toLowerCase();
    if (trimmed && !seenSkills.has(lower)) {
      seenSkills.add(lower);
      verifiedTechList.push(trimmed);
    }
  }

  const topSkillsStr = verifiedTechList.slice(0, 10).join(", ");
  const company = structuredData.experience[0]?.company || "";
  const educationSummary = structuredData.education
    .map((e) => `${e.degree || "Degree"} at ${e.institution}`)
    .filter(Boolean)
    .join("; ");

  // Extract measurable highlights or metrics from experience highlights
  const metricHighlights = structuredData.experience
    .flatMap((e) => e.highlights || [])
    .filter((h) =>
      /[\d]+%|[\d]+k|[\d]+m|\$[\d]+|\bscale\b|\blatency\b|\boptimized\b|\baccelerated\b|\blaunched\b|\barchitected\b/i.test(
        h
      )
    )
    .slice(0, 3)
    .join(" | ");

  const prompt = `
You are an expert LinkedIn Recruiter Algorithm (RPS) and Technical SEO specialist.
Generate 4 high-ranking, high-converting LinkedIn headline variants strictly tailored to the verified candidate data below.

CANDIDATE FACTS:
- Target / Primary Role Title: "${primaryRole}"
- Current / Most Recent Company: "${company || "Independent / Open to Opportunities"}"
- Verified Technical Stack: ${topSkillsStr || "TypeScript, React, Node.js, PostgreSQL, Cloud Systems"}
- Quantified Highlights / Metrics: ${metricHighlights || "Built scalable applications, optimized performance"}
- Work Experience Count: ${structuredData.experience.length} roles
- Education: ${educationSummary || "Higher Education"}

CRITICAL LINKEDIN SEO & ALGORITHM RULES:
1. FRONT-LOAD THE PRIMARY TITLE (FIRST 40-50 CHARACTERS):
   - LinkedIn truncates headlines after 40-60 characters in mobile app feeds, connection notifications, search snippets, and comment threads.
   - The headline MUST start immediately with the exact standardized target title (e.g. "${primaryRole}").
   - NEVER start with adjectives, filler, or fluff (e.g., "Passionate", "Aspiring", "Experienced", "Helping").

2. STRICTLY FORBIDDEN GENERIC FLUFF & BUZZWORDS:
   - ABSOLUTELY BANNED: "Passionate", "Aspiring", "Motivated", "Hard-working", "Results-driven", "Problem Solver", "Go-getter", "Tech enthusiast", "Transforming businesses", "Helping companies scale", "Innovative professional", "Looking for new opportunities", "Seeking challenges", "Self-starter", "Ninja", "Rockstar", "Guru".
   - NEVER use hollow marketing claims like "Building scalable solutions" or "Empowering clients" without naming the specific technology, architecture, or verifiable metric.
   - Every single word must either be an exact searchable keyword or a concrete metric/specialization.

3. RECRUITER SEARCH OPERATOR & BOOLEAN DENSITY:
   - Technical sourcers search for exact terms: e.g. ("React" OR "Next") AND ("TypeScript") AND ("Node").
   - Separate tokens cleanly using standard pipes (" | ") or middle dots (" • ").
   - Include 3 to 6 exact technologies and frameworks directly matching the candidate's verified skills.

4. 4 MANDATORY HEADLINE ARCHETYPES:
   - "Role & Specialization":
     Formula: [Exact Target Title] | [Core 3-4 Tech Stack Keywords] | [Specialization / Sub-Domain]
     Example: ${primaryRole} | React.js, TypeScript, Node.js, Next.js | Cloud Architecture & Microservices
   - "Value & Impact":
     Formula: [Exact Target Title] | [Core Tech Stack] | [Quantified Achievement, Scale, or Business Metric]
     Example: ${primaryRole} | React, Node.js, PostgreSQL | Engineered Web Platforms Serving 100K+ Users
   - "Domain & Tech Keywords":
     Formula: Maximum Boolean Search Keyword Density (Exact Title • Tool 1 • Tool 2 • Tool 3 • Tool 4 • Tool 5 • Cloud/Platform)
     Example: ${primaryRole} • React.js • Next.js • TypeScript • Node.js • Express • PostgreSQL • Docker • AWS
   - "Executive / Creative":
     Formula: [Lead/Senior/Target Title] | [Architecture & Engineering Discipline] | [Domain/Industry Specialty] | [Core Stack]
     Example: Senior ${primaryRole} | Scalable Web Architecture & Systems Design | High-Performance APIs | TypeScript, Node.js, AWS

5. CHARACTER LIMIT:
   - Keep all variants between 90 and 190 characters (strictly under LinkedIn's 220 limit).
   - Ensure "characterCount" matches the exact length of "title".

Return strict JSON conforming to this schema:
{
  "score": number (80-98 based on keyword density and search readiness),
  "strengths": string[],
  "issues": string[],
  "keywordRationale": string,
  "variants": [
    {
      "title": string,
      "type": "Role & Specialization" | "Value & Impact" | "Domain & Tech Keywords" | "Executive / Creative",
      "rationale": string,
      "characterCount": number
    }
  ]
}
`;

  const aiResult = await callGeminiJson<HeadlineOptimizationResult>(prompt, {
    systemInstruction:
      "You are an elite LinkedIn SEO and Boolean Search Optimization Specialist. You engineer high-ranking, recruiter-focused headlines that maximize search appearances in LinkedIn Recruiter. You strictly enforce exact keyword matching, eliminate generic corporate fluff, and front-load high-intent target titles.",
    temperature: 0.2,
  });

  if (aiResult && aiResult.variants && aiResult.variants.length > 0) {
    // Recalculate character counts accurately to ensure exact precision
    aiResult.variants = aiResult.variants.map((v) => ({
      ...v,
      characterCount: v.title ? v.title.length : 0,
    }));
    return aiResult;
  }

  // High-converting SEO deterministic fallbacks
  const top4Skills = verifiedTechList.slice(0, 4).join(", ") || "TypeScript, React, Node.js, Cloud APIs";
  const top6SkillsTokens = verifiedTechList.slice(0, 6).join(" • ") || "TypeScript • React.js • Node.js • PostgreSQL • Docker • AWS";
  const primaryStackShort = verifiedTechList.slice(0, 3).join(", ") || "Full Stack Systems";

  const fallbackVariants: HeadlineVariant[] = [
    {
      title: `${primaryRole} | ${top4Skills} | Cloud-Native Systems & Architecture`,
      type: "Role & Specialization",
      rationale:
        "Front-loads the exact target role for mobile truncation safety and embeds top 4 searchable technical competencies for recruiter boolean indexing.",
      characterCount: `${primaryRole} | ${top4Skills} | Cloud-Native Systems & Architecture`.length,
    },
    {
      title: `${primaryRole} | ${primaryStackShort} | Engineering Scalable, High-Availability Web Platforms`,
      type: "Value & Impact",
      rationale:
        "Pairs core technology keywords with a clear systems engineering value proposition to attract hiring managers seeking scale and reliability.",
      characterCount:
        `${primaryRole} | ${primaryStackShort} | Engineering Scalable, High-Availability Web Platforms`.length,
    },
    {
      title: `${primaryRole} • ${top6SkillsTokens}`,
      type: "Domain & Tech Keywords",
      rationale:
        "High-density SEO Boolean keyword string designed to maximize matches on LinkedIn Recruiter search filters across multiple technical proficiencies.",
      characterCount: `${primaryRole} • ${top6SkillsTokens}`.length,
    },
    {
      title: `${primaryRole} | Software Architecture & Systems Design | Distributed Systems | ${primaryStackShort}`,
      type: "Executive / Creative",
      rationale:
        "Positions the candidate as an architecture-minded engineer with senior technical acumen and domain specialization.",
      characterCount:
        `${primaryRole} | Software Architecture & Systems Design | Distributed Systems | ${primaryStackShort}`.length,
    },
  ];

  return {
    score: verifiedTechList.length >= 5 ? 94 : 85,
    strengths: [
      `Front-loads "${primaryRole}" to avoid mobile feed and search snippet truncation (40-60 character cutoff)`,
      `Embeds high-intent Boolean search tokens: ${top4Skills}`,
      "Eliminates empty fluff phrases and maximizes technical keyword density within LinkedIn's 220 character limit",
    ],
    issues: [
      "Avoid vague adjectives like 'passionate' or 'results-driven' which waste character space and provide 0 SEO value",
      "Ensure your primary target title matches the exact job title sourcers type into recruiter filters",
    ],
    keywordRationale:
      "LinkedIn Recruiter ranks headlines with the highest keyword relevance weight. Combining an exact standardized job title with discrete technical tokens separated by '|' or '•' ensures maximum search impression frequency.",
    variants: fallbackVariants,
  };
};
