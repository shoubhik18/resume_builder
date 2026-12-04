import { AboutOptimizationResult } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

export interface OptimizeAboutOptions {
  previousConcise?: string;
  previousDetailed?: string;
  temperature?: number;
}

/**
 * Generates elite, recruiter-tested first-person LinkedIn About summaries.
 * Designed with a high-converting 3-line hook (before LinkedIn's '...see more' truncation),
 * structured technical competencies, and an actionable call-to-action.
 * Supports distinct regeneration with alternative narrative angles.
 */
export const optimizeAbout = async (
  structuredData: StructuredResumeData,
  targetRole?: string,
  options?: OptimizeAboutOptions
): Promise<AboutOptimizationResult> => {
  const role =
    targetRole?.trim() ||
    structuredData.experience[0]?.role?.trim() ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Software Engineer";

  // Prioritize and categorize skills
  const categorized = structuredData.skills.categorized;
  const languages = categorized?.languages?.join(", ") || "";
  const frontend = categorized?.frontend?.join(", ") || "";
  const backend = categorized?.backendAndDatabases?.join(", ") || "";
  const cloud = categorized?.cloudAndDevOps?.join(", ") || "";
  const domain = categorized?.domainSpecialties?.join(", ") || "";
  const topSkills = structuredData.skills.all.slice(0, 10).join(", ");

  const company = structuredData.experience[0]?.company || "";
  const educationList = structuredData.education
    .map((ed) => `${ed.degree || "Degree"} from ${ed.institution}`)
    .filter(Boolean)
    .join("; ");

  // Extract work history with concrete highlights & metrics
  const experienceHistory =
    structuredData.experience.length > 0
      ? structuredData.experience
          .map((e) => {
            const highlightsStr = e.highlights?.length
              ? ` [Highlights: ${e.highlights.slice(0, 3).join(" | ")}]`
              : "";
            return `${e.role} at ${e.company} (${e.startDate || ""} - ${e.endDate || ""})${highlightsStr}`;
          })
          .join("\n- ")
      : "No corporate work experience listed on resume";

  // Extract projects with technologies
  const projectsList =
    structuredData.projects.length > 0
      ? structuredData.projects
          .map(
            (p) =>
              `${p.name}${p.technologies?.length ? ` (${p.technologies.slice(0, 4).join(", ")})` : ""}: ${
                p.description || "Full-stack application"
              }`
          )
          .join("; ")
      : "Personal / Open-source software projects";

  // Build regeneration instructions if prior content exists
  const isRegeneration = !!(options?.previousConcise || options?.previousDetailed);
  const regenerationBlock = isRegeneration
    ? `
CRITICAL REGENERATION DIRECTIVE:
The user specifically requested a FRESH, DIFFERENT, high-impact version.
You MUST write with a completely distinct opening hook, narrative rhythm, and thematic angle.
DO NOT REPEAT the phrasing, opening line, or cadence of these previous versions:
PREVIOUS CONCISE (DO NOT COPY OR REPEAT):
"${options?.previousConcise || ""}"

PREVIOUS DETAILED (DO NOT COPY OR REPEAT):
"${options?.previousDetailed || ""}"
`
    : "";

  const prompt = `
You are an elite LinkedIn Executive Ghostwriter and Recruiter Branding Strategist.
Create two high-impact, authentic LinkedIn "About" summaries strictly in FIRST PERSON ("I", "my") for the candidate facts below.

CANDIDATE FACTS:
- Target / Primary Role: "${role}"
- Experience History:
- ${experienceHistory}
- Technical Stack:
  * Languages: ${languages || "TypeScript, JavaScript"}
  * Frontend & UI: ${frontend || "React.js, Next"}
  * Backend & Databases: ${backend || "Node.js, PostgreSQL"}
  * Cloud & DevOps: ${cloud || "Docker, AWS"}
  * Domain Specialties: ${domain || "Scalable Web Systems"}
- Top Skills: ${topSkills || "Software Engineering, Cloud Architecture"}
- Education: ${educationList || "Higher Education"}
- Projects: ${projectsList}
- Existing Summary: ${structuredData.summary || "None provided"}
${regenerationBlock}

CRITICAL LINKEDIN ABOUT RULES:
1. THE 3-LINE "SEE MORE" HOOK:
   - On desktop and mobile, LinkedIn cuts off the About section after the first 2-3 lines (~200 characters).
   - The opening sentence MUST be a compelling, confident identity hook stating what you engineer and the tangible impact you deliver.
   - STRICTLY FORBIDDEN CLICHÉS: "I am a passionate...", "As a dedicated...", "I am an enthusiastic...", "I thrive on...", "A results-oriented professional...", "Currently seeking new opportunities...".
   - Start directly with an authoritative, value-focused statement.

2. CONCISE VARIANT (120 - 180 words):
   - Fast, high-retention read designed for mobile screens and busy technical recruiters.
   - Flow:
     * Line 1-2: High-impact opening hook and core engineering focus.
     * Line 3-5: Key tech stacks mastered, architectures built, and concrete problem-solving impact.
     * Line 6: Direct professional call-to-action (inviting technical discussion, collaboration, or recruiter outreach).

3. DETAILED STORY NARRATIVE (260 - 360 words):
   - Rich, authentic career narrative with clean paragraph spacing and bullet points for effortless readability:
     * Paragraph 1 (The Hook & Identity): Who I am, engineering approach, and core domain focus.
     * Section 2 (Core Competencies & Stack): Formatted bullet points grouping technical mastery (e.g. • Architecture & Backend, • Frontend & User Experience, • Cloud & Reliability).
     * Section 3 (Proven Impact & Problem-Solving): Grounded in candidate's actual projects or work achievements.
     * Paragraph 4 (Let's Connect): Warm, professional networking call-to-action.

4. 100% FACTUAL GROUNDING:
   - Ground every statement in verified facts from the candidate's history. Do not invent unearned metrics, false employers, or unmentioned certifications.

Return strict JSON conforming to this schema:
{
  "score": number (85-98),
  "strengths": string[],
  "weaknesses": string[],
  "conciseVariant": string,
  "detailedVariant": string,
  "missingInformationQuestions": string[]
}
`;

  const effectiveTemperature = options?.temperature ?? (isRegeneration ? 0.7 : 0.45);

  const aiResult = await callGeminiJson<AboutOptimizationResult>(prompt, {
    systemInstruction:
      "You are an elite LinkedIn profile ghostwriter for senior tech talent. You write compelling, fluff-free first-person professional summaries that command recruiter attention. You never use corporate clichés like 'passionate', 'results-driven', or 'go-getter'.",
    temperature: effectiveTemperature,
  });

  if (aiResult && aiResult.conciseVariant && aiResult.detailedVariant) {
    return aiResult;
  }

  // High-impact deterministic fallbacks
  const primarySkillsStr = topSkills || "TypeScript, React, Node.js, Cloud APIs";
  const currentCompanyStr = company ? ` at ${company}` : "";

  const conciseFallback = `I am a ${role} focused on engineering resilient, high-performance web systems and developer-friendly architectures. My core toolkit spans ${primarySkillsStr}. Throughout my work${currentCompanyStr}, I prioritize clean code design, sub-second latency, and scalable systems that solve tangible business challenges. Always open to connecting with engineering teams, tech leaders, and collaborators building ambitious products.`;

  const detailedFallback = `I am a ${role} dedicated to designing and scaling dependable, modern software platforms. My approach centers on writing clean, modular code and turning complex product requirements into robust, high-performance architectures.

What I Build & Core Proficiencies:
• Full-Stack Architecture: ${backend || "Node.js, Express, RESTful APIs & SQL Databases"}
• Modern Frontend: ${frontend || "React.js, Next.js, TypeScript & Component Architecture"}
• Cloud & Infrastructure: ${cloud || "Docker, CI/CD Pipelines & Cloud Services"}

${
  company
    ? `In my role at ${company}, I contribute to core feature delivery, reliable backend integrations, and responsive user experiences.`
    : educationList
    ? `With my background from ${educationList}, I combine strong computer science principles with hands-on full-stack development.`
    : "I focus on delivering end-to-end applications that prioritize security, maintainability, and exceptional user experience."
}

I enjoy discussing system design, open-source engineering, and scalable web solutions. Let's connect or reach out to collaborate!`;

  return {
    score: structuredData.summary ? 92 : 86,
    strengths: [
      "Leads with an authoritative, fluff-free hook visible before LinkedIn's '...see more' cutoff",
      "Organized into clean, scannable technical competency groups",
      "Features an engaging, professional call-to-action for recruiters and peers",
    ],
    weaknesses: [
      "Can be further elevated by incorporating specific team velocity or quantified scale metrics",
    ],
    conciseVariant: conciseFallback,
    detailedVariant: detailedFallback,
    missingInformationQuestions: [
      "What is the largest scale, user count, or request volume of applications you have deployed?",
      "Can you share any concrete percentage speedups or efficiency gains achieved in your recent projects?",
    ],
  };
};
