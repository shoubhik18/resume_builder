import { CanonicalResume } from "@/services/resume/canonical-resume";
import { CanonicalJobDescription } from "@/services/parsing/grok-jd-parser";
import { JD_SCORE_WEIGHTS } from "@/services/ats/scoring-constants";

function textContainsWord(corpus: string | null | undefined, word: string): boolean {
  if (!corpus || !word) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = /^[a-zA-Z0-9_]/.test(word) && /[a-zA-Z0-9_]$/.test(word)
    ? `\\b${escaped}\\b`
    : `(^|[^a-zA-Z0-9_#+])${escaped}(?=[^a-zA-Z0-9_#+]|$)`;
  try {
    return new RegExp(pattern, "i").test(corpus);
  } catch {
    return corpus.toLowerCase().includes(word.toLowerCase());
  }
}

export interface MatchedRequirementItem {
  requirement: string;
  evidence: string;
  evidenceStrength: "Strong" | "Medium" | "Weak";
  source: string;
}

export interface MissingRequirementItem {
  requirement: string;
  category: string;
  priority: "critical" | "high" | "medium";
  recommendation: string;
  evidenceFoundElsewhere?: string | null;
  actionType: string;
  payload?: Record<string, unknown>;
}

export interface JdMatchOutput {
  overallMatchScore: number;
  basicAtsScore: number;
  technicalSkillsScore: number;
  softSkillsScore: number;
  toolsScore: number;
  certificationsScore: number;
  experienceScore: number;
  titleMatchScore: number;
  factorScores: {
    requiredTechnicalSkills: { score: number; weight: number; weightedScore: number; explanation: string };
    professionalExperience: { score: number; weight: number; weightedScore: number; explanation: string };
    responsibilities: { score: number; weight: number; weightedScore: number; explanation: string };
    requiredExperienceLevel: { score: number; weight: number; weightedScore: number; explanation: string };
    projectsPracticalExperience: { score: number; weight: number; weightedScore: number; explanation: string };
    educationMatch: { score: number; weight: number; weightedScore: number; explanation: string };
    preferredSkills: { score: number; weight: number; weightedScore: number; explanation: string };
    softSkills: { score: number; weight: number; weightedScore: number; explanation: string };
  };
  matchedRequirements: MatchedRequirementItem[];
  weakRequirements: MatchedRequirementItem[];
  missingRequirements: MissingRequirementItem[];
  matchingTechnicalSkills: string[];
  missingTechnicalSkills: string[];
  matchingSoftSkills: string[];
  missingSoftSkills: string[];
  matchingTools: string[];
  missingTools: string[];
  requiredExperience: string | null;
  actualExperience: string | null;
  experienceGap: string | null;
  suggestions: string[];
  isHighestScore: boolean;
  scoreGap: number;
  verdict: string;
}

/**
 * Normalizes skill names for exact & normalized matching
 */
function normalizeSkill(skill: string): string {
  const s = skill.trim().toLowerCase();
  if (s === "js" || s === "javascript") return "javascript";
  if (s === "ts" || s === "typescript") return "typescript";
  if (s === "react" || s === "react.js" || s === "reactjs") return "react";
  if (s === "react native" || s === "react-native") return "react-native";
  if (s === "node" || s === "node.js" || s === "nodejs") return "node.js";
  if (s === "postgres" || s === "postgresql") return "postgresql";
  if (s === "next" || s === "next.js" || s === "nextjs") return "next.js";
  if (s === "vue" || s === "vue.js" || s === "vuejs") return "vue";
  if (s === "express" || s === "express.js" || s === "expressjs") return "express";
  if (s === "k8s" || s === "kubernetes") return "kubernetes";
  return s.replace(/[-_.]+/g, " ").trim();
}

function skillsMatch(skillA: string, skillB: string): boolean {
  const normA = normalizeSkill(skillA);
  const normB = normalizeSkill(skillB);

  // Exact normalized match
  if (normA === normB) return true;

  // Strict disallowals for distinct technologies
  if (normA === "java" && normB.includes("javascript")) return false;
  if (normB === "java" && normA.includes("javascript")) return false;
  if (normA === "react" && normB === "react-native") return false;
  if (normB === "react" && normA === "react-native") return false;
  if (normA.includes("aws") && normB.includes("azure")) return false;
  if (normB.includes("aws") && normA.includes("azure")) return false;
  if (normA.includes("mysql") && normB.includes("mongodb")) return false;

  return false;
}

export function matchResumeWithJd(
  resume: CanonicalResume,
  jd: CanonicalJobDescription,
  basicAtsScore: number = 80
): JdMatchOutput {
  const matchedRequirements: MatchedRequirementItem[] = [];
  const weakRequirements: MatchedRequirementItem[] = [];
  const missingRequirements: MissingRequirementItem[] = [];
  const suggestions: string[] = [];

  const resumeSkills = resume.skills?.normalized || [];
  const projectTechs = (resume.projects || []).flatMap((p) => p.technologies || []);
  const internshipTechs = (resume.internship_experience || []).flatMap((i) => [
    ...(i.technologies || []),
    ...(i.skills || []),
  ]);
  const experienceTechs = (resume.professional_experience || []).flatMap((e) => [
    ...(e.technologies || []),
    ...(e.responsibilities || []),
  ]);

  // All detected technologies across resume
  const allResumeTech = Array.from(
    new Set([
      ...resumeSkills,
      ...projectTechs,
      ...internshipTechs,
      ...experienceTechs,
    ])
  );

  // 1. Match Required Technical Skills
  const matchingTechnicalSkills: string[] = [];
  const missingTechnicalSkills: string[] = [];

  const requiredSkills = jd.required_skills.length > 0 ? jd.required_skills : jd.technical_requirements;

  requiredSkills.forEach((reqSkill) => {
    // Check Skills section first
    const inSkillsSection = resumeSkills.some((s) => skillsMatch(s, reqSkill));

    if (inSkillsSection) {
      matchingTechnicalSkills.push(reqSkill);
      matchedRequirements.push({
        requirement: reqSkill,
        evidence: `Listed in Technical Skills section`,
        evidenceStrength: "Strong",
        source: "Skills",
      });
      return;
    }

    // Check Projects section
    const inProjects = (resume.projects || []).find((p) =>
      (p.technologies || []).some((t) => skillsMatch(t, reqSkill)) ||
      textContainsWord(p.original_description, reqSkill)
    );

    if (inProjects) {
      matchingTechnicalSkills.push(reqSkill);
      matchedRequirements.push({
        requirement: reqSkill,
        evidence: `Demonstrated in project "${inProjects.name}"`,
        evidenceStrength: "Medium",
        source: "Projects",
      });
      // Important rule: If a skill appears in a project but not in Skills section, recommend adding it
      suggestions.push(
        `"${reqSkill}" is proven in project "${inProjects.name}" but omitted from your Skills section. Add it to Skills for immediate ATS indexing.`
      );
      return;
    }

    // Check Internships / Experience
    const inInternships = (resume.internship_experience || []).find((i) =>
      (i.technologies || []).some((t) => skillsMatch(t, reqSkill)) ||
      textContainsWord(i.description, reqSkill)
    );

    if (inInternships) {
      matchingTechnicalSkills.push(reqSkill);
      matchedRequirements.push({
        requirement: reqSkill,
        evidence: `Demonstrated during internship at "${inInternships.company}"`,
        evidenceStrength: "Medium",
        source: "Internships",
      });
      suggestions.push(
        `"${reqSkill}" was applied at "${inInternships.company}". Ensure it is also listed in your Skills section.`
      );
      return;
    }

    // Truly Missing
    missingTechnicalSkills.push(reqSkill);
    missingRequirements.push({
      requirement: reqSkill,
      category: "Technical Skills",
      priority: "critical",
      recommendation: `Add experience or coursework demonstrating ${reqSkill}.`,
      actionType: "add_to_skills",
      payload: { skill: reqSkill, category: "Required Tech" },
    });
  });

  const reqSkillsTotal = requiredSkills.length || 1;
  const reqSkillsMatched = matchingTechnicalSkills.length;
  const technicalSkillsScore = Math.min(
    100,
    Math.round((reqSkillsMatched / reqSkillsTotal) * 100)
  );

  // 2. Preferred Skills
  const preferredSkills = jd.preferred_skills;
  const prefMatched = preferredSkills.filter((ps) =>
    allResumeTech.some((rt) => skillsMatch(rt, ps))
  );
  const preferredScore = preferredSkills.length > 0
    ? Math.round((prefMatched.length / preferredSkills.length) * 100)
    : 80;

  // 3. Experience Match & Gap Analysis
  const isFresherCandidate =
    resume.candidate?.candidate_type === "fresher" &&
    (!resume.professional_experience || resume.professional_experience.length === 0);
  const jdRequiresFresher =
    jd.seniority === "fresher" ||
    jd.seniority === "entry_level" ||
    (typeof jd.years_of_experience === "number" && jd.years_of_experience <= 1);

  let candidateYears = ((resume as unknown as Record<string, unknown>).total_experience_years as number) || 0;
  if (!candidateYears && resume.professional_experience) {
    for (const exp of resume.professional_experience) {
      const dur = ((exp as unknown as Record<string, unknown>).duration as string) || "";
      const yrMatch = dur.match(/(\d+(?:\.\d+)?)\s*(?:yr|year)/i);
      if (yrMatch) {
        candidateYears += parseFloat(yrMatch[1]);
      } else {
        candidateYears += 1.5;
      }
    }
  }

  let experienceScore = 0;
  let experienceGap: string | null = null;
  let actualExperience = isFresherCandidate
    ? `${(resume.internship_experience || []).length} internship(s), 0 years full-time`
    : `${candidateYears}+ years professional experience`;
  let requiredExperience = typeof jd.years_of_experience === "number"
    ? `${jd.years_of_experience}+ years`
    : jd.seniority === "fresher"
    ? "Freshers / Entry-level"
    : "Relevant experience";

  if (isFresherCandidate && jdRequiresFresher) {
    // Fresher is NOT penalized when JD is for freshers/entry-level
    experienceScore = 95;
    experienceGap = "No experience gap (entry-level / fresher role matches candidate profile).";
  } else if (isFresherCandidate && jd.years_of_experience && jd.years_of_experience >= 3) {
    // JD explicitly requires 3+ years and candidate is fresher -> clear gap
    experienceScore = 40;
    experienceGap = `Job specifies ${jd.years_of_experience}+ years required professional experience. Candidate has internship and academic project background.`;
    suggestions.push(
      `Job requires ${jd.years_of_experience}+ years senior experience. Position your advanced technical projects and architecture to demonstrate mid-level depth.`
    );
  } else if (!isFresherCandidate) {
    const requiredYears = jd.years_of_experience || 2;
    if (candidateYears >= requiredYears) {
      experienceScore = 100;
      experienceGap = "Fully meets experience requirements";
    } else {
      const ratio = Math.max(0.3, candidateYears / requiredYears);
      experienceScore = Math.min(65, Math.round(ratio * 90));
      experienceGap = `Job requires ${requiredYears}+ years of experience; candidate has fewer documented years.`;
      suggestions.push(
        `Target role asks for ${requiredYears}+ years experience. Highlight leadership, system architecture, and high-impact deliverables to bridge seniority perception.`
      );
    }
  } else {
    experienceScore = 75;
  }

  // 4. Projects / Practical Experience Match
  const projectsCount = (resume.projects || []).length;
  const projectsScore = projectsCount >= 2 ? 95 : projectsCount === 1 ? 75 : 40;

  // 5. Education Match
  const eduReqs = jd.education_requirements;
  let educationScore = 80;
  if ((resume.education || []).length > 0) {
    const candidateDeg = (resume.education[0]?.degree || "").toLowerCase();
    const candidateField = (resume.education[0]?.field_of_study || "").toLowerCase();
    const matchesReq = eduReqs.some(
      (r) => r.toLowerCase().includes(candidateDeg) || r.toLowerCase().includes(candidateField) || /bachelor|degree|tech|science/i.test(r)
    );
    educationScore = matchesReq ? 100 : 90;
  } else {
    educationScore = 40;
  }

  // 6. Tools Match
  const matchingTools: string[] = [];
  const missingTools: string[] = [];
  (jd.tools || []).forEach((tool) => {
    if (allResumeTech.some((rt) => skillsMatch(rt, tool))) {
      matchingTools.push(tool);
    } else {
      missingTools.push(tool);
    }
  });
  const toolsScore = (jd.tools || []).length > 0
    ? Math.round((matchingTools.length / jd.tools.length) * 100)
    : 85;

  // 7. Soft Skills Match
  const matchingSoftSkills: string[] = [];
  const missingSoftSkills: string[] = [];
  (jd.soft_skills || []).forEach((ss) => {
    const found =
      textContainsWord(resume.professional_summary?.raw_text, ss) ||
      (resume.skills?.normalized || []).some((s) => s.toLowerCase().includes(ss.toLowerCase()));
    if (found) {
      matchingSoftSkills.push(ss);
    } else {
      missingSoftSkills.push(ss);
    }
  });
  const softSkillsScore = (jd.soft_skills || []).length > 0
    ? Math.round((matchingSoftSkills.length / jd.soft_skills.length) * 100)
    : 85;

  // 8. Responsibilities Match
  const respMatchScore = Math.min(
    100,
    Math.round(
      (technicalSkillsScore * 0.5) + (experienceScore * 0.3) + (projectsScore * 0.2)
    )
  );

  // 9. Weighted Overall Score (Deterministic weights summing to 100)
  const weightedOverall =
    (technicalSkillsScore * JD_SCORE_WEIGHTS.requiredTechnicalSkills) / 100 +
    (experienceScore * JD_SCORE_WEIGHTS.professionalExperience) / 100 +
    (respMatchScore * JD_SCORE_WEIGHTS.responsibilities) / 100 +
    (experienceScore * JD_SCORE_WEIGHTS.requiredExperienceLevel) / 100 +
    (projectsScore * JD_SCORE_WEIGHTS.projectsPracticalExperience) / 100 +
    (educationScore * JD_SCORE_WEIGHTS.educationMatch) / 100 +
    (preferredScore * JD_SCORE_WEIGHTS.preferredSkills) / 100 +
    (softSkillsScore * JD_SCORE_WEIGHTS.softSkillsOther) / 100;

  const overallMatchScore = Math.min(100, Math.max(0, Math.round(weightedOverall)));
  const isHighestScore = overallMatchScore >= 95;
  const scoreGap = Math.max(0, 100 - overallMatchScore);
  const verdict = isHighestScore
    ? `Highest Match! Your resume hits the top JD match tier (${overallMatchScore}%).`
    : `Your resume matches ${overallMatchScore}% of the job description requirements.`;

  return {
    overallMatchScore,
    basicAtsScore,
    technicalSkillsScore,
    softSkillsScore,
    toolsScore,
    certificationsScore: 85,
    experienceScore,
    titleMatchScore: 90,
    factorScores: {
      requiredTechnicalSkills: {
        score: technicalSkillsScore,
        weight: JD_SCORE_WEIGHTS.requiredTechnicalSkills,
        weightedScore: Math.round((technicalSkillsScore * JD_SCORE_WEIGHTS.requiredTechnicalSkills) / 100),
        explanation: `${reqSkillsMatched}/${reqSkillsTotal} required technical skills matched with evidence.`,
      },
      professionalExperience: {
        score: experienceScore,
        weight: JD_SCORE_WEIGHTS.professionalExperience,
        weightedScore: Math.round((experienceScore * JD_SCORE_WEIGHTS.professionalExperience) / 100),
        explanation: experienceGap || "Evaluated against job seniority requirements.",
      },
      responsibilities: {
        score: respMatchScore,
        weight: JD_SCORE_WEIGHTS.responsibilities,
        weightedScore: Math.round((respMatchScore * JD_SCORE_WEIGHTS.responsibilities) / 100),
        explanation: "Alignment between project/experience achievements and JD responsibilities.",
      },
      requiredExperienceLevel: {
        score: experienceScore,
        weight: JD_SCORE_WEIGHTS.requiredExperienceLevel,
        weightedScore: Math.round((experienceScore * JD_SCORE_WEIGHTS.requiredExperienceLevel) / 100),
        explanation: `Target seniority: ${jd.seniority}. Candidate profile: ${resume.candidate?.candidate_type || "fresher"}.`,
      },
      projectsPracticalExperience: {
        score: projectsScore,
        weight: JD_SCORE_WEIGHTS.projectsPracticalExperience,
        weightedScore: Math.round((projectsScore * JD_SCORE_WEIGHTS.projectsPracticalExperience) / 100),
        explanation: `${projectsCount} technical project(s) verifying implementation capabilities.`,
      },
      educationMatch: {
        score: educationScore,
        weight: JD_SCORE_WEIGHTS.educationMatch,
        weightedScore: Math.round((educationScore * JD_SCORE_WEIGHTS.educationMatch) / 100),
        explanation: "Academic degree alignment with job educational criteria.",
      },
      preferredSkills: {
        score: preferredScore,
        weight: JD_SCORE_WEIGHTS.preferredSkills,
        weightedScore: Math.round((preferredScore * JD_SCORE_WEIGHTS.preferredSkills) / 100),
        explanation: `${prefMatched.length}/${preferredSkills.length || 1} preferred skills identified.`,
      },
      softSkills: {
        score: softSkillsScore,
        weight: JD_SCORE_WEIGHTS.softSkillsOther,
        weightedScore: Math.round((softSkillsScore * JD_SCORE_WEIGHTS.softSkillsOther) / 100),
        explanation: `${matchingSoftSkills.length}/${jd.soft_skills.length || 1} soft skills matched.`,
      },
    },
    matchedRequirements,
    weakRequirements,
    missingRequirements,
    matchingTechnicalSkills,
    missingTechnicalSkills,
    matchingSoftSkills,
    missingSoftSkills,
    matchingTools,
    missingTools,
    requiredExperience,
    actualExperience,
    experienceGap,
    suggestions,
    isHighestScore,
    scoreGap,
    verdict,
  };
}

export const matchCanonicalResumeWithJd = matchResumeWithJd;
