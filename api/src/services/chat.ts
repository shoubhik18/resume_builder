import { z } from "zod";
import { getGeminiPrimaryModel } from "@/services/ai/gemini-client";

export const chatResponseSchema = z.object({
  answer: z.string(),
  referencedFacts: z.array(z.string()),
  missingContext: z.array(z.string()),
});

export type ChatResponse = z.infer<typeof chatResponseSchema>;

type ResumeContextPayload = {
  targetRole?: string | null;
  personal?: { professionalTitle?: string | null; fullName?: string | null; email?: string | null; phone?: string | null } | null;
  atsScore?: number | null;
  completionPercentage?: number | null;
  experiences?: Array<{ jobTitle?: string; company?: string; description?: string | null }>;
  skills?: string[];
  summary?: string | null;
  education?: Array<{ degree?: string | null; institution?: string | null }>;
  projects?: Array<{ name?: string | null; description?: string | null; technologies?: string | null; score?: number }>;
  certifications?: string[];
  candidateType?: "fresher" | "entry-level" | "experienced";
  candidateClassificationExplanation?: string;
  projectScores?: Array<{ name: string; score: number; feedback?: string[] }>;
  latestJdMatch?: {
    overallMatchScore: number;
    jobTitle?: string | null;
    missingSkills: string[];
    matchingSkills: string[];
    experienceGap?: string | null;
  } | null;
  checklist?: Array<{ title: string; priority: string }>;
};

function ruleBasedChatAdvisor(question: string, resumeContext: string): ChatResponse {
  const lowerQ = question.toLowerCase();
  let parsedContext: ResumeContextPayload | null = null;
  try {
    parsedContext = JSON.parse(resumeContext) as ResumeContextPayload;
  } catch {
    parsedContext = null;
  }

  const referencedFacts: string[] = [];
  const missingContext: string[] = [];

  const role = parsedContext?.targetRole || parsedContext?.personal?.professionalTitle || "your target role";
  const name = parsedContext?.personal?.fullName || "Candidate";
  const atsScore = parsedContext?.atsScore;
  const completion = parsedContext?.completionPercentage;
  const experiences = parsedContext?.experiences || [];
  const skills = parsedContext?.skills || [];
  const projects = parsedContext?.projects || [];
  const summary = parsedContext?.summary;
  const candidateType = parsedContext?.candidateType || (experiences.length === 0 ? "fresher" : "experienced");
  const jdMatch = parsedContext?.latestJdMatch;

  if (role) referencedFacts.push(`Target Role: ${role}`);
  if (atsScore !== undefined && atsScore !== null) referencedFacts.push(`ATS Score: ${atsScore}/100`);
  if (completion !== undefined && completion !== null) referencedFacts.push(`Completion: ${completion}%`);
  if (candidateType) referencedFacts.push(`Candidate Classification: ${candidateType.toUpperCase()}`);
  if (skills.length) referencedFacts.push(`${skills.length} skills indexed`);
  if (experiences.length) referencedFacts.push(`${experiences.length} work experience entries`);
  if (projects.length) referencedFacts.push(`${projects.length} portfolio projects`);
  if (jdMatch) referencedFacts.push(`JD Match Score: ${jdMatch.overallMatchScore}% for ${jdMatch.jobTitle || "target role"}`);

  if (!summary) missingContext.push("Professional summary is empty");
  if (!skills.length) missingContext.push("No technical or domain skills listed");
  if (!experiences.length && candidateType === "experienced") missingContext.push("No work experience entries recorded");
  if (!projects.length && candidateType === "fresher") missingContext.push("No portfolio projects recorded");
  if (!parsedContext?.personal?.email) missingContext.push("Email address is missing");

  let answer = "";

  // 1. Candidate Type / Fresher Query
  if (lowerQ.includes("fresher") || lowerQ.includes("classify") || lowerQ.includes("classification") || lowerQ.includes("candidate type")) {
    if (candidateType === "fresher") {
      answer = `You are classified as a **Fresher / College Graduate**.\n\n` +
        `**Why:**\n` +
        `- Your resume does not show full-time corporate employment.\n` +
        `- Any internships or training you listed are recognized as practical education, which under standard ATS intelligence does not automatically convert to senior full-time employment.\n\n` +
        `**Dynamic Scoring Profile:**\n` +
        `- Projects receive top weight (**30%**)\n` +
        `- Skills receive **20%**\n` +
        `- Education receives **12%**\n` +
        `- **Zero penalty** is assessed for lack of multi-year employment.`;
    } else {
      answer = `You are classified as **${candidateType === "entry-level" ? "Entry-Level" : "Experienced"}** based on your detected employment timeline (${experiences.length} roles). Professional Experience carries 30% weight in your ATS score.`;
    }
  }
  // 2. Project Analysis Query
  else if (lowerQ.includes("project") && (lowerQ.includes("strong") || lowerQ.includes("best") || lowerQ.includes("score") || lowerQ.includes("why"))) {
    if (projects.length === 0) {
      answer = `You haven't added any projects yet. For a ${candidateType} profile, projects represent up to 30% of your ATS evaluation. Add at least 2 end-to-end projects demonstrating your core tech stack!`;
    } else {
      const projectList = projects.map((p, idx) => `• **${p.name || `Project ${idx + 1}`}**: Evaluated across Technical Complexity (20%), Contribution (20%), Problem Solved (15%), Technologies (15%), and Measurable Impact (15%).`).join("\n");
      answer = `Here is how your portfolio projects are evaluated:\n\n${projectList}\n\n` +
        `**To maximize your project score:**\n` +
        `1. Specify architecture choices (e.g. REST APIs, caching, database indexing, background workers).\n` +
        `2. Explicitly detail your personal technical contribution.\n` +
        `3. Include concrete metrics (e.g. latency reduced by 30%, serving 500+ daily requests).`;
    }
  }
  // 3. JD Missing Skills / Gap Query
  else if ((lowerQ.includes("jd") || lowerQ.includes("match") || lowerQ.includes("missing")) && (lowerQ.includes("skill") || lowerQ.includes("gap") || lowerQ.includes("require"))) {
    if (jdMatch) {
      const missingList = jdMatch.missingSkills.length > 0
        ? jdMatch.missingSkills.slice(0, 5).map((s) => `• ✗ **${s}**`).join("\n")
        : "None! All required skills matched.";
      const matchingList = jdMatch.matchingSkills.length > 0
        ? jdMatch.matchingSkills.slice(0, 5).map((s) => `• ✓ **${s}**`).join("\n")
        : "No matches yet.";

      answer = `**JD Match Breakdown for ${jdMatch.jobTitle || role} (${jdMatch.overallMatchScore}% Match):**\n\n` +
        `**Missing / Unverified Requirements:**\n${missingList}\n\n` +
        `**Matched Requirements:**\n${matchingList}\n\n` +
        (jdMatch.experienceGap ? `**Experience Gap:**\n${jdMatch.experienceGap}\n\n` : "") +
        `**Actionable Next Step:** Use the **Resume Improvement Checklist** to add verified skills directly to your profile.`;
    } else {
      answer = `You haven't uploaded or matched a Job Description yet. Paste a Job Description in the **Job Description Matcher** panel to generate an 8-factor breakdown of missing requirements, matching skills, and prioritized suggestions!`;
    }
  }
  // 4. ATS Score / Low Score Query
  else if (lowerQ.includes("ats") || lowerQ.includes("score") || lowerQ.includes("low") || lowerQ.includes("why")) {
    answer = `Your current ATS score estimate is **${atsScore ?? "calculating..."}/100**.\n\n` +
      `Your score is calculated dynamically based on your **${candidateType.toUpperCase()}** profile:\n` +
      `- **Projects (30%)**: Technical depth, problem solved, and architecture.\n` +
      `- **Skills (20%)**: Categorized technical skills with demonstrated evidence.\n` +
      `- **Formatting & Extractability (10%)**: Standard headings, consistent bullets, and parseable dates.\n` +
      `- **Summary & Education (22%)**: Clear career alignment and credentials.\n\n` +
      `**Top Quick Fixes:**\n` +
      `1. Check the **Checklist** tab in the Score view to fix High Priority items.\n` +
      `2. Ensure skills are demonstrated in project bullets rather than isolated lists.\n` +
      `3. Include metrics and action verbs (Spearheaded, Architected, Engineered).`;
  }
  // 5. Summary / Intro Query
  else if (lowerQ.includes("summary") || lowerQ.includes("intro")) {
    if (summary) {
      answer = `Your current professional summary:\n> "${summary}"\n\n` +
        `**Improvement Guidelines:**\n` +
        `• Keep it to 3-4 concise sentences.\n` +
        `• State your target title (${role}) in the very first sentence.\n` +
        `• Highlight your 2-3 primary tech strengths and what problem you solve.\n` +
        `• Avoid generic buzzwords like "hardworking team player".`;
    } else {
      answer = `You haven't written a summary yet. Here is a proven formula for a **${candidateType}** targeting ${role}:\n\n` +
        `*"Results-driven ${role} with hands-on expertise in ${skills.slice(0, 3).join(", ") || "full-stack systems"}. Experienced in engineering end-to-end web applications with clean architecture and performant databases. Eager to contribute technical execution to modern engineering teams."*`;
    }
  }
  // 6. Adding Skills Query
  else if (lowerQ.includes("can i add") || lowerQ.includes("add skill")) {
    answer = `Under ATS intelligence guidelines, **never invent skills or claim tools you have not actually used**.\n\n` +
      `If you have hands-on experience with the skill (even in personal coursework or self-directed projects):\n` +
      `1. Yes, add it to your Technical Skills.\n` +
      `2. **Critical Step:** To get maximum ATS credit, mention it in at least one project bullet describing *how* you used it.\n` +
      `3. Skills listed only in a list without demonstrated evidence receive lower ATS evidence weight.`;
  }
  // 7. General Assistant Greeting & Fallback
  else {
    answer = `Hello ${name}! I'm your AI Resume Intelligence Assistant.\n\n` +
      `**Current Profile Snapshot:**\n` +
      `• Classification: **${candidateType.toUpperCase()}**\n` +
      `• ATS Score: **${atsScore ?? "N/A"}/100**\n` +
      `• Skills: **${skills.length}** categorized\n` +
      `• Projects: **${projects.length}** portfolio entries\n` +
      (jdMatch ? `• JD Match: **${jdMatch.overallMatchScore}%** (${jdMatch.missingSkills.length} missing)\n\n` : `\n`) +
      `You can ask me questions like:\n` +
      `• *"Why is my ATS score low?"*\n` +
      `• *"Why did you classify me as a fresher?"*\n` +
      `• *"Which project is strongest?"*\n` +
      `• *"What skills am I missing from the JD?"*\n` +
      `• *"What should I fix first?"*`;
  }

  return {
    answer,
    referencedFacts,
    missingContext,
  };
}

export async function answerResumeQuestion(question: string, resumeContext: string): Promise<ChatResponse> {
  const apiKey = process.env.AI_PROVIDER_API_KEY || process.env.GEMINI_API_KEY;
  const model = getGeminiPrimaryModel();

  if (!apiKey) {
    return ruleBasedChatAdvisor(question, resumeContext);
  }

  try {
    const prompt = `You are an expert AI Resume Coach and Career Advisor operating under the Master Prompt for AI ATS Resume Intelligence.
Candidate Resume Context:
"""
${resumeContext}
"""

Candidate Question:
"""
${question}
"""

Core Rules:
1. Candidate Classification: Distinguish between Freshers and Experienced candidates. Internships/training must NOT automatically be classified as full-time professional experience. Freshers receive 0 penalty for lack of multi-year corporate tenure.
2. Zero Hallucination: Never invent candidate experience, skills, achievements, certifications, numbers, or qualifications.
3. Explainability: When asked about scores or classifications, explain the exact reasoning using the structured facts.
4. Voice / Conversational readiness: Deliver crisp, direct, and actionable guidance formatted in clean GitHub markdown.
5. Return ONLY valid JSON with keys:
  - "answer": Markdown formatted response string
  - "referencedFacts": array of strings citing specific facts from their resume that influenced your answer
  - "missingContext": array of strings noting any critical missing details`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
        },
      }),
    });

    if (!response.ok) {
      console.warn("Gemini chat API error:", response.status, "Falling back to local advisor.");
      return ruleBasedChatAdvisor(question, resumeContext);
    }

    const data = await response.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      const validated = chatResponseSchema.safeParse(parsed);
      if (validated.success) {
        return validated.data;
      }
    }
    return ruleBasedChatAdvisor(question, resumeContext);
  } catch (error) {
    console.warn("AI chat failed, falling back to local advisor:", error);
    return ruleBasedChatAdvisor(question, resumeContext);
  }
}