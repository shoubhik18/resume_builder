import { ProjectOptimizationResult, OptimizedProjectItem } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

/**
 * Optimizes technical project presentations using the Problem-Solution-Contribution structure.
 * If projects are missing, suggests high-impact portfolio projects tailored to candidate's skills and target role.
 */
export const optimizeProjects = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<ProjectOptimizationResult> => {
  const role =
    targetRole ||
    structuredData.experience[0]?.role ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Software Engineer";

  const hasProjects = structuredData.projects && structuredData.projects.length > 0;
  const topSkills = structuredData.skills.all.slice(0, 10).join(", ");
  const educationSummary = structuredData.education
    .map((e) => `${e.degree || "Degree"} at ${e.institution}`)
    .join("; ");

  let prompt = "";

  if (hasProjects) {
    prompt = `
Verified candidate projects:
${JSON.stringify(structuredData.projects, null, 2)}
Target Role: ${role}

TASK:
For each project:
1. Clarify the core Problem being solved.
2. Formulate the technical Solution and architecture.
3. Highlight the candidate's exact Contribution.
4. List recommended keywords for LinkedIn project visibility.
5. Formulate questions for missing details (e.g. live demo links or user scale).
Strictly DO NOT fabricate fake deployment metrics or user counts.

Return JSON in this schema:
{
  "projects": [
    {
      "name": string,
      "problem": string,
      "solution": string,
      "contribution": string,
      "technologies": string[],
      "recommendedKeywords": string[],
      "missingDetailsQuestions": string[]
    }
  ]
}
`;
  } else {
    prompt = `
Candidate Profile Facts:
- Target Role: ${role}
- Verified Skills: ${topSkills || "Software Development, Databases, Web Technologies"}
- Education: ${educationSummary || "Higher Education"}

SITUATION:
The candidate does not have explicit technical projects listed on their resume.

TASK:
Based on their target role ("${role}") and verified skills (${topSkills || "core technical proficiencies"}), suggest 2 to 3 high-impact, industry-standard portfolio projects that the candidate should build or showcase on LinkedIn to attract recruiters.
For EACH project:
1. Provide a realistic, compelling project name.
2. Define the real-world Problem being solved.
3. Formulate the technical Solution and architecture using their skills.
4. Detail the candidate's recommended Contribution and key technical highlights.
5. List the specific technologies to use.
6. Provide recommended LinkedIn SEO keywords.
7. Formulate 2 questions to help the candidate personalize or implement the project.

Return JSON in this schema:
{
  "projects": [
    {
      "name": string,
      "problem": string,
      "solution": string,
      "contribution": string,
      "technologies": string[],
      "recommendedKeywords": string[],
      "missingDetailsQuestions": string[]
    }
  ]
}
`;
  }

  const aiResult = await callGeminiJson<ProjectOptimizationResult>(prompt, {
    systemInstruction:
      "You are a technical portfolio strategist. Present projects cleanly and authentically without inventing fictitious user stats.",
  });

  if (aiResult && aiResult.projects && aiResult.projects.length > 0) {
    return aiResult;
  }

  // Fallback
  if (hasProjects) {
    const fallbackProjects: OptimizedProjectItem[] = structuredData.projects.map((proj) => ({
      name: proj.name,
      problem: `Addressing performance, user workflow, and modular scalability in modern applications.`,
      solution: proj.description || `Built full-stack application leveraging ${proj.technologies.join(", ") || "modern web technologies"}.`,
      contribution: `Architected backend endpoints, integrated database schema, and implemented responsive frontend interfaces.`,
      technologies: proj.technologies.length > 0 ? proj.technologies : ["Full Stack", "TypeScript", "Node"],
      recommendedKeywords: ["Full Stack Engineering", "Clean Architecture", "API Integration"],
      missingDetailsQuestions: [
        `Do you have a live demo or GitHub repository link for "${proj.name}"?`,
        `What were the key technical hurdles you overcame while building "${proj.name}"?`,
      ],
    }));

    return { projects: fallbackProjects };
  } else {
    return {
      projects: [
        {
          name: "Scalable Task & Workflow Management API",
          problem:
            "Teams require low-latency task tracking with authentication, rate limiting, and real-time state synchronization.",
          solution: `Engineered a modular RESTful backend utilizing ${topSkills || "Node.js, PostgreSQL, and Express"}, featuring JWT-based authentication and secure query design.`,
          contribution:
            "Designed database schemas, authored end-to-end unit tests, and documented interactive API contracts.",
          technologies: structuredData.skills.all.slice(0, 4).length > 0 ? structuredData.skills.all.slice(0, 4) : ["Node", "SQL", "Git"],
          recommendedKeywords: ["REST API", "Backend Architecture", "Database Design"],
          missingDetailsQuestions: [
            "Have you built a similar CRUD or workflow application during your coursework?",
            "What database engine (e.g. PostgreSQL, MySQL, MongoDB) are you most comfortable using?",
          ],
        },
        {
          name: "Interactive Data Analytics Dashboard",
          problem:
            "Users need responsive, accessible interfaces to filter and visualize complex data sets in real time.",
          solution:
            "Developed an interactive dashboard with dynamic charts, client-side caching, and mobile-first responsive layout.",
          contribution:
            "Implemented state management, created reusable component libraries, and optimized frontend bundle size.",
          technologies: ["React", "TypeScript", "CSS3", "REST APIs"],
          recommendedKeywords: ["Frontend Engineering", "UI/UX", "Data Visualization"],
          missingDetailsQuestions: [
            "What frontend framework do you prefer for building user interfaces?",
            "Can you publish a live demo on Vercel, Netlify, or GitHub Pages?",
          ],
        },
      ],
    };
  }
};
