/**
 * Semantic Matching Engine ΓÇö Master Prompt Section 23-34 Implementation
 * Matches resume against JD with intelligent candidate-type awareness,
 * 8-dimension weighted JD Match scoring, evidence-aware suggestions,
 * and direct actionable improvement checklists.
 */

import {
  extractResumeSkills,
  matchSkills,
  calculateSkillSimilarity,
  type CategorizedSkill,
} from "@/services/parsing/keyword-extractor";
import {
  analyzeJobDescription,
  calculateTitleMatch,
  calculateExperienceMatch,
  type JDAnalysis,
  type ExperienceLevel,
} from "./jd-analyzer";
import {
  detectCandidateType,
  type CandidateClassification,
  type CandidateType,
  type ChecklistItem,
} from "@/services/ats/ats-scorer";

export type JDWhatToAddItem = {
  category: "Technical Skills" | "Tools & Technologies" | "Soft Skills" | "Keywords" | "Experience" | "Projects" | "Certifications";
  priority: "critical" | "high" | "medium";
  title: string;
  description: string;
  items: string[];
  actionInstruction: string;
  actionType: "add_to_skills" | "add_to_project" | "improve_project" | "add_to_experience" | "improve_experience" | "improve_summary" | "add_certification" | "improve_education" | "add_contact" | "ignore";
  payload?: Record<string, unknown>;
  examplePlacement?: string;
  evidenceSource?: string;
};

export type JDWhatToAddReport = {
  isHighestScore: boolean;
  currentScore: number;
  highestPossibleScore: number;
  scoreGap: number;
  verdict: string;
  itemsToAdd: JDWhatToAddItem[];
};

export type JDFactorDetail = {
  score: number;
  weight: number;
  weightedScore: number;
  explanation: string;
};

export type MatchedRequirementItem = {
  requirement: string;
  evidence: string;
  evidenceStrength: "Strong" | "Medium" | "Weak";
  source: string;
};

export type MissingRequirementItem = {
  requirement: string;
  category: string;
  priority: "critical" | "high" | "medium";
  recommendation: string;
  evidenceFoundElsewhere?: string | null;
  actionType: "add_to_skills" | "add_to_project" | "improve_project" | "improve_summary" | "add_certification" | "improve_experience" | "ignore";
  payload?: Record<string, unknown>;
};

export type MatchResult = {
  // Overall scores
  overallMatchScore: number;
  basicAtsScore: number;
  isHighestScore: boolean;
  scoreGap: number;

  // Master Prompt Section 24: 8-Factor Score Breakdown
  factorScores: {
    requiredTechnicalSkills: JDFactorDetail;
    professionalExperience: JDFactorDetail;
    responsibilities: JDFactorDetail;
    requiredExperienceLevel: JDFactorDetail;
    projectsPracticalExperience: JDFactorDetail;
    educationMatch: JDFactorDetail;
    preferredSkills: JDFactorDetail;
    softSkills: JDFactorDetail;
  };

  // Requirement Categorization (Master Prompt Section 27)
  matchedRequirements: MatchedRequirementItem[];
  weakRequirements: MatchedRequirementItem[];
  missingRequirements: MissingRequirementItem[];

  // Candidate Classification
  candidateClassification: CandidateClassification;

  // Category scores (backwards-compatibility)
  technicalSkillsScore: number;
  softSkillsScore: number;
  toolsScore: number;
  certificationsScore: number;
  experienceScore: number;
  titleMatchScore: number;

  // Matching details (backwards-compatibility)
  matchingTechnicalSkills: string[];
  missingTechnicalSkills: string[];
  matchingSoftSkills: string[];
  missingSoftSkills: string[];
  matchingTools: string[];
  missingTools: string[];
  matchingCertifications: string[];
  missingCertifications: string[];

  // Experience analysis (Master Prompt Section 26)
  requiredExperience: string | null;
  actualExperience: string | null;
  experienceGap: string | null;

  // Suggestions, What To Add & Improvement Checklist
  suggestions: string[];
  whatToAdd: JDWhatToAddReport;
  checklist: ChecklistItem[];

  // Parsed JD data
  jdAnalysis: JDAnalysis;
};

export type ResumeData = {
  targetRole?: string | null;
  skills?: Array<{ name: string; category?: string }>;
  experiences?: Array<{
    description?: string | null;
    jobTitle?: string | null;
    company?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    currentlyWorking?: boolean;
  }>;
  projects?: Array<{
    name?: string | null;
    description?: string | null;
    technologies?: string | null;
  }>;
  certifications?: Array<{ name?: string | null; issuer?: string | null }>;
  education?: Array<{
    degree?: string | null;
    institution?: string | null;
    fieldOfStudy?: string | null;
    relevantCoursework?: string | null;
  }>;
  summary?: string | null;
  personal?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    linkedin?: string | null;
    github?: string | null;
    portfolio?: string | null;
  } | null;
  candidateClassification?: CandidateClassification;
};

/**
 * Calculate total years of experience from resume
 */
function calculateTotalExperience(
  experiences: Array<{
    startDate?: string | null;
    endDate?: string | null;
    currentlyWorking?: boolean;
  }>
): number {
  let totalMonths = 0;

  for (const exp of experiences) {
    if (!exp.startDate) continue;

    const startDate = new Date(exp.startDate);
    const endDate = exp.currentlyWorking ? new Date() : (exp.endDate ? new Date(exp.endDate) : new Date());

    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
      const months = (endDate.getFullYear() - startDate.getFullYear()) * 12 +
        (endDate.getMonth() - startDate.getMonth());
      totalMonths += Math.max(0, months);
    }
  }

  return Math.round((totalMonths / 12) * 10) / 10;
}

/**
 * Match resume against job description with comprehensive Master Prompt analysis
 */
export function matchResumeToJD(
  resumeData: ResumeData,
  jdText: string,
  basicAtsScore: number
): MatchResult {
  // 1. Analyze Job Description
  const jdAnalysis = analyzeJobDescription(jdText);

  // 2. Candidate Classification
  const candidateClassification: CandidateClassification =
    resumeData.candidateClassification ||
    detectCandidateType({
      personal: resumeData.personal || null,
      summary: resumeData.summary || null,
      experiences: (resumeData.experiences || []).map((e) => ({
        description: e.description,
        jobTitle: e.jobTitle,
        company: e.company,
        startDate: e.startDate,
        endDate: e.endDate,
        currentlyWorking: e.currentlyWorking,
      })),
      education: (resumeData.education || []).map((e) => ({
        degree: e.degree,
        institution: e.institution,
        fieldOfStudy: e.fieldOfStudy,
        relevantCoursework: e.relevantCoursework,
      })),
      skills: (resumeData.skills || []).map((s) => ({ name: s.name, category: s.category })),
      projects: (resumeData.projects || []).map((p) => ({
        name: p.name,
        description: p.description,
        technologies: p.technologies,
      })),
      certifications: (resumeData.certifications || []).map((c) => ({
        name: c.name,
        issuer: c.issuer,
      })),
      achievements: [],
    });

  // 3. Extract and normalize resume skills & content
  const resumeSkills = extractResumeSkills(resumeData as any);
  const resumeTechnicalSkills = resumeSkills
    .filter((s) => s.category === "technical")
    .map((s) => s.normalized);
  const resumeSoftSkills = resumeSkills
    .filter((s) => s.category === "soft")
    .map((s) => s.normalized);
  const resumeTools = resumeSkills
    .filter((s) => s.category === "tools")
    .map((s) => s.normalized);

  (resumeData.skills || []).forEach((skill) => {
    const sLower = skill.name.toLowerCase().trim();
    if (!resumeTechnicalSkills.includes(sLower)) {
      resumeTechnicalSkills.push(sLower);
    }
  });

  const resumeCertifications = (resumeData.certifications || [])
    .map((c) => (c.name || "").toLowerCase().trim())
    .filter(Boolean);

  // Build aggregated text corpus for evidence detection
  const projectCorpus = (resumeData.projects || [])
    .map((p) => `${p.name || ""} ${p.description || ""} ${p.technologies || ""}`)
    .join(" ")
    .toLowerCase();

  const experienceCorpus = (resumeData.experiences || [])
    .map((e) => `${e.jobTitle || ""} ${e.company || ""} ${e.description || ""}`)
    .join(" ")
    .toLowerCase();

  const fullResumeCorpus = `${experienceCorpus} ${projectCorpus} ${resumeData.summary || ""}`.toLowerCase();

  // 4. Evidence Classification (Master Prompt Section 9 & 27)
  const matchedRequirements: MatchedRequirementItem[] = [];
  const weakRequirements: MatchedRequirementItem[] = [];
  const missingRequirements: MissingRequirementItem[] = [];

  const jdTechSkills = jdAnalysis.technicalSkills.length > 0
    ? jdAnalysis.technicalSkills
    : ["javascript", "typescript", "react", "node.js"];

  let strongEvidenceCount = 0;
  let weakEvidenceCount = 0;

  for (const jdSkill of jdTechSkills) {
    const skillPattern = new RegExp(`\\b${escapeRegExp(jdSkill)}\\b`, "i");
    const isExplicitlyListed = resumeTechnicalSkills.some((s) => s === jdSkill || s.includes(jdSkill) || jdSkill.includes(s));
    const inExperience = skillPattern.test(experienceCorpus);
    const inProjects = skillPattern.test(projectCorpus);

    if (inExperience || inProjects) {
      strongEvidenceCount++;
      matchedRequirements.push({
        requirement: jdSkill,
        evidence: inExperience
          ? "Demonstrated in Professional Experience bullets with hands-on responsibilities."
          : "Implemented directly in project architecture & codebase.",
        evidenceStrength: "Strong",
        source: inExperience ? "Professional Experience" : "Projects",
      });
    } else if (isExplicitlyListed) {
      weakEvidenceCount++;
      weakRequirements.push({
        requirement: jdSkill,
        evidence: "Listed in Skills section but lacks supporting practical implementation in projects or work history.",
        evidenceStrength: "Weak",
        source: "Skills Section Only",
      });
    } else {
      // Check if evidence exists elsewhere (Section 29: Evidence-aware suggestions)
      let evidenceFoundElsewhere: string | null = null;
      let matchedProjectName: string | null = null;

      for (const p of resumeData.projects || []) {
        const pText = `${p.name || ""} ${p.description || ""} ${p.technologies || ""}`;
        if (skillPattern.test(pText)) {
          evidenceFoundElsewhere = `Mentioned in project '${p.name || "Project"}'`;
          matchedProjectName = p.name || "Project";
          break;
        }
      }

      missingRequirements.push({
        requirement: jdSkill,
        category: "Technical Skills",
        priority: jdTechSkills.indexOf(jdSkill) < 3 ? "critical" : "high",
        recommendation: evidenceFoundElsewhere
          ? `JD requires "${jdSkill}". Detected in ${evidenceFoundElsewhere} ΓÇö ensure it is clearly highlighted in your skills list and experience.`
          : `JD requires "${jdSkill}". If you have experience with this, incorporate it into your skills and describe how you used it in relevant projects or experience.`,
        evidenceFoundElsewhere,
        actionType: "add_to_skills",
        payload: {
          skill: jdSkill,
          evidenceSource: matchedProjectName,
        },
      });
    }
  }

  // Factor 1: Required Technical Skills (25%)
  const totalTech = jdTechSkills.length;
  const techScoreRaw = totalTech > 0
    ? Math.round(((strongEvidenceCount * 1.0 + weakEvidenceCount * 0.55) / totalTech) * 100)
    : 80;
  const technicalSkillsScore = Math.min(100, Math.max(0, techScoreRaw));

  // Factor 2 & 4: Professional Experience & Experience Level (Master Prompt Section 26)
  const totalYears = calculateTotalExperience(resumeData.experiences || []);
  const expMatch = calculateExperienceMatch(totalYears, jdAnalysis.experienceYears);

  let professionalExperienceScore = 0;
  let requiredExperienceLevelScore = 0;
  let experienceGap: string | null = null;

  const isFresherOrEntry = candidateClassification.type === "fresher" || candidateClassification.type === "entry-level";
  const isJdFresher = jdAnalysis.experienceLevel === "fresher" || (jdAnalysis.experienceYears !== null && jdAnalysis.experienceYears <= 1) || jdAnalysis.requiredExperience?.toLowerCase().includes("fresher");

  if (isFresherOrEntry) {
    if (isJdFresher || !jdAnalysis.experienceYears) {
      // Fresher applying to entry-level: DO NOT PENALIZE! Evaluate projects & internships instead
      const projectBreadthBonus = Math.min(25, (resumeData.projects || []).length * 8);
      const internshipBonus = Math.min(25, candidateClassification.internshipCount * 15);
      professionalExperienceScore = Math.min(100, 75 + projectBreadthBonus + internshipBonus);
      requiredExperienceLevelScore = 100;
      experienceGap = null;
    } else if (jdAnalysis.experienceYears >= 3) {
      // Fresher applying to 3+ years role -> Clearly show experience gap
      professionalExperienceScore = Math.max(15, Math.round(30 - (jdAnalysis.experienceYears - 3) * 5));
      requiredExperienceLevelScore = 30;
      experienceGap = `Experience Gap: JD requires ${jdAnalysis.requiredExperience || `${jdAnalysis.experienceYears}+ years`} professional experience. Resume demonstrates no full-time professional employment.`;
    } else {
      // 1-2 years role
      professionalExperienceScore = 65;
      requiredExperienceLevelScore = 75;
      experienceGap = `Notice: Role specifies ${jdAnalysis.requiredExperience || "1-2 years experience"}. Highlight comprehensive project scope to demonstrate equivalence.`;
    }
  } else {
    // Experienced candidate
    professionalExperienceScore = expMatch.score;
    experienceGap = expMatch.gap;
    if (jdAnalysis.experienceLevel === "senior" || jdAnalysis.experienceLevel === "lead") {
      requiredExperienceLevelScore = totalYears >= 5 ? 95 : Math.round((totalYears / 5) * 80);
    } else if (jdAnalysis.experienceLevel === "mid") {
      requiredExperienceLevelScore = totalYears >= 3 ? 100 : Math.round((totalYears / 3) * 85);
    } else {
      requiredExperienceLevelScore = 95;
    }
  }

  // Factor 3: Responsibilities Match (20%)
  const jdResponsibilities = jdAnalysis.responsibilities;
  let respMatchScore = 70; // baseline if responsibilities section not explicitly parsed
  if (jdResponsibilities.length > 0) {
    let matchedRespCount = 0;
    for (const resp of jdResponsibilities) {
      const words = resp.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
      const matchedWords = words.filter((w) => fullResumeCorpus.includes(w));
      if (words.length > 0 && matchedWords.length / words.length >= 0.3) {
        matchedRespCount++;
      }
    }
    respMatchScore = Math.round((matchedRespCount / jdResponsibilities.length) * 100);
  } else {
    // Infer responsibilities overlap from experience & project descriptions
    const actionVerbMatches = (fullResumeCorpus.match(/\b(developed|built|designed|implemented|maintained|managed|led|collaborated|tested|deployed|automated)\b/gi) || []).length;
    respMatchScore = Math.min(95, Math.max(50, 60 + actionVerbMatches * 3));
  }
  const responsibilitiesScore = Math.min(100, Math.max(0, respMatchScore));

  // Factor 5: Projects / Practical Experience Match (10%)
  const projectTechMatches = jdTechSkills.filter((skill) =>
    new RegExp(`\\b${escapeRegExp(skill)}\\b`, "i").test(projectCorpus)
  ).length;
  const projectScoreRaw = jdTechSkills.length > 0
    ? Math.round((projectTechMatches / Math.min(jdTechSkills.length, 5)) * 100)
    : 75;
  const projectsPracticalScore = Math.min(100, Math.max(40, projectScoreRaw));

  // Factor 6: Education Match (5%)
  let educationScore = 80; // default acceptable
  const candidateEducation = resumeData.education || [];
  if (candidateEducation.length > 0) {
    const eduText = candidateEducation.map((e) => `${e.degree || ""} ${e.fieldOfStudy || ""}`).join(" ").toLowerCase();
    const hasStemDegree = /\b(computer science|information technology|software|engineering|b\.tech|b\.e\.|bca|mca|b\.s\.|m\.s\.)\b/i.test(eduText);
    educationScore = hasStemDegree ? 100 : 85;
  } else {
    educationScore = 50;
  }

  // Factor 7: Preferred Skills / Tools (5%)
  const toolsMatch = matchSkills(resumeTools, jdAnalysis.tools);
  const toolsScore = calculateSkillSimilarity(resumeTools, jdAnalysis.tools);

  // Factor 8: Soft Skills / Other Requirements (5%)
  const softSkillsMatch = matchSkills(resumeSoftSkills, jdAnalysis.softSkills);
  const softSkillsScore = calculateSkillSimilarity(resumeSoftSkills, jdAnalysis.softSkills);

  // Additional backwards-compatible fields
  const certificationsMatch = matchSkills(resumeCertifications, jdAnalysis.certifications);
  const certificationsScore = calculateSkillSimilarity(resumeCertifications, jdAnalysis.certifications);
  const titleMatchScore = calculateTitleMatch(resumeData.targetRole || null, jdAnalysis.jobTitle);

  // Master Prompt Section 24: Weighted JD Match Score Formula
  // Required Technical Skills: 25%
  // Professional Experience Match: 20%
  // Responsibilities Match: 20%
  // Required Experience Level: 10%
  // Projects / Practical Experience Match: 10%
  // Education Match: 5%
  // Preferred Skills: 5%
  // Soft Skills / Other Requirements: 5%
  // Total = 100%
  const factorScores = {
    requiredTechnicalSkills: {
      score: technicalSkillsScore,
      weight: 25,
      weightedScore: Math.round((technicalSkillsScore * 25) / 100),
      explanation: `${strongEvidenceCount} of ${totalTech} required technical skills have strong project/workplace evidence; ${weakEvidenceCount} are listed without evidence.`,
    },
    professionalExperience: {
      score: professionalExperienceScore,
      weight: 20,
      weightedScore: Math.round((professionalExperienceScore * 20) / 100),
      explanation: isFresherOrEntry && isJdFresher
        ? "Candidate evaluated as Fresher for an entry-level position with zero penalty for lack of multi-year employment."
        : experienceGap || `Timeline aligns with ${totalYears} years detected vs required experience.`,
    },
    responsibilities: {
      score: responsibilitiesScore,
      weight: 20,
      weightedScore: Math.round((responsibilitiesScore * 20) / 100),
      explanation: `${responsibilitiesScore}% alignment with core role duties and operational deliverables specified in the JD.`,
    },
    requiredExperienceLevel: {
      score: requiredExperienceLevelScore,
      weight: 10,
      weightedScore: Math.round((requiredExperienceLevelScore * 10) / 100),
      explanation: `Candidate profile (${candidateClassification.label}) compared to role seniority (${jdAnalysis.experienceLevel}).`,
    },
    projectsPracticalExperience: {
      score: projectsPracticalScore,
      weight: 10,
      weightedScore: Math.round((projectsPracticalScore * 10) / 100),
      explanation: `${projectTechMatches} required technologies actively implemented within candidate portfolio projects.`,
    },
    educationMatch: {
      score: educationScore,
      weight: 5,
      weightedScore: Math.round((educationScore * 5) / 100),
      explanation: candidateEducation.length > 0 ? "Academic credentials align with technical requirements." : "No explicit degree listed.",
    },
    preferredSkills: {
      score: toolsScore,
      weight: 5,
      weightedScore: Math.round((toolsScore * 5) / 100),
      explanation: `${toolsMatch.matching.length} matching tooling workflows and ecosystem utilities.`,
    },
    softSkills: {
      score: softSkillsScore,
      weight: 5,
      weightedScore: Math.round((softSkillsScore * 5) / 100),
      explanation: `${softSkillsMatch.matching.length} demonstrated leadership, collaboration, and communication markers.`,
    },
  };

  const overallMatchScore = Math.min(100, Math.max(0,
    factorScores.requiredTechnicalSkills.weightedScore +
    factorScores.professionalExperience.weightedScore +
    factorScores.responsibilities.weightedScore +
    factorScores.requiredExperienceLevel.weightedScore +
    factorScores.projectsPracticalExperience.weightedScore +
    factorScores.educationMatch.weightedScore +
    factorScores.preferredSkills.weightedScore +
    factorScores.softSkills.weightedScore
  ));

  const isHighestScore = overallMatchScore >= 90;
  const scoreGap = Math.max(0, 100 - overallMatchScore);

  // 5. Generate Actionable Items & Checklist (Master Prompt Section 28, 29, 31, 32)
  const itemsToAdd: JDWhatToAddItem[] = [];
  const checklist: ChecklistItem[] = [];

  // Critical/High items for missing technical skills
  for (const missing of missingRequirements) {
    const isEvidenceFound = Boolean(missing.evidenceFoundElsewhere);
    const item: JDWhatToAddItem = {
      category: "Technical Skills",
      priority: isEvidenceFound ? "critical" : missing.priority,
      title: isEvidenceFound
        ? `Surface '${missing.requirement}' to Skills Section (Evidence Found)`
        : `Add Required Skill: '${missing.requirement}'`,
      description: missing.recommendation,
      items: [missing.requirement],
      actionInstruction: isEvidenceFound
        ? `We found '${missing.requirement}' in your project descriptions. Add it to your Technical Skills list to guarantee ATS parser extraction.`
        : `If you have worked with ${missing.requirement}, add it to your Technical Skills and mention it in at least one project bullet.`,
      actionType: "add_to_skills",
      payload: { skill: missing.requirement },
      examplePlacement: `Demonstrated hands-on experience using ${missing.requirement} in building scalable components.`,
      evidenceSource: missing.evidenceFoundElsewhere || undefined,
    };
    itemsToAdd.push(item);

    checklist.push({
      id: `jd-tech-${missing.requirement.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      priority: isEvidenceFound ? "HIGH" : missing.priority === "critical" ? "HIGH" : "MEDIUM",
      title: isEvidenceFound ? `Add ${missing.requirement} to Skills (Found in Projects)` : `Add ${missing.requirement} to Skills`,
      description: missing.recommendation,
      section: "skills",
      actionType: "add_to_skills",
      payload: { skill: missing.requirement },
      status: "pending",
    });
  }

  // Items for weak skills (Master Prompt Section 27)
  for (const weak of weakRequirements.slice(0, 3)) {
    const item: JDWhatToAddItem = {
      category: "Technical Skills",
      priority: "medium",
      title: `Demonstrate Evidence for '${weak.requirement}' in Projects`,
      description: `'${weak.requirement}' is listed in your skills, but ATS parsers look for demonstrated project context. Add a bullet point highlighting how you used it.`,
      items: [weak.requirement],
      actionInstruction: `Update an existing project to describe how you integrated ${weak.requirement}.`,
      actionType: "improve_project",
      payload: { skill: weak.requirement },
      examplePlacement: `Utilized ${weak.requirement} to optimize pipeline throughput and reliability.`,
    };
    itemsToAdd.push(item);

    checklist.push({
      id: `jd-weak-${weak.requirement.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      priority: "MEDIUM",
      title: `Add ${weak.requirement} evidence to a project`,
      description: `Skill is listed without project/experience context. Mention it in a project bullet.`,
      section: "projects",
      actionType: "improve_project",
      payload: { skill: weak.requirement },
      status: "pending",
    });
  }

  // Tools & Platforms
  if (toolsMatch.missing.length > 0) {
    const topMissingTools = toolsMatch.missing.slice(0, 4);
    itemsToAdd.push({
      category: "Tools & Technologies",
      priority: "high",
      title: "Add Required Toolchain & Platforms",
      description: `The posting emphasizes ${topMissingTools.join(", ")}. Recruiter screening filters flag these tooling keywords.`,
      items: topMissingTools,
      actionInstruction: "Include verified tools in your Technical Skills or Development Tools category.",
      actionType: "add_to_skills",
      payload: { skills: topMissingTools },
      examplePlacement: `Employed ${topMissingTools.slice(0, 2).join(" and ")} for continuous delivery and environment testing.`,
    });

    checklist.push({
      id: "jd-tools-missing",
      priority: "HIGH",
      title: `Add missing tools: ${topMissingTools.slice(0, 2).join(", ")}`,
      description: "Recruiter screening filters look for these required toolchain proficiencies.",
      section: "skills",
      actionType: "add_to_skills",
      payload: { skills: topMissingTools },
      status: "pending",
    });
  }

  // Experience gap item if applicable
  if (experienceGap && !isJdFresher) {
    itemsToAdd.push({
      category: "Experience",
      priority: "high",
      title: "Bridge Experience Duration Notice",
      description: experienceGap,
      items: [experienceGap],
      actionInstruction: "Emphasize senior project scope, architectural depth, and end-to-end deliverables to demonstrate qualification.",
      actionType: "improve_project",
    });

    checklist.push({
      id: "jd-exp-gap",
      priority: "MEDIUM",
      title: "Emphasize architectural depth in projects",
      description: "Compensate for experience timeline difference by showing end-to-end project ownership.",
      section: "projects",
      actionType: "improve_project",
      status: "pending",
    });
  }

  // Summary alignment
  if (titleMatchScore < 70 && jdAnalysis.jobTitle) {
    itemsToAdd.push({
      category: "Keywords",
      priority: "medium",
      title: `Align Resume Headline with '${jdAnalysis.jobTitle}'`,
      description: `Your headline differs from the target role '${jdAnalysis.jobTitle}'. Mirroring standard terminology improves ATS title matching.`,
      items: [jdAnalysis.jobTitle],
      actionInstruction: `Update your target role or professional summary to explicitly reference '${jdAnalysis.jobTitle}'.`,
      actionType: "improve_summary",
      payload: { targetRole: jdAnalysis.jobTitle },
    });

    checklist.push({
      id: "jd-title-align",
      priority: "LOW",
      title: `Align headline with '${jdAnalysis.jobTitle}'`,
      description: "Mirroring job title in your summary ensures ATS headline verification passes.",
      section: "summary",
      actionType: "improve_summary",
      payload: { targetRole: jdAnalysis.jobTitle },
      status: "pending",
    });
  }

  // Generate plain English suggestions
  const suggestions: string[] = [];
  if (missingRequirements.length > 0) {
    const topMissing = missingRequirements.slice(0, 3).map((m) => m.requirement).join(", ");
    suggestions.push(`High priority: Add missing technical requirements (${topMissing}) to your Skills and Project descriptions.`);
  }
  if (weakRequirements.length > 0) {
    suggestions.push(`Demonstrate evidence for ${weakRequirements.slice(0, 2).map((w) => w.requirement).join(", ")} by describing your hands-on contributions in projects.`);
  }
  if (experienceGap) {
    suggestions.push(experienceGap);
  }
  if (suggestions.length === 0) {
    suggestions.push("Outstanding match! Your resume strongly mirrors the required skills, responsibilities, and experience depth for this posting.");
  }

  const verdict = isHighestScore
    ? `Top Tier JD Match (${overallMatchScore}%)! Your resume demonstrates strong evidence for the core skills, experience depth, and responsibilities demanded by this job posting.`
    : `Your resume matches ${overallMatchScore}% of the job requirements (${scoreGap}% gap to 100%). Follow the prioritized actions below to surface evidence and bridge missing requirements.`;

  const whatToAdd: JDWhatToAddReport = {
    isHighestScore,
    currentScore: overallMatchScore,
    highestPossibleScore: 100,
    scoreGap,
    verdict,
    itemsToAdd,
  };

  return {
    overallMatchScore,
    basicAtsScore,
    isHighestScore,
    scoreGap,

    factorScores,
    matchedRequirements,
    weakRequirements,
    missingRequirements,
    candidateClassification,

    technicalSkillsScore,
    softSkillsScore,
    toolsScore,
    certificationsScore,
    experienceScore: professionalExperienceScore,
    titleMatchScore,

    matchingTechnicalSkills: matchedRequirements.map((m) => m.requirement),
    missingTechnicalSkills: missingRequirements.map((m) => m.requirement),
    matchingSoftSkills: softSkillsMatch.matching,
    missingSoftSkills: softSkillsMatch.missing,
    matchingTools: toolsMatch.matching,
    missingTools: toolsMatch.missing,
    matchingCertifications: certificationsMatch.matching,
    missingCertifications: certificationsMatch.missing,

    requiredExperience: jdAnalysis.requiredExperience,
    actualExperience: `${totalYears} years`,
    experienceGap,

    suggestions,
    whatToAdd,
    checklist,
    jdAnalysis,
  };
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
