import { EducationOptimizationResult, OptimizedEducationItem } from "./types";
import { StructuredResumeData } from "./structured-resume-types";
import { callGeminiJson } from "./geminiClient";

/**
 * Deduplicates education items based on normalized degree and institution
 */
const deduplicateEducationItems = (items: OptimizedEducationItem[]): OptimizedEducationItem[] => {
  const seen = new Set<string>();
  const result: OptimizedEducationItem[] = [];

  for (const item of items) {
    const degNorm = (item.degree || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const instNorm = (item.institution || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = `${degNorm}__${instNorm}`;

    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }

  return result;
};

/**
 * Normalizes education presentation and identifies missing academic details.
 * If education is missing, suggests continuous learning tracks or specialization recommendations for the target role.
 * Strictly guarantees that no duplicate or repeated entries are generated.
 */
export const optimizeEducation = async (
  structuredData: StructuredResumeData,
  targetRole?: string
): Promise<EducationOptimizationResult> => {
  const role =
    targetRole ||
    structuredData.experience[0]?.role ||
    (structuredData.education[0]?.degree?.toLowerCase().includes("computer") ? "Software Engineer" : null) ||
    "Professional";

  // Deduplicate input education entries before sending to AI
  const seenInput = new Set<string>();
  const cleanInputEducation = (structuredData.education || []).filter((edu) => {
    const key = `${(edu.degree || "").toLowerCase().replace(/[^a-z0-9]/g, "")}__${(edu.institution || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (seenInput.has(key)) return false;
    seenInput.add(key);
    return true;
  });

  const hasEducation = cleanInputEducation.length > 0;
  const topSkills = structuredData.skills.all.slice(0, 10).join(", ");

  let prompt = "";

  if (hasEducation) {
    prompt = `
Verified candidate education:
${JSON.stringify(cleanInputEducation, null, 2)}
Target Role: ${role}

TASK:
1. Normalize degree and institution presentation for LinkedIn standards.
2. Highlight field of study and any explicitly mentioned academic honors, CGPA, or coursework.
3. Formulate questions for missing graduation years or honors.

CRITICAL DEDUPLICATION RULE:
Ensure each degree and institution is listed EXACTLY ONCE. Under no circumstance should you output duplicate, repeated, or redundant education items.
Strictly DO NOT fabricate GPA or unearned honors.

Return JSON in this schema:
{
  "education": [
    {
      "degree": string,
      "institution": string,
      "dates": string | null,
      "improvedDescription": string | null,
      "gpa": string | null,
      "missingDetailsQuestions": string[]
    }
  ]
}
`;
  } else {
    prompt = `
Candidate Profile Facts:
- Target Role: ${role}
- Verified Skills: ${topSkills || "Domain Specific Skills"}
- Experience Summary: ${structuredData.experience.map((e) => `${e.role} at ${e.company}`).join("; ") || "Professional background"}

SITUATION:
The candidate does not have higher education or degree entries listed on their resume (e.g. self-taught, bootcamp graduate, or omitted education section).

TASK:
1. Suggest 1 to 2 recognized continuous learning credentials, accredited university online specializations, or foundational pathways relevant for a ${role} on LinkedIn.
2. Formulate 1-2 questions asking if they have any coursework, diploma, degree, or bootcamp experience they can add to their profile.
Strictly ensure unique recommendations with no repeated entries.

Return JSON in this schema:
{
  "education": [
    {
      "degree": string,
      "institution": string,
      "dates": string | null,
      "improvedDescription": string | null,
      "gpa": string | null,
      "missingDetailsQuestions": string[]
    }
  ]
}
`;
  }

  const aiResult = await callGeminiJson<EducationOptimizationResult>(prompt, {
    systemInstruction:
      "You are an academic credential editor. Preserve institution and degree names accurately without inventing grades or honors. Always deduplicate education entries so each institution/degree is listed once.",
  });

  if (aiResult && aiResult.education && aiResult.education.length > 0) {
    return {
      education: deduplicateEducationItems(aiResult.education),
    };
  }

  // Fallback
  if (hasEducation) {
    const fallbackEducation: OptimizedEducationItem[] = deduplicateEducationItems(
      cleanInputEducation.map((edu) => ({
        degree: edu.degree || "Bachelor's Degree",
        institution: edu.institution,
        dates: edu.endDate ? `${edu.startDate ? edu.startDate + " – " : ""}${edu.endDate}` : null,
        improvedDescription: edu.fieldOfStudy ? `Specialization in ${edu.fieldOfStudy}.` : null,
        gpa: edu.gpa,
        missingDetailsQuestions: edu.endDate
          ? []
          : [`What was your graduation year from ${edu.institution}?`],
      }))
    );

    return { education: fallbackEducation };
  } else {
    return {
      education: [
        {
          degree: "Computer Science & Professional Foundations (Recommended Track)",
          institution: "Accredited University / Online Learning Track",
          dates: "Recommended",
          improvedDescription: `Core coursework and specialized skills training aligned with career goals for a ${role}.`,
          gpa: null,
          missingDetailsQuestions: [
            "Do you have a degree, diploma, or certificate (e.g. from a university, college, or bootcamp) that you can list on LinkedIn?",
          ],
        },
      ],
    };
  }
};
