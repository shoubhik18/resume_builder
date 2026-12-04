import { ExperienceOptimizationResult, OptimizedExperienceItem } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

/**
 * Rewrites work experience bullets into concise, achievement-driven statements with strong action verbs.
 * If work experience is missing, suggests recommended project/academic experience entries tailored to candidate's skills and profile.
 */
export const optimizeExperience = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<ExperienceOptimizationResult> => {
  const role =
    targetRole ||
    structuredData.experience[0]?.role ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Software Engineer";

  const hasExperience = structuredData.experience && structuredData.experience.length > 0;
  const topSkills = structuredData.skills.all.slice(0, 10).join(", ");
  const educationSummary = structuredData.education
    .map((e) => `${e.degree || "Degree"} at ${e.institution}`)
    .join("; ");
  const projectsSummary = structuredData.projects.map((p) => p.name).join(", ");

  let prompt = "";

  if (hasExperience) {
    prompt = `
Verified work experience entries:
${JSON.stringify(structuredData.experience, null, 2)}
Target Role: ${role}

TASK:
For EACH role:
1. Analyze the clarity, impact, and action verb strength of the raw bullets.
2. Rewrite each bullet using Google's high-impact format: Action Verb + Technical Context + Result/Contribution.
3. STRICT RULE: DO NOT FABRICATE NUMBERS, revenue, percentage increases, or user counts not present in the original input. If a bullet lacks metrics, preserve the exact factual scope and add a targeted question asking the user for their real impact numbers.
4. Keep each role separate. Do not merge companies or timeframes.

Return JSON in this schema:
{
  "roles": [
    {
      "company": string,
      "role": string,
      "dates": string,
      "analysis": string,
      "improvedBullets": [
        {
          "original": string,
          "improved": string,
          "actionVerb": string,
          "evidenceRef": string
        }
      ],
      "missingMetricQuestions": string[]
    }
  ]
}
`;
  } else {
    prompt = `
Candidate Profile:
- Target Role: ${role}
- Verified Skills: ${topSkills || "Programming, Web Development, Problem Solving"}
- Education: ${educationSummary || "Higher Education"}
- Projects: ${projectsSummary || "Technical Projects"}

SITUATION:
The candidate does not have corporate work experience listed on their resume (e.g. recent graduate, student, or career transition).

TASK:
Based on their target role ("${role}") and verified skills (${topSkills || "core technical competencies"}), suggest 1 to 2 recommended practical experience entries that the candidate can legitimately showcase on their LinkedIn profile (e.g., "Independent Developer / Project Contributor" or "Academic Project Lead").
1. Frame the bullets using Google's XYZ formula: Action Verb + Technical Context/Tool + Measurable Outcome.
2. DO NOT invent fake corporate employers. Frame them transparently as "Independent Engineering & Open-Source Projects" or "Capstone Development".
3. Formulate targeted questions asking the user for their actual contributions, features delivered, and metrics.

Return JSON in this schema:
{
  "roles": [
    {
      "company": string,
      "role": string,
      "dates": string,
      "analysis": string,
      "improvedBullets": [
        {
          "original": string,
          "improved": string,
          "actionVerb": string,
          "evidenceRef": string
        }
      ],
      "missingMetricQuestions": string[]
    }
  ]
}
`;
  }

  const aiResult = await callGeminiJson<ExperienceOptimizationResult>(prompt, {
    systemInstruction:
      "You are a technical resume and LinkedIn coach. Strictly preserve factual boundaries. When suggesting starter or project experience for entry-level candidates, clearly identify them as independent or academic projects without inventing fake companies.",
  });

  if (aiResult && aiResult.roles && aiResult.roles.length > 0) {
    return aiResult;
  }

  // Fallback
  if (hasExperience) {
    const fallbackRoles: OptimizedExperienceItem[] = structuredData.experience.map((exp) => {
      const dates = `${exp.startDate || "Date N/A"} – ${exp.endDate || "Present"}`;
      const improvedBullets = exp.highlights.map((bullet) => {
        const cleanBullet = bullet.replace(/^[•·\-\*]\s*/, "");
        const firstWord = cleanBullet.split(/\s+/)[0] || "Engineered";
        const actionVerb = /^(built|developed|created|worked|managed|did)/i.test(firstWord)
          ? "Architected and delivered"
          : firstWord;

        const improved = cleanBullet.startsWith(actionVerb)
          ? cleanBullet
          : `${actionVerb} ${cleanBullet.charAt(0).toLowerCase() + cleanBullet.slice(1)}`;

        return {
          original: cleanBullet,
          improved,
          actionVerb,
          evidenceRef: `Page ${exp.evidence.pageNumber || 1}`,
        };
      });

      return {
        company: exp.company,
        role: exp.role,
        dates,
        analysis: `Strong foundation of technical contributions at ${exp.company}. Can be elevated with quantified metrics on performance and scale.`,
        improvedBullets:
          improvedBullets.length > 0
            ? improvedBullets
            : [
                {
                  original: "Core engineering responsibilities",
                  improved: `Delivered key engineering initiatives and maintained scalable services at ${exp.company}`,
                  actionVerb: "Delivered",
                  evidenceRef: `Page ${exp.evidence.pageNumber || 1}`,
                },
              ],
        missingMetricQuestions: [
          `What quantifiable performance or efficiency improvements resulted from your work at ${exp.company}?`,
          `How many engineers, stakeholders, or users were impacted by the features you delivered at ${exp.company}?`,
        ],
      };
    });

    return { roles: fallbackRoles };
  } else {
    return {
      roles: [
        {
          company: "Independent / Academic Projects",
          role: `Aspiring ${role} (Project Contributor)`,
          dates: "Recent",
          analysis:
            "Since no corporate experience was listed, this recommended template demonstrates how to structure technical projects as high-impact experience entries on LinkedIn.",
          improvedBullets: [
            {
              original: `Built applications using ${topSkills || "modern technologies"}`,
              improved: `Architected and deployed full-stack software solutions leveraging ${
                topSkills || "core programming frameworks"
              }, implementing clean code standards and responsive design`,
              actionVerb: "Architected",
              evidenceRef: "Profile Skills & Education",
            },
            {
              original: "Solved algorithmic challenges and maintained repositories",
              improved: `Engineered modular application components and optimized database schemas, ensuring data integrity and query efficiency`,
              actionVerb: "Engineered",
              evidenceRef: "Profile Skills & Education",
            },
          ],
          missingMetricQuestions: [
            "What was the primary goal or user problem solved in your most recent project?",
            "Can you link a GitHub repository or deployment URL demonstrating your code quality?",
          ],
        },
      ],
    };
  }
};
