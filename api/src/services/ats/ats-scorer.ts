import {
  analyzeResumeSkills,
  SkillProfile,
} from "@/services/skill-intelligence";
import { validateFullName, validatePhoneNumber, validateEmail } from "@/services/resume/validation";

export type CandidateType = "fresher" | "entry-level" | "experienced";

export type CandidateClassification = {
  type: CandidateType;
  label: string;
  confidence: "high" | "medium" | "low";
  explanation: string;
  internshipCount: number;
  professionalExperienceCount: number;
  totalExperienceMonths: number;
  hasDegreeOrGraduation: boolean;
};

export type ProjectInternalScore = {
  name: string;
  score: number; // 0-100
  breakdown: {
    technicalComplexity: { score: number; max: 20; explanation: string };
    candidateContribution: { score: number; max: 20; explanation: string };
    problemSolved: { score: number; max: 15; explanation: string };
    technologiesUsed: { score: number; max: 15; explanation: string };
    resultsImpact: { score: number; max: 15; explanation: string };
    implementationDetails: { score: number; max: 10; explanation: string };
    descriptionQuality: { score: number; max: 5; explanation: string };
  };
  feedback: string[];
};

export type AtsIssue = {
  severity: "critical" | "important" | "suggestion";
  code: string;
  title: string;
  description: string;
  recommendation: string;
  section?: string;
};

export type WhatToAddItem = {
  section: "contact" | "summary" | "experience" | "skills" | "projects" | "education" | "certifications" | "achievements";
  priority: "critical" | "high" | "medium";
  title: string;
  description: string;
  suggestions: string[];
  examples?: string[];
  actionType?: "add_to_skills" | "add_to_project" | "improve_project" | "add_to_experience" | "improve_experience" | "improve_summary" | "add_certification" | "improve_education" | "add_contact" | "ignore";
};

export type WhatToAddReport = {
  isHighestScore: boolean;
  currentScore: number;
  highestPossibleScore: number;
  scoreGap: number;
  verdict: string;
  itemsToAdd: WhatToAddItem[];
};

export type SectionScoreDetail = {
  section: string;
  label: string;
  score: number;
  weight: number;
  weightedScore: number;
  status: "excellent" | "good" | "needs_improvement" | "not_applicable";
  explanation: string;
};

export type ChecklistItem = {
  id: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  description: string;
  section: string;
  actionType: "add_to_skills" | "add_to_project" | "improve_project" | "add_to_experience" | "improve_experience" | "improve_summary" | "add_certification" | "improve_education" | "add_contact" | "ignore";
  payload?: Record<string, unknown>;
  status: "pending" | "applied" | "ignored";
};

export type AtsInput = {
  personal: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    linkedin?: string | null;
    location?: string | null;
    github?: string | null;
    portfolio?: string | null;
  } | null;
  summary?: string | null;
  experiences: Array<{
    id?: string;
    description?: string | null;
    jobTitle?: string | null;
    company?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    currentlyWorking?: boolean;
  }>;
  education: Array<{
    id?: string;
    degree?: string | null;
    institution?: string | null;
    fieldOfStudy?: string | null;
    gpa?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    relevantCoursework?: string | null;
  }>;
  skills: Array<{ id?: string; name: string; category?: string }>;
  projects: Array<{
    id?: string;
    description?: string | null;
    name?: string | null;
    technologies?: string | null;
  }>;
  certifications: Array<{ id?: string; name?: string | null; issuer?: string | null }>;
  achievements: Array<{ id?: string; title?: string | null; organization?: string | null }>;
};

export type AtsScoreResult = {
  overallScore: number;
  contactScore: number;
  sectionCompletenessScore: number;
  experienceQualityScore: number;
  skillsScore: number;
  keywordScore: number;
  formattingScore: number;
  readabilityScore: number;
  isHighestScore: boolean;
  scoreGap?: number;
  verdict?: string;
  whatToAdd: WhatToAddReport;
  issues: AtsIssue[];
  skillProfile: SkillProfile;
  
  // Section scores
  projectsScore: number;
  educationScore: number;
  candidateClassification: CandidateClassification;
  dynamicWeights: Record<string, number>;
  sectionScores: Record<string, SectionScoreDetail>;
  projectScores: ProjectInternalScore[];
  checklist: ChecklistItem[];
};

const METRIC_REGEX = /\b(?:\d+[%kKmMbB]?|\$\d+|\d+\+|\d+\s*(?:users?|clients?|customers?|engineers?|team|members?|requests?|transactions?|ms|seconds?|percent|hours?|x))\b/i;
const WEAK_VERB_REGEX = /^(?:responsible for|worked on|helped with|assisted in|handled|duties included)\b/i;
const INTERNSHIP_REGEX = /\b(intern|internship|trainee|training|apprentice|fellow|fellowship|practicum|summer analyst|student|co-op)\b/i;
const COMPLEXITY_REGEX = /\b(distributed|microservices?|scalability|high-availability|concurrency|pipeline|asynchronous|redis|kafka|docker|kubernetes|aws|gcp|postgresql|machine learning|deep learning|llm|transformer|graphql|rest api|caching|indexing|multithreaded|ci\/cd|oauth|websocket|real-time|event-driven)\b/i;
const STRONG_ACTION_VERBS = /\b(architected|engineered|spearheaded|developed|designed|implemented|optimized|automated|deployed|refactored|overhauled|reduced|increased|scaled|delivered|built|created|maintained|led|managed|launched|executed|resolved|established)\b/i;

/**
 * Detects whether an isolated word is random keyboard mash / gibberish:
 * - 5+ consecutive consonants (rare in real English/tech names)
 * - Vowel-to-letter ratio < 0.18 for words of length >= 5
 * - Common QWERTY row mash sequences
 */
export function isWordGibberish(word: string): boolean {
  if (!word) return false;
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length < 4) return false;

  // Check for 5 or more consecutive consonants (excluding legitimate abbreviations like 'graphql' -> graph-q-l has 'phq' 3)
  if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(clean)) {
    return true;
  }

  // Vowel ratio check for words length >= 5 (vowels: a, e, i, o, u, y)
  const vowels = (clean.match(/[aeiouy]/gi) || []).length;
  if (vowels === 0 || (clean.length >= 5 && vowels / clean.length < 0.18)) {
    return true;
  }

  // Common keyboard mash patterns
  const mashPatterns = [
    /asdf|dfgh|ghjk|hjkl|zxcv|xcvb|cvbn|vbnm|qwer|wert|erty|rtyu|tyui|yuio|uiop/i,
    /rtygh|fghg|ghjhy|ytrer|tgyth|etbef|etbes|etbet|etfbh|etfvg|etges|sertb|sfvge/i,
  ];
  if (mashPatterns.some((pattern) => pattern.test(clean))) {
    return true;
  }

  return false;
}

/**
 * Detects whether a multi-word text block is largely gibberish:
 */
export function isTextGibberish(text: string): boolean {
  if (!text || text.trim().length === 0) return false;
  const tokens = text.trim().split(/\s+/).filter((w) => w.replace(/[^a-z]/gi, "").length >= 4);
  if (tokens.length === 0) return false;

  const gibberishTokens = tokens.filter(isWordGibberish);
  return gibberishTokens.length / tokens.length >= 0.4;
}

/**
 * Section 4 & 5: Candidate Type Detection
 * Separates Internships/Training from Genuine Professional Experience.
 */
export function detectCandidateType(input: AtsInput): CandidateClassification {
  const experiences = input.experiences ?? [];
  let internshipCount = 0;
  let professionalExperienceCount = 0;
  let totalExperienceMonths = 0;

  for (const exp of experiences) {
    const titleAndCompany = `${exp.jobTitle || ""} ${exp.company || ""}`.toLowerCase();
    if (INTERNSHIP_REGEX.test(titleAndCompany)) {
      internshipCount++;
    } else {
      professionalExperienceCount++;
      // Calculate months if dates exist
      if (exp.startDate) {
        const start = new Date(exp.startDate);
        const end = exp.currentlyWorking || !exp.endDate ? new Date() : new Date(exp.endDate);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          const months = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.4375)));
          totalExperienceMonths += Math.min(months, 120);
        } else {
          totalExperienceMonths += 12; // default 1 year per listed full-time role
        }
      } else {
        totalExperienceMonths += 12;
      }
    }
  }

  const hasDegreeOrGraduation = (input.education ?? []).length > 0;
  const projectCount = (input.projects ?? []).length;

  // Fresher classification rule:
  // No full-time professional employment (internships and training do NOT disqualify from fresher status!)
  if (professionalExperienceCount === 0) {
    const explanation = experiences.length === 0
      ? "Student / Fresher Profile: Scored with a primary focus on your technical projects, practical skills, and education."
      : `Student / Fresher Profile: Evaluated with ${internshipCount} internship engagement${internshipCount === 1 ? "" : "s"}, highlighting hands-on projects and technical skills.`;
    return {
      type: "fresher",
      label: "Fresher / College Graduate",
      confidence: "high",
      explanation,
      internshipCount,
      professionalExperienceCount: 0,
      totalExperienceMonths: 0,
      hasDegreeOrGraduation,
    };
  }

  // Entry-Level: under 24 months of professional work
  if (totalExperienceMonths < 24 || professionalExperienceCount === 1) {
    return {
      type: "entry-level",
      label: "Entry-Level Professional (0-2 Years)",
      confidence: "medium",
      explanation: `Early Career Profile: Evaluated across your professional experience (~${Math.round(totalExperienceMonths / 12 * 10) / 10} years), key projects, and core technical skills.`,
      internshipCount,
      professionalExperienceCount,
      totalExperienceMonths,
      hasDegreeOrGraduation,
    };
  }

  // Experienced: 2+ years of professional employment
  const years = Math.round(totalExperienceMonths / 12 * 10) / 10;
  return {
    type: "experienced",
    label: `Experienced Professional (${years}+ Years)`,
    confidence: "high",
    explanation: `Experienced Professional Profile: Evaluated primarily on your career achievements, work history, and technical leadership across ${professionalExperienceCount} roles.`,
    internshipCount,
    professionalExperienceCount,
    totalExperienceMonths,
    hasDegreeOrGraduation,
  };
}

/**
 * Section 12: Project Internal Scoring
 * 100% total per project:
 * Technical Complexity / Depth: 20%
 * Candidate Contribution: 20%
 * Problem Solved: 15%
 * Technologies Used: 15%
 * Results / Impact: 15%
 * Implementation Details: 10%
 * Description Quality: 5%
 */
export function scoreProjectInternal(project: {
  name?: string | null;
  description?: string | null;
  technologies?: string | null;
}): ProjectInternalScore {
  const name = project.name?.trim() || "Untitled Project";
  const desc = project.description?.trim() || "";
  const tech = project.technologies?.trim() || "";
  const combined = `${name} ${tech} ${desc}`;
  const descWords = desc.split(/\s+/).filter((w) => w.length > 1).length;

  if ((descWords === 0 && !tech) || isTextGibberish(desc) || (name !== "Untitled Project" && isWordGibberish(name))) {
    return {
      name,
      score: 0,
      breakdown: {
        technicalComplexity: { score: 0, max: 20, explanation: descWords === 0 ? "No description provided." : "Unrecognized / keyboard mash content detected." },
        candidateContribution: { score: 0, max: 20, explanation: "No details on candidate contribution." },
        problemSolved: { score: 0, max: 15, explanation: "No problem statement articulated." },
        technologiesUsed: { score: 0, max: 15, explanation: "No technologies or libraries listed." },
        resultsImpact: { score: 0, max: 15, explanation: "No measurable results or metrics." },
        implementationDetails: { score: 0, max: 10, explanation: "No implementation details provided." },
        descriptionQuality: { score: 0, max: 5, explanation: "Unparseable description." },
      },
      feedback: ["Replace placeholder or random text with legitimate project details."],
    };
  }

  // 1. Technical Complexity (max 20)
  const complexityMatches = (combined.match(COMPLEXITY_REGEX) || []).length;
  const techCompScore = complexityMatches >= 3
    ? 20
    : complexityMatches === 2
      ? 15
      : complexityMatches === 1
        ? 10
        : descWords >= 15
          ? 7
          : descWords >= 6
            ? 5
            : 0;
  const techCompExpl = techCompScore >= 15
    ? "High architectural depth with modern multi-tier / cloud components detected."
    : techCompScore >= 10
      ? "Moderate complexity. Consider showcasing backend APIs, database architecture, or deployment."
      : "Low complexity. Detail the underlying architecture, data store, or distributed workflow.";

  // 2. Candidate Contribution (max 20)
  const hasActionVerb = STRONG_ACTION_VERBS.test(desc);
  const actionVerbMatches = (desc.match(STRONG_ACTION_VERBS) || []).length;
  const contribScore = actionVerbMatches >= 2
    ? 20
    : hasActionVerb
      ? 14
      : descWords >= 20
        ? 8
        : descWords >= 6
          ? 6
          : 0;
  const contribExpl = contribScore >= 14
    ? "Strong active contribution verbs ('architected', 'developed', 'optimized') demonstrate clear ownership."
    : "Highlight direct personal ownership using active verbs ('Engineered', 'Built', 'Implemented') rather than passive tasks.";

  // 3. Problem Solved (max 15)
  const problemRegex = /\b(to solve|enabling|built to|designed for|allows users|automated|streamlined|resolved|overcame|purpose)\b/i;
  const hasProblem = problemRegex.test(desc);
  const problemScore = hasProblem ? 15 : descWords >= 20 ? 8 : descWords >= 6 ? 5 : 0;
  const problemExpl = hasProblem
    ? "Clearly articulates the problem statement and practical business/user utility."
    : "Explicitly state the exact problem or workflow challenge this project solves.";

  // 4. Technologies Used (max 15)
  const techList = tech.split(/[,|•\n]/).map(t => t.trim()).filter(Boolean);
  const techMatchesInDesc = (desc.match(/\b(React|Node|Python|PostgreSQL|Docker|TypeScript|AWS|MongoDB|FastAPI|Next\.js|Go|Java|Redis)\b/gi) || []).length;
  const totalTech = Math.max(techList.length, techMatchesInDesc);
  const techScore = totalTech >= 3 ? 15 : totalTech >= 2 ? 10 : totalTech === 1 ? 7 : descWords >= 6 ? 4 : 0;
  const techExpl = techScore >= 10
    ? `Specific, modern technology stack specified (${totalTech}+ tools identified).`
    : "List the concrete frameworks, databases, and libraries used (e.g. Next.js, PostgreSQL, Docker).";

  // 5. Results / Impact (max 15)
  const hasMetrics = METRIC_REGEX.test(desc);
  const resultsScore = hasMetrics ? 15 : descWords >= 25 ? 8 : descWords >= 6 ? 4 : 0;
  const resultsExpl = hasMetrics
    ? "Outstanding inclusion of quantifiable metrics, scale, or benchmark improvements."
    : "Add measurable impact or benchmark metrics (e.g., latency reduction, test coverage, user counts).";

  // 6. Implementation Details (max 10)
  const implRegex = /\b(api|rest|crud|database|index|query|auth|jwt|oauth|state|redux|zustand|responsive|ui|schema|orm|prisma|drizzle|unit test|ci\/cd|pipeline)\b/i;
  const implMatches = (desc.match(implRegex) || []).length;
  const implScore = implMatches >= 2 ? 10 : implMatches === 1 ? 6 : descWords >= 15 ? 4 : descWords >= 6 ? 2 : 0;
  const implExpl = implScore >= 6
    ? "Solid implementation specifics detailing architecture, protocols, or schema design."
    : "Mention concrete implementation mechanisms (e.g., RESTful endpoints, database schema, indexing).";

  // 7. Description Quality (max 5)
  const isBulletStyle = desc.includes("•") || desc.includes("-") || desc.includes("\n");
  const descQualityScore = descWords >= 20 && isBulletStyle ? 5 : descWords >= 12 ? 4 : descWords >= 6 ? 3 : 0;
  const descQualityExpl = descQualityScore >= 4 ? "Well-formatted and readable bullet points." : "Format project description with structured, concise bullet points.";

  const total = Math.min(100, techCompScore + contribScore + problemScore + techScore + resultsScore + implScore + descQualityScore);

  const feedback: string[] = [];
  if (techCompScore < 14) feedback.push("Expand on backend architecture, API patterns, or data pipelines to elevate technical depth.");
  if (contribScore < 14) feedback.push("Open bullet points with strong power action verbs (e.g. 'Engineered', 'Architected').");
  if (resultsScore < 10) feedback.push("Add quantifiable metrics or user impact (e.g. '% faster', 'processed X requests').");

  return {
    name,
    score: total,
    breakdown: {
      technicalComplexity: { score: techCompScore, max: 20, explanation: techCompExpl },
      candidateContribution: { score: contribScore, max: 20, explanation: contribExpl },
      problemSolved: { score: problemScore, max: 15, explanation: problemExpl },
      technologiesUsed: { score: techScore, max: 15, explanation: techExpl },
      resultsImpact: { score: resultsScore, max: 15, explanation: resultsExpl },
      implementationDetails: { score: implScore, max: 10, explanation: implExpl },
      descriptionQuality: { score: descQualityScore, max: 5, explanation: descQualityExpl },
    },
    feedback,
  };
}

/**
 * Legacy test fixture scorer. Product ATS scores use scoreConfirmedResume.
 * This function is not exported from the ATS package entry and must not be called by a route.
 * Job matching still imports detectCandidateType from this file. That helper is not an ATS score.
 */
export function scoreResume(input: AtsInput): AtsScoreResult {
  const issues: AtsIssue[] = [];
  const itemsToAdd: WhatToAddItem[] = [];
  const checklist: ChecklistItem[] = [];

  // 1. Detect candidate type (Fresher vs Entry-Level vs Experienced)
  const classification = detectCandidateType(input);

  // 2. Score Contact Information (Master Prompt Section 18)
  const nameVal = validateFullName(input.personal?.fullName || "");
  const emailVal = validateEmail(input.personal?.email || "");
  const phoneVal = validatePhoneNumber(input.personal?.phone || "");
  const hasLinkedin = Boolean(
    input.personal?.linkedin &&
    /linkedin|lnkedin|linkdin|likedin|lnkd\.in/i.test(input.personal.linkedin)
  );

  // Contact score calculation:
  // - A candidate MUST have a genuine, validated human name (not gibberish, not placeholder, not single-word).
  // - A candidate MUST have at least one valid direct communication channel (email or phone).
  // - If neither email nor phone is provided, contactScore is 0% because employers have zero ways to reach the candidate.
  // - Weight breakdown:
  //     Valid Full Name: 30 pts
  //     Valid Professional Email: 35 pts
  //     Valid Phone Number (+country code, 10 digits): 25 pts
  //     LinkedIn / Professional Link: 10 pts
  let contactScore = 0;
  if (nameVal.isValid && (emailVal.isValid || phoneVal.isValid)) {
    let scoreAcc = 30; // 30 points for valid human name
    if (emailVal.isValid) scoreAcc += 35;
    if (phoneVal.isValid) scoreAcc += 25;
    if (hasLinkedin) scoreAcc += 10;
    contactScore = Math.min(100, scoreAcc);
  } else {
    contactScore = 0;
  }

  if (!input.personal?.fullName || !nameVal.isValid) {
    const isMissing = !input.personal?.fullName;
    issues.push({
      severity: "critical",
      code: isMissing ? "missing_name" : "invalid_name",
      title: isMissing ? "Missing Full Name" : "Invalid Full Name",
      description: nameVal.error || "Please enter a genuine first and last name (letters only).",
      recommendation: "Provide your authentic full name (e.g. Alex Morgan) without placeholder or random characters.",
      section: "personal",
    });
    checklist.push({
      id: "contact_name",
      priority: "HIGH",
      title: "Add valid full name",
      description: "Recruiters and ATS require a real human full name.",
      section: "contact",
      actionType: "add_contact",
      status: "pending",
    });
  }

  if (!input.personal?.email || !emailVal.isValid) {
    const isMissing = !input.personal?.email;
    issues.push({
      severity: "critical",
      code: isMissing ? "missing_email" : "invalid_email",
      title: isMissing ? "Missing Email Address" : "Invalid or Placeholder Email",
      description: emailVal.error || "Recruiters and ATS parsers cannot route communications without a valid email.",
      recommendation: "Add a genuine, reachable email address (placeholder emails like hi@bye.com are rejected).",
      section: "personal",
    });
    checklist.push({
      id: "contact_email",
      priority: "HIGH",
      title: "Add professional email address",
      description: "Required for ATS parsing and recruiter correspondence.",
      section: "contact",
      actionType: "add_contact",
      status: "pending",
    });
  }

  if (!input.personal?.phone || !phoneVal.isValid) {
    const isMissing = !input.personal?.phone;
    issues.push({
      severity: "important",
      code: isMissing ? "missing_phone" : "invalid_phone",
      title: isMissing ? "Missing Phone Number" : "Invalid Phone Number",
      description: phoneVal.error || "Phone number must start with a '+' and country code, followed by a 10-digit number.",
      recommendation: "Provide a valid phone number with country code (e.g. +91 9876543210 or +1 4155552671).",
      section: "personal",
    });
    checklist.push({
      id: "contact_phone",
      priority: "HIGH",
      title: "Add 10-digit phone number with country code",
      description: "Recruiter phone screens require a valid phone number starting with + and country code.",
      section: "contact",
      actionType: "add_contact",
      status: "pending",
    });
  }

  if (!hasLinkedin) {
    issues.push({
      severity: "suggestion",
      code: "missing_linkedin",
      title: "Missing LinkedIn profile",
      description: "A customized LinkedIn profile allows hiring teams to view your professional network.",
      recommendation: "Add your LinkedIn profile link to your header.",
      section: "personal",
    });
    checklist.push({
      id: "contact_linkedin",
      priority: "MEDIUM",
      title: "Add LinkedIn profile link",
      description: "Enhance candidate credibility with a link to your LinkedIn profile.",
      section: "contact",
      actionType: "add_contact",
      status: "pending",
    });
  }

  if (!input.personal?.github && !input.personal?.portfolio) {
    checklist.push({
      id: "contact_github",
      priority: "MEDIUM",
      title: "Add GitHub or Portfolio link",
      description: "Showcase code repositories and live deployments to hiring managers.",
      section: "contact",
      actionType: "add_contact",
      status: "pending",
    });
  }

  // 3. Score Skills & Skill Evidence (Master Prompt Sections 6, 7, 8, 9)
  const rawSkills = (input.skills ?? []).map((s) => s.name);
  const skillProfile = analyzeResumeSkills(rawSkills, {
    experiences: input.experiences ?? [],
    projects: input.projects ?? [],
    education: input.education ?? [],
    certifications: input.certifications ?? [],
  });

  const recognizedSkills = skillProfile.allSkills.filter(
    (s) => s.confidence >= 0.75 && !isWordGibberish(s.skill)
  );
  const totalSkillsCount = skillProfile.summary.totalSkills;
  const recognizedSkillsCount = recognizedSkills.length;
  const demonstratedCount = recognizedSkills.filter(
    (s) => s.evidenceStrength === "strong" || s.evidenceStrength === "medium"
  ).length;
  const evidenceRatio = recognizedSkillsCount > 0 ? demonstratedCount / recognizedSkillsCount : 0;

  let skillsScore = 0;
  if (recognizedSkillsCount === 0) {
    skillsScore = 0;
    issues.push({
      severity: "critical",
      code: "missing_or_unrecognized_skills",
      title: rawSkills.length > 0 ? "Unrecognized technical skills" : "No technical skills listed",
      description: rawSkills.length > 0
        ? "None of your listed skills could be matched against standard technical frameworks, languages, or tools."
        : "Skills are essential for matching recruiter search filters.",
      recommendation: "Add recognized technologies, languages, and tools (e.g. React, Python, SQL, Docker).",
      section: "skills",
    });
    checklist.push({
      id: "skills_add_core",
      priority: "HIGH",
      title: "Add Core Technical Skills",
      description: "List languages, frameworks, databases, and development tools.",
      section: "skills",
      actionType: "add_to_skills",
      status: "pending",
    });
  } else {
    // Reward breadth of recognized skills (up to 50 pts) + evidence depth (up to 50 pts)
    const breadthScore = Math.min(50, 20 + recognizedSkillsCount * 10);
    const depthScore = Math.min(50, Math.round(evidenceRatio * 50));
    skillsScore = breadthScore + depthScore;

    if (totalSkillsCount >= 5 && demonstratedCount === 0) {
      issues.push({
        severity: "important",
        code: "skills_keyword_stuffing",
        title: "Add project examples for your listed skills",
        description: "Recruiters and ATS scanners look for skills used in real context. Currently, your listed skills are not mentioned in your projects or experience.",
        recommendation: "Demonstrate your listed skills in actual project or work bullets to show real-world capability.",
        section: "skills",
      });
    }

    const hasExplicitCategories = (input.skills ?? []).some((s) => Boolean(s.category && s.category !== "Technical Skills"));
    if (totalSkillsCount >= 5 && (!hasExplicitCategories || skillProfile.categories.length <= 1)) {
      issues.push({
        severity: "suggestion",
        code: "skills_unorganized_list",
        title: "Organize skills into categories",
        description: "Listing all skills in a single unorganized block makes it harder for recruiters and ATS parsers.",
        recommendation: "Consider grouping your skills into clear categories such as Programming Languages, Frameworks, Databases, and Tools.",
        section: "skills",
      });
    }

    if (evidenceRatio < 0.4 && totalSkillsCount >= 5 && demonstratedCount > 0) {
      issues.push({
        severity: "important",
        code: "weak_skill_evidence",
        title: "Skills lack practical evidence",
        description: `Only ${demonstratedCount} of ${totalSkillsCount} listed skills are demonstrated in your project or experience descriptions.`,
        recommendation: "Reference your listed technologies in your project or role bullet points to provide strong proof.",
        section: "skills",
      });
      checklist.push({
        id: "skills_evidence_boost",
        priority: "HIGH",
        title: "Integrate listed skills into project descriptions",
        description: "Back up unverified skills with concrete bullet points to maximize ATS evidence strength.",
        section: "projects",
        actionType: "improve_project",
        status: "pending",
      });
    }

    if (totalSkillsCount < 6 || evidenceRatio < 0.5) {
      itemsToAdd.push({
        section: "skills",
        priority: totalSkillsCount < 4 ? "critical" : "high",
        title: "Expand Technical Skills & Stack Evidence",
        description: "ATS screeners search for specific toolchains, languages, and technical frameworks.",
        suggestions: [
          "Add core programming languages, frameworks, and database technologies.",
          "Demonstrate your listed skills in actual project descriptions to gain full ATS credit.",
        ],
        actionType: "add_to_skills",
      });
    }
  }

  // 4. Score Projects (Section 11 & 12)
  const rawProjects = input.projects ?? [];
  const projectScores: ProjectInternalScore[] = rawProjects.map(scoreProjectInternal);
  
  let projectsScore = 0;
  if (projectScores.length === 0) {
    projectsScore = 0;
    const severity = classification.type === "fresher" ? "critical" : "important";
    issues.push({
      severity,
      code: "missing_projects",
      title: classification.type === "fresher" ? "Missing projects (Crucial for Freshers)" : "Missing technical projects",
      description: classification.type === "fresher"
        ? "For college graduates and freshers, projects are the #1 proof of technical capability."
        : "Projects demonstrate hands-on initiative and expertise outside daily work duties.",
      recommendation: "Add 2-3 substantial projects detailing problem, stack, and results.",
      section: "projects",
    });
    checklist.push({
      id: "project_add_primary",
      priority: "HIGH",
      title: "Add at least 2 in-depth projects",
      description: "Detail architecture, technologies, problem solved, and measurable impact.",
      section: "projects",
      actionType: "add_to_project",
      status: "pending",
    });
    itemsToAdd.push({
      section: "projects",
      priority: classification.type === "fresher" ? "critical" : "high",
      title: "Add In-Depth Portfolio Projects",
      description: "Portfolio projects demonstrate hands-on architectural capability.",
      suggestions: [
        "Include 2-3 end-to-end projects detailing architecture, technologies, and measurable results.",
      ],
      actionType: "add_to_project",
    });
  } else {
    const avgScore = projectScores.reduce((acc, p) => acc + p.score, 0) / projectScores.length;
    const volumeMultiplier = projectScores.length >= 3 ? 1.0 : projectScores.length === 2 ? 0.95 : 0.85;
    projectsScore = Math.min(100, Math.round(avgScore * volumeMultiplier));

    if (projectsScore < 60) {
      issues.push({
        severity: "important",
        code: "weak_project_depth",
        title: "Projects need greater technical depth",
        description: "Your projects lack metrics, architecture details, or explicit problem statements.",
        recommendation: "Expand on the architecture, implementation choices, and measurable results.",
        section: "projects",
      });
      checklist.push({
        id: "project_deepen_details",
        priority: "MEDIUM",
        title: "Enhance project technical depth and metrics",
        description: "Add quantifiable results and architecture details to your projects.",
        section: "projects",
        actionType: "improve_project",
        status: "pending",
      });
    }
  }

  // 5. Score Professional Experience (Section 13)
  const rawExperiences = input.experiences ?? [];
  let experienceQualityScore = 0;
  let experienceScore = 0;

  if (rawExperiences.length === 0) {
    issues.push({
      severity: classification.type === "fresher" ? "suggestion" : "critical",
      code: "missing_experience",
      title: "Missing work experience",
      description: classification.type === "fresher"
        ? "Adding internships, training, or practical engagements provides workplace context."
        : "Experienced candidate profile requires documented employment history.",
      recommendation: "Add your professional roles or internships with company, dates, and accomplishments.",
      section: "experience",
    });

    experienceScore = 0;
    experienceQualityScore = 0;

    if (classification.type !== "fresher") {
      checklist.push({
        id: "exp_add_employment",
        priority: "HIGH",
        title: "Add professional employment history",
        description: "Include company, title, dates, and 3-5 Google XYZ achievement bullets.",
        section: "experience",
        actionType: "add_to_experience",
        status: "pending",
      });
    }
  } else {
      const descriptions = rawExperiences.map((e) => e.description ?? "");
      const detailedBullets = descriptions.filter((d) => d.length >= 50).length;
      const actionBullets = descriptions.filter((d) => STRONG_ACTION_VERBS.test(d)).length;
      const metricsBullets = descriptions.filter((d) => METRIC_REGEX.test(d)).length;
      const weakVerbBullets = descriptions.filter((d) => WEAK_VERB_REGEX.test(d.trim())).length;

      const detailRatio = detailedBullets / rawExperiences.length;
      const actionRatio = actionBullets / rawExperiences.length;
      const metricsRatio = metricsBullets / Math.max(1, rawExperiences.length);

      experienceQualityScore = Math.min(100, Math.round(detailRatio * 35 + actionRatio * 35 + metricsRatio * 30));
      experienceScore = experienceQualityScore;

      if (metricsRatio < 0.5) {
        issues.push({
          severity: "important",
          code: "missing_quantifiable_metrics",
          title: "Add Quantifiable Metrics to Experience",
          description: "Measurable metrics (%, $, latency, users, throughput) increase ATS ranking and recruiter callbacks.",
          recommendation: "Include specific percentages, dollar values, scale numbers, or performance gains.",
          section: "experience",
        });
        checklist.push({
          id: "exp_add_metrics",
          priority: "HIGH",
          title: "Include quantifiable metrics in experience bullets",
          description: "Quantify impact with numbers: % improvement, time saved, revenue impact, or scale.",
          section: "experience",
          actionType: "improve_experience",
          status: "pending",
        });
      }

      if (weakVerbBullets > 0) {
        checklist.push({
          id: "exp_power_verbs",
          priority: "MEDIUM",
          title: "Replace passive verbs with strong action verbs",
          description: "Replace 'Worked on' or 'Responsible for' with 'Architected', 'Spearheaded', 'Optimized'.",
          section: "experience",
          actionType: "improve_experience",
          status: "pending",
        });
      }
    }

    if (rawExperiences.length === 0 || experienceQualityScore < 75) {
      itemsToAdd.push({
        section: "experience",
        priority: rawExperiences.length === 0 ? "critical" : "high",
        title: rawExperiences.length === 0 ? "Add Work Experience or Practical Engagements" : "Add Quantifiable Metrics to Experience",
        description: "Recruiters and ATS algorithms prioritize quantifiable results using Google's XYZ formula.",
        suggestions: [
          "Include measurable impact: percentages, latency reductions, user scale, or team achievements.",
          "Start bullet points with assertive past-tense action verbs (Engineered, Architected, Automated).",
        ],
        actionType: rawExperiences.length === 0 ? "add_to_experience" : "improve_experience",
      });
    }

  // 6. Score Education (Section 15)
  const rawEducation = input.education ?? [];
  const validEducation = rawEducation.filter((e) => {
    const inst = (e.institution || "").trim();
    const deg = ((e.degree || "") + " " + (e.fieldOfStudy || "")).trim();
    if (!inst && !deg) return true; // Allow basic record placeholder without gibberish
    const isInstGibberish = inst.length >= 4 && (isWordGibberish(inst) || isTextGibberish(inst));
    const isDegGibberish = deg.length >= 4 && (isWordGibberish(deg) || isTextGibberish(deg));
    if (isInstGibberish || isDegGibberish) return false;
    return true;
  });

  let educationScore = 0;
  if (rawEducation.length === 0) {
    educationScore = 0;
    const severity = classification.type === "fresher" ? "critical" : "important";
    issues.push({
      severity,
      code: "missing_education",
      title: "Missing education credentials",
      description: "Degree and university details are filtered by ATS compliance screening.",
      recommendation: "Add your degree, university name, field of study, and graduation year.",
      section: "education",
    });
    checklist.push({
      id: "edu_add_degree",
      priority: "HIGH",
      title: "Add degree and university credentials",
      description: "Include institution name, degree title, major, and graduation year.",
      section: "education",
      actionType: "improve_education",
      status: "pending",
    });
  } else if (validEducation.length === 0) {
    educationScore = 0;
    issues.push({
      severity: "critical",
      code: "unrecognized_education",
      title: "Unrecognized educational credentials",
      description: "ATS parsing could not identify recognizable degree or institution names from your input.",
      recommendation: "Provide standard academic credentials (e.g. B.Tech in Computer Science, State University).",
      section: "education",
    });
  } else {
    const hasField = validEducation.some(e => Boolean((e.fieldOfStudy || e.degree || "").trim()));
    const hasSchool = validEducation.some(e => Boolean((e.institution || "").trim()));
    const hasAdequateField = validEducation.some(e => ((e.fieldOfStudy || "") + (e.degree || "")).trim().length >= 3 && !isWordGibberish((e.fieldOfStudy || "") + (e.degree || "")));
    const hasAdequateSchool = validEducation.some(e => (e.institution || "").trim().length >= 3 && !isWordGibberish(e.institution || ""));
    const hasDates = validEducation.some(e => Boolean(e.startDate || e.endDate));

    if (hasAdequateField && hasAdequateSchool) {
      educationScore = hasDates ? 100 : 80;
    } else if (hasField || hasSchool) {
      educationScore = 55;
    } else {
      educationScore = 40;
    }
  }

  // 7. Score Professional Summary (Section 17)
  let summaryScore = 0;
  const trimmedSummary = (input.summary || "").trim();
  const summaryWords = trimmedSummary ? trimmedSummary.split(/\s+/).filter(Boolean).length : 0;
  const isSummaryGibberish = isTextGibberish(trimmedSummary);

  if (summaryWords === 0) {
    summaryScore = 0;
    issues.push({
      severity: "important",
      code: "missing_summary",
      title: "Missing professional summary",
      description: "A summary primes recruiters with your specialization and value proposition.",
      recommendation: classification.type === "fresher"
        ? "Add a summary highlighting your degree, key technical stack, top project, and target role."
        : "Add a summary stating years of experience, core tech stack, and top quantifiable achievements.",
      section: "summary",
    });
    checklist.push({
      id: "summary_add_high_impact",
      priority: "MEDIUM",
      title: "Add high-impact professional summary",
      description: classification.type === "fresher"
        ? "Write a 3-sentence summary highlighting your technical strengths, major project, and career focus."
        : "Write a 3-sentence executive summary stating seniority, core stack, and measurable impact.",
      section: "summary",
      actionType: "improve_summary",
      status: "pending",
    });
    itemsToAdd.push({
      section: "summary",
      priority: "high",
      title: "Add a High-Impact Professional Summary",
      description: "A strong professional summary immediately positions your candidate level and core skills for ATS parsers.",
      suggestions: [
        "Include target role title, years of experience or graduation status, and top 2-3 technical proficiencies.",
        "Highlight your strongest measurable impact or specialized domain focus.",
      ],
      actionType: "improve_summary",
    });
  } else if (isSummaryGibberish) {
    summaryScore = 0;
    issues.push({
      severity: "critical",
      code: "unparseable_summary",
      title: "Unparseable professional summary",
      description: "Your summary appears to contain keyboard-mash or unparseable words.",
      recommendation: "Replace with 2-3 coherent sentences describing your technical expertise and career focus.",
      section: "summary",
    });
  } else if (summaryWords < 5) {
    summaryScore = 15;
    issues.push({
      severity: "important",
      code: "summary_too_short",
      title: "Professional summary is too brief",
      description: "A summary with fewer than 5 words lacks the detail required for ATS keyword extraction.",
      recommendation: "Write a 2-4 sentence summary outlining your core focus, technical competencies, and impact.",
      section: "summary",
    });
  } else if (summaryWords < 12) {
    summaryScore = 70;
  } else if (summaryWords <= 120) {
    summaryScore = 100;
  } else if (summaryWords <= 180) {
    summaryScore = 80;
  } else {
    summaryScore = 60;
  }

  // 8. Score Internships & Training (Section 14)
  const internshipEntries = (input.experiences ?? []).filter(e => INTERNSHIP_REGEX.test(`${e.jobTitle || ""} ${e.company || ""}`));
  const internshipsScore = internshipEntries.length >= 2 ? 100 : internshipEntries.length === 1 ? 85 : 0;

  // 9. Score Certifications (Section 16)
  const rawCertifications = input.certifications ?? [];
  const validCerts = rawCertifications.filter(c => {
    const certName = (c.name || "").trim();
    const certIssuer = (c.issuer || "").trim();
    if (!certName && !certIssuer) return false;
    return !isWordGibberish(certName) && !isWordGibberish(certIssuer);
  });
  const certificationsScore = validCerts.length >= 2 ? 100 : validCerts.length === 1 ? 80 : 0;
  if (rawCertifications.length === 0) {
    checklist.push({
      id: "cert_add_credentials",
      priority: "LOW",
      title: "Add industry certifications or credentials",
      description: "Cloud (AWS/GCP), security, or specialized certifications add third-party validation.",
      section: "certifications",
      actionType: "add_certification",
      status: "pending",
    });
  }

  // 10. ATS Formatting & Parsing (Section 19)
  let formattingScore = 0;
  if (nameVal.isValid) formattingScore += 15;
  if (emailVal.isValid) formattingScore += 15;
  if (phoneVal.isValid) formattingScore += 10;
  if (hasLinkedin) formattingScore += 10;

  // Genuine extractable sections:
  const validProjects = (input.projects ?? []).filter(p => (p.description || "").length >= 10 && !isTextGibberish(p.description || ""));
  const validExperiences = (input.experiences ?? []).filter(e => (e.description || "").length >= 10 && !isTextGibberish(e.description || ""));

  let parseableSections = 0;
  if (recognizedSkillsCount >= 3) parseableSections++;
  if (validEducation.length > 0) parseableSections++;
  if (validProjects.length > 0) parseableSections++;
  if (validExperiences.length > 0) parseableSections++;
  if (summaryScore >= 50) parseableSections++;

  formattingScore += Math.min(30, parseableSections * 8);

  const hasStructuredBullets = [
    ...validExperiences.map(e => e.description || ""),
    ...validProjects.map(p => p.description || ""),
  ].some(d => d.includes("•") || d.includes("-") || d.includes("\n") || d.length >= 50);
  if (hasStructuredBullets) formattingScore += 20;

  formattingScore = Math.min(100, Math.max(0, formattingScore));

  // 11. Content Quality & Consistency (Section 20 & 21)
  const allDescriptions = [
    input.summary || "",
    ...(input.experiences ?? []).map(e => e.description || ""),
    ...(input.projects ?? []).map(p => p.description || ""),
  ].filter(Boolean);
  const combinedText = allDescriptions.join(" ");
  const totalWords = combinedText.split(/\s+/).filter(Boolean).length;
  const metricCount = (combinedText.match(METRIC_REGEX) || []).length;
  const weakVerbCount = (combinedText.match(WEAK_VERB_REGEX) || []).length;
  const actionVerbCount = (combinedText.match(STRONG_ACTION_VERBS) || []).length;

  let qualityBase = 0;
  if (totalWords >= 15) qualityBase += 15;
  if (totalWords >= 50) qualityBase += 15;
  qualityBase += Math.min(35, actionVerbCount * 12);
  qualityBase += Math.min(35, metricCount * 12);
  qualityBase -= weakVerbCount * 10;

  const contentQualityScore = Math.min(100, Math.max(0, qualityBase));

  // Section Completeness backward-compat score
  const sectionCount = [
    input.summary,
    (input.experiences ?? []).length,
    (input.education ?? []).length,
    (input.skills ?? []).length,
    (input.projects ?? []).length,
    (input.certifications ?? []).length,
    (input.achievements ?? []).length,
  ].filter(Boolean).length;
  const sectionCompletenessScore = Math.round((sectionCount / 7) * 100);
  const keywordScore = Math.min(100, Math.round(totalSkillsCount * 6 + demonstratedCount * 4));
  const readabilityScore = input.summary && input.summary.length <= 1000 ? 100 : input.summary ? 70 : 50;

  // 12. Dynamic Weighting Selection (Reallocated formatting & quality weights to core sections)
  let weights: Record<string, number>;
  if (classification.type === "fresher") {
    weights = {
      projects: 40, // boosted from 30 (+10)
      skills: 25, // boosted from 20 (+5)
      education: 15,
      summary: 10,
      internships: internshipEntries.length > 0 ? 5 : 0,
      certifications: rawCertifications.length > 0 ? 5 : 0,
      contact: 5,
      experience: 0, // N/A: excluded, NOT 0!
    };
  } else if (classification.type === "entry-level") {
    weights = {
      experience: 31, // boosted from 25 (+6)
      projects: 26, // boosted from 22 (+4)
      skills: 20, // boosted from 18 (+2)
      education: 10,
      summary: 8,
      internships: 0,
      certifications: rawCertifications.length > 0 ? 5 : 0,
      contact: 5,
    };
  } else {
    weights = {
      experience: 38, // boosted from 32 (+6)
      skills: 21, // boosted from 18 (+3)
      projects: 20, // boosted from 18 (+2)
      education: 8,
      summary: 8,
      internships: 0,
      certifications: rawCertifications.length > 0 ? 4 : 0,
      contact: 5,
    };
  }

  // Dynamic Normalization: calculate total applicable weight and final score out of 100
  const applicableWeightSum = Object.values(weights).reduce((a, b) => a + b, 0);

  const weightedSum =
    (weights.projects * projectsScore) +
    (weights.skills * skillsScore) +
    (weights.education * educationScore) +
    (weights.summary * summaryScore) +
    (weights.internships * internshipsScore) +
    (weights.certifications * certificationsScore) +
    (weights.contact * contactScore) +
    (weights.experience ? weights.experience * experienceScore : 0);

  // Gating check: if the resume has no substantive career sections populated (0 skills, 0 projects, 0 experience, 0 education, 0 summary),
  // or if the identity is invalid and uncontactable, overall ATS score is 0.
  const hasSubstantiveContent =
    recognizedSkillsCount >= 1 ||
    validProjects.length >= 1 ||
    validExperiences.length >= 1 ||
    validEducation.length >= 1 ||
    summaryWords >= 5;

  let overallScore = 0;
  if (!hasSubstantiveContent || !nameVal.isValid) {
    overallScore = 0;
  } else {
    overallScore = Math.min(100, Math.max(0, Number((weightedSum / applicableWeightSum).toFixed(1))));
  }

  // Detailed section breakdown with explainability
  const sectionScores: Record<string, SectionScoreDetail> = {
    contact: {
      section: "contact",
      label: "Contact Information",
      score: contactScore,
      weight: weights.contact,
      weightedScore: Math.round((weights.contact * contactScore) / applicableWeightSum),
      status: contactScore >= 80 ? "excellent" : contactScore >= 50 ? "good" : "needs_improvement",
      explanation: contactScore >= 80
        ? "Verified full name, direct phone, and professional email are complete and reachable."
        : contactScore > 0
          ? "Basic contact info present, but missing direct phone, email, or professional links."
          : "Candidate cannot be reached: requires a verified real name and at least one direct contact method (email or phone).",
    },
    projects: {
      section: "projects",
      label: "Technical Projects",
      score: projectsScore,
      weight: weights.projects,
      weightedScore: Math.round((weights.projects * projectsScore) / applicableWeightSum),
      status: projectsScore >= 80 ? "excellent" : projectsScore >= 60 ? "good" : "needs_improvement",
      explanation: classification.type === "fresher"
        ? "Your hands-on projects showing practical tools, technologies used, and real outcomes."
        : "Practical engineering projects demonstrating hands-on problem solving and technical initiative.",
    },
    skills: {
      section: "skills",
      label: "Skills & Technical Stack",
      score: skillsScore,
      weight: weights.skills,
      weightedScore: Math.round((weights.skills * skillsScore) / applicableWeightSum),
      status: skillsScore >= 80 ? "excellent" : skillsScore >= 60 ? "good" : "needs_improvement",
      explanation: recognizedSkillsCount > 0
        ? `Industry-recognized skills (${demonstratedCount}/${recognizedSkillsCount} backed up by your projects or experience).`
        : "Industry-recognized programming languages, frameworks, databases, and developer tools.",
    },
    experience: {
      section: "experience",
      label: "Professional Experience",
      score: experienceScore,
      weight: weights.experience,
      weightedScore: weights.experience > 0 ? Math.round((weights.experience * experienceScore) / applicableWeightSum) : 0,
      status: classification.type === "fresher"
        ? "not_applicable"
        : experienceScore >= 80 ? "excellent" : experienceScore >= 60 ? "good" : "needs_improvement",
      explanation: classification.type === "fresher"
        ? "Work history is optional for students and fresh graduates (projects count instead)."
        : "Work history, job titles, and measurable accomplishments using strong action verbs.",
    },
    education: {
      section: "education",
      label: "Education Credentials",
      score: educationScore,
      weight: weights.education,
      weightedScore: Math.round((weights.education * educationScore) / applicableWeightSum),
      status: educationScore >= 80 ? "excellent" : educationScore >= 60 ? "good" : "needs_improvement",
      explanation: "Degree, college or university name, major, and graduation year.",
    },
    summary: {
      section: "summary",
      label: "Professional Summary",
      score: summaryScore,
      weight: weights.summary,
      weightedScore: Math.round((weights.summary * summaryScore) / applicableWeightSum),
      status: summaryScore >= 80 ? "excellent" : summaryScore >= 60 ? "good" : "needs_improvement",
      explanation: "A short 2-3 sentence overview highlighting your core strengths and career focus.",
    },
  };

  const isHighestScore = overallScore >= 95;
  const scoreGap = Math.max(0, 100 - overallScore);

  const verdict = isHighestScore
    ? `Outstanding! Your resume achieves the highest ATS score tier (${overallScore}/100) under the ${classification.label} profile. It features verified skills evidence, structured projects, and optimal ATS extractability.`
    : `Your resume scored ${overallScore}/100 under the ${classification.label} dynamic profile and does not hit the highest ATS score yet (${scoreGap} point gap to 100). Address the prioritized items below to reach the top 95%+ ATS tier.`;

  const whatToAdd: WhatToAddReport = {
    isHighestScore,
    currentScore: overallScore,
    highestPossibleScore: 100,
    scoreGap,
    verdict,
    itemsToAdd,
  };

  return {
    overallScore,
    contactScore,
    sectionCompletenessScore,
    experienceQualityScore,
    skillsScore,
    projectsScore,
    educationScore,
    keywordScore,
    formattingScore,
    readabilityScore,
    isHighestScore,
    scoreGap,
    verdict,
    whatToAdd,
    issues,
    skillProfile,
    candidateClassification: classification,
    dynamicWeights: weights,
    sectionScores,
    projectScores,
    checklist,
  };
}