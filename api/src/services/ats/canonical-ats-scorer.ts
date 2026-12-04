import { CanonicalResume } from "@/services/resume/canonical-resume";
import {
  AtsSectionWeights,
  calculateNormalizedWeights,
  CandidateType,
} from "./scoring-constants";

export type SectionState = "not_applicable" | "missing" | "present_weak" | "present_strong";
export type FrontendSectionStatus = "excellent" | "good" | "needs_improvement" | "not_applicable";

export interface CanonicalSectionScore {
  section: string;
  label: string;
  score: number;
  weight: number;
  weightedScore: number;
  state: SectionState;
  status: FrontendSectionStatus;
  explanation: string;
  evidence: string[];
}

export interface CandidateClassificationResult {
  type: "fresher" | "entry-level" | "experienced";
  label: string;
  confidence: "high" | "medium" | "low";
  explanation: string;
  internshipCount: number;
  professionalExperienceCount: number;
  totalExperienceMonths: number;
  hasDegreeOrGraduation: boolean;
}

export interface AtsAnalysisResult {
  overallScore: number;
  candidateClassification: CandidateClassificationResult;
  dynamicWeights: AtsSectionWeights;
  normalizedWeights: AtsSectionWeights;
  sectionScores: Record<string, CanonicalSectionScore>;
  isHighestScore: boolean;
  scoreGap: number;
  verdict: string;
  issues: Array<{
    severity: "critical" | "important" | "suggestion";
    code: string;
    title: string;
    description: string;
    recommendation: string;
    section: string;
  }>;
  whatToAdd: {
    isHighestScore: boolean;
    currentScore: number;
    highestPossibleScore: number;
    scoreGap: number;
    verdict: string;
    itemsToAdd: Array<{
      section: string;
      priority: "critical" | "high" | "medium" | "CRITICAL" | "HIGH" | "MEDIUM";
      title: string;
      description: string;
      reason?: string;
      suggestedItems?: string[];
      suggestions?: string[];
      example?: string;
      actionType?: string;
    }>;
  };
  projectScores: Array<{
    name: string;
    score: number;
    feedback: string[];
    complexity: string;
  }>;
  checklist: Array<{
    id: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
    title: string;
    description: string;
    section: string;
    actionType: string;
    status: "pending" | "applied" | "ignored";
  }>;
}

function getVal(obj: unknown, field: string): string {
  if (!obj || typeof obj !== "object") return "";
  const direct = (obj as Record<string, unknown>)[field];
  if (typeof direct === "string") return direct.trim();
  if (typeof direct === "object" && direct !== null && "value" in direct) {
    const v = (direct as { value?: unknown }).value;
    return typeof v === "string" ? v.trim() : "";
  }
  return "";
}

export function classifyCandidate(canonical: CanonicalResume): CandidateClassificationResult {
  const profExp = canonical.professional_experience || (canonical as Record<string, unknown>).workExperience as unknown[] || [];
  const internships = canonical.internship_experience || (canonical as Record<string, unknown>).internships as unknown[] || [];
  const education = canonical.education || [];

  const profCount = profExp.length;
  const internCount = internships.length;
  const hasDegree = education.length > 0;

  // CRITICAL RULE: If the candidate has ANY professional experience records,
  // even if they mention being a fresher or are recent graduates, they MUST be treated as experienced
  // so their professional employment is scored and weighted (not marked N/A 0).
  if (profCount > 0) {
    return {
      type: "experienced",
      label: "Experienced Professional",
      confidence: "high",
      explanation: `Candidate has ${profCount} professional employment record(s). Evaluated as experienced professional with corporate experience scoring.`,
      internshipCount: internCount,
      professionalExperienceCount: profCount,
      totalExperienceMonths: Math.max(profCount * 12, 12),
      hasDegreeOrGraduation: hasDegree,
    };
  }

  // Only if profCount === 0:
  return {
    type: "fresher",
    label: "Fresher Profile",
    confidence: "high",
    explanation: internCount > 0
      ? `Fresher with ${internCount} internship engagement(s) and academic projects. Evaluated on project depth, skills, and coursework rather than corporate employment.`
      : "Fresher / New Graduate with academic focus and personal projects.",
    internshipCount: internCount,
    professionalExperienceCount: 0,
    totalExperienceMonths: 0,
    hasDegreeOrGraduation: hasDegree,
  };
}

/**
 * Legacy test fixture scorer. Product ATS scores use scoreConfirmedResume.
 * This function is not exported from the ATS package entry and must not be called by a route.
 */
export function scoreCanonicalResume(canonical: CanonicalResume): AtsAnalysisResult {
  const classification = classifyCandidate(canonical);
  const experiences =
    canonical.professional_experience ||
    ((canonical as Record<string, unknown>).workExperience as Array<{
      job_title?: string;
      role?: string;
      company?: string;
      measurable_results?: string[];
    }>) ||
    [];

  // If candidate has professional experience or classification is experienced, ALWAYS treat as experienced!
  const candidateType: CandidateType =
    (classification.type === "experienced" || experiences.length > 0)
      ? "experienced"
      : classification.type === "entry-level"
      ? "entry_level"
      : "fresher";

  const issues: AtsAnalysisResult["issues"] = [];
  const itemsToAdd: AtsAnalysisResult["whatToAdd"]["itemsToAdd"] = [];
  const checklist: AtsAnalysisResult["checklist"] = [];

  // ==========================================
  // 1. Contact Information
  // ==========================================
  const contact = canonical.contact_information || (canonical as Record<string, unknown>).personal as Record<string, unknown> || {};
  const name = getVal(contact, "full_name") || getVal(contact, "fullName") || getVal(contact, "name");
  const email = getVal(contact, "email");
  const phone = getVal(contact, "phone");
  const linkedin = getVal(contact, "linkedin");
  const github = getVal(contact, "github");
  const portfolio = getVal(contact, "portfolio") || getVal(contact, "website");

  const hasName = Boolean(name && name.trim().length > 1);
  const hasEmail = Boolean(email && email.includes("@"));
  const hasPhone = Boolean(phone && phone.replace(/\D/g, "").length >= 7);
  const hasLinkedIn = Boolean(linkedin && linkedin.trim().length > 3);
  const hasGithub = Boolean(github && github.trim().length > 3);
  const hasPortfolio = Boolean(portfolio && portfolio.trim().length > 3);
  const hasLinks = hasLinkedIn || hasGithub || hasPortfolio;

  let contactScore = 0;
  let contactState: SectionState = "missing";
  const contactEvidence: string[] = [];

  if (hasName) contactEvidence.push(`Name: ${name}`);
  if (hasEmail) contactEvidence.push(`Email: ${email}`);
  if (hasPhone) contactEvidence.push(`Phone: ${phone}`);
  if (hasLinkedIn) contactEvidence.push(`LinkedIn: ${linkedin}`);
  if (hasGithub) contactEvidence.push(`GitHub: ${github}`);
  if (hasPortfolio) contactEvidence.push(`Portfolio: ${portfolio}`);

  if (hasName && hasEmail && hasPhone) {
    contactScore = hasLinks ? 100 : 85;
    contactState = "present_strong";
  } else if (hasEmail && hasPhone) {
    contactScore = hasLinks ? 80 : 75;
    contactState = "present_weak";
    issues.push({
      severity: "important",
      code: "missing_name",
      title: "Add your full name",
      description: "Recruiters and ATS systems require your full name at the top of the resume.",
      recommendation: "Ensure your full name is prominently displayed at the top of the header.",
      section: "contact",
    });
  } else if (hasName && (hasEmail || hasPhone)) {
    contactScore = hasLinks ? 70 : 65;
    contactState = "present_weak";
    if (!hasEmail) {
      issues.push({
        severity: "important",
        code: "missing_email",
        title: "Add direct email address",
        description: "Direct recruiters need an email address for outreach and automated scheduling.",
        recommendation: "Add a professional email address.",
        section: "contact",
      });
    }
    if (!hasPhone) {
      issues.push({
        severity: "important",
        code: "missing_phone",
        title: "Add direct phone number",
        description: "Direct recruiters need a phone number for phone screening calls.",
        recommendation: "Add a direct phone number with country code.",
        section: "contact",
      });
    }
  } else if (hasEmail || hasPhone) {
    contactScore = hasLinks ? 50 : 45;
    contactState = "present_weak";
    issues.push({
      severity: "critical",
      code: "missing_name",
      title: "Add full name",
      description: "Recruiters need your full name at the top of the resume.",
      recommendation: "Include your full name at the top of your resume.",
      section: "contact",
    });
    if (!hasEmail) {
      issues.push({
        severity: "important",
        code: "missing_email",
        title: "Add direct email address",
        description: "Direct recruiters need an email address for outreach and automated scheduling.",
        recommendation: "Add a professional email address.",
        section: "contact",
      });
    }
    if (!hasPhone) {
      issues.push({
        severity: "important",
        code: "missing_phone",
        title: "Add direct phone number",
        description: "Direct recruiters need a phone number for phone screening calls.",
        recommendation: "Add a direct phone number with country code.",
        section: "contact",
      });
    }
  } else if (hasName) {
    contactScore = 30;
    contactState = "present_weak";
    issues.push({
      severity: "critical",
      code: "missing_contact",
      title: "Missing contact methods",
      description: "Recruiters cannot contact you without valid email and phone.",
      recommendation: "Add your email address and phone number.",
      section: "contact",
    });
    issues.push({
      severity: "important",
      code: "missing_email",
      title: "Add direct email address",
      description: "Direct recruiters need an email address for outreach and automated scheduling.",
      recommendation: "Add a professional email address.",
      section: "contact",
    });
    issues.push({
      severity: "important",
      code: "missing_phone",
      title: "Add direct phone number",
      description: "Direct recruiters need a phone number for phone screening calls.",
      recommendation: "Add a direct phone number with country code.",
      section: "contact",
    });
  } else {
    contactScore = 0;
    contactState = "missing";
    issues.push({
      severity: "critical",
      code: "missing_contact",
      title: "Missing contact information",
      description: "Recruiters cannot contact you without your name, email, and phone.",
      recommendation: "Provide your full name, email address, and phone number.",
      section: "contact",
    });
    issues.push({
      severity: "important",
      code: "missing_email",
      title: "Add direct email address",
      description: "Direct recruiters need an email address for outreach and automated scheduling.",
      recommendation: "Add a professional email address.",
      section: "contact",
    });
    issues.push({
      severity: "important",
      code: "missing_phone",
      title: "Add direct phone number",
      description: "Direct recruiters need a phone number for phone screening calls.",
      recommendation: "Add a direct phone number with country code.",
      section: "contact",
    });
  }

  if (!hasLinks) {
    itemsToAdd.push({
      section: "contact",
      priority: "HIGH",
      title: "Add LinkedIn Profile & GitHub/Portfolio Links",
      description: "Recruiters and automated ATS screeners look for verified profile links to evaluate code and credentials.",
      reason: "Profile links increase candidate outreach by 71% in automated ATS workflows.",
      actionType: "FIX_CONTACT",
      suggestedItems: ["LinkedIn Profile URL", "GitHub or Portfolio URL"],
    });
  }
  if (!hasEmail || !hasPhone) {
    itemsToAdd.push({
      section: "contact",
      priority: "CRITICAL",
      title: "Provide Direct Phone & Email",
      description: "Recruiters cannot schedule screenings without verified direct communication channels.",
      reason: "ATS software immediately flags profiles without verified email and telephone as uncontactable.",
      actionType: "FIX_CONTACT",
    });
  }

  // ==========================================
  // 2. Professional Summary
  // ==========================================
  const summary = canonical.professional_summary;
  const summaryText =
    (typeof (canonical as any).summary === "string" && (canonical as any).summary.trim()) ||
    summary?.raw_text?.trim() ||
    (typeof (canonical as any).professionalSummary === "string" && (canonical as any).professionalSummary.trim()) ||
    "";
  let summaryScore = 0;
  let summaryState: SectionState = "missing";
  const summaryEvidence: string[] = [];

  if (summaryText.length > 40) {
    const hasTech = (summary?.technical_skills_mentioned || []).length > 0 || /\b(react|node|python|java|sql|aws|docker|typescript|next\.js|django|fastapi|devops|cloud|sdlc|api)\b/i.test(summaryText);
    const isSpecific = summary?.specificity === "high" || summary?.specificity === "medium" || summaryText.length >= 75;
    summaryScore = hasTech && isSpecific ? 95 : 85;
    summaryState = "present_strong";
    summaryEvidence.push(summaryText.slice(0, 160) + (summaryText.length > 160 ? "..." : ""));
  } else if (summaryText.length > 0) {
    summaryScore = 55;
    summaryState = "present_weak";
    summaryEvidence.push(summaryText);
    issues.push({
      severity: "suggestion",
      code: "brief_summary",
      title: "Expand professional summary",
      description: "A 2-3 sentence summary primes ATS algorithms with your core specialization.",
      recommendation: "State your target role, top 3 technical proficiencies, and career direction.",
      section: "summary",
    });
  } else {
    summaryScore = 0;
    summaryState = "missing";
    issues.push({
      severity: "important",
      code: "missing_summary",
      title: "Add a professional summary",
      description: "Summaries position your candidate profile clearly before recruiters scan projects.",
      recommendation: "Add a concise summary highlighting your primary tech stack and focus area.",
      section: "summary",
    });
  }

  if (summaryScore < 95) {
    itemsToAdd.push({
      section: "summary",
      priority: summaryScore === 0 ? "CRITICAL" : "HIGH",
      title: "Add a High-Impact Professional Summary",
      description: "Craft a 2-3 sentence summary defining target role, years of experience/level, and top 3 core technical strengths.",
      reason: "The professional summary primes the ATS keyword parser and sets recruiter context.",
      actionType: "IMPROVE_SUMMARY",
      example: "Dedicated Full-Stack Software Engineer specializing in React, Node.js, and cloud architectures with a proven track record in high-scale systems.",
    });
  }

  // ==========================================
  // 3. Skills & Technical Skills
  // ==========================================
  const skillsList = canonical.skills?.normalized || [];
  const skillsEvidence = canonical.skills?.evidence || [];
  const backedByEvidence = skillsEvidence.filter(
    (s) => s.evidence_level !== "listed_only"
  ).length;

  let skillsScore = 0;
  let skillsState: SectionState = "missing";
  const skillEvidenceStrings: string[] = [];

  if (skillsList.length >= 8) {
    const evidenceRatio = skillsList.length > 0 ? backedByEvidence / skillsList.length : 0;
    skillsScore = evidenceRatio >= 0.4 ? 95 : 82;
    skillsState = "present_strong";
    skillEvidenceStrings.push(`${skillsList.length} skills recognized (${backedByEvidence} backed by projects/experience)`);
  } else if (skillsList.length >= 3) {
    skillsScore = 65;
    skillsState = "present_weak";
    skillEvidenceStrings.push(`${skillsList.length} skills listed`);
    issues.push({
      severity: "important",
      code: "limited_skills",
      title: "List more core technical skills",
      description: "Resumes with 8+ categorized technical skills achieve significantly higher ATS match rates.",
      recommendation: "Add languages, frameworks, databases, and developer tools you have used.",
      section: "skills",
    });
  } else {
    skillsScore = 0;
    skillsState = "missing";
    issues.push({
      severity: "critical",
      code: "missing_skills",
      title: "Missing technical skills",
      description: "No recognized skills were found in your resume.",
      recommendation: "Create a dedicated Technical Skills section with categorized tools.",
      section: "skills",
    });
  }

  if (skillsScore < 95) {
    itemsToAdd.push({
      section: "skills",
      priority: skillsScore < 60 ? "CRITICAL" : "HIGH",
      title: "Enrich Categorized Technical Keywords",
      description: "Add 8-12+ modern technical skills organized into Languages, Frameworks, Databases, and Developer Tools.",
      reason: "ATS keyword filters scan for exact technology matches listed in job requisitions.",
      actionType: "ADD_SKILLS",
      suggestedItems: ["TypeScript", "Docker", "PostgreSQL", "AWS / Cloud", "REST APIs", "CI/CD", "Redis"],
    });
  }

  // ==========================================
  // 4. Education (CRITICAL BUG FIX)
  // ==========================================
  const education = canonical.education || [];
  let educationScore = 0;
  let educationState: SectionState = "missing";
  const educationEvidence: string[] = [];

  if (education.length > 0) {
    const hasDegree = education.some((e) => Boolean((e.degree || (e as Record<string, unknown>).degreeTitle)?.toString().trim()));
    const hasInstitution = education.some((e) => Boolean((e.institution || (e as Record<string, unknown>).school || (e as Record<string, unknown>).university)?.toString().trim() && e.institution !== "Institution"));
    const hasGradYear = education.some((e) => Boolean(e.graduation_year || (e as Record<string, unknown>).graduationYear || e.end_date || (e as Record<string, unknown>).year));
    const hasField = education.some((e) => Boolean((e.field_of_study || (e as Record<string, unknown>).fieldOfStudy)?.toString().trim()));

    education.forEach((e) => {
      const rec = e as Record<string, unknown>;
      const deg = String(e.degree || rec.degreeTitle || "").trim();
      const field = String(e.field_of_study || rec.fieldOfStudy || "").trim();
      const inst = String(e.institution || rec.school || rec.university || "").trim();
      const yr = String(e.graduation_year || rec.graduationYear || e.end_date || rec.year || "").trim();
      const degreeLine = deg && field ? `${deg} in ${field}` : deg || field;
      const evidenceLine = [degreeLine, inst ? `at ${inst}` : "", yr ? `(${yr})` : ""].filter(Boolean).join(" ");
      if (evidenceLine) educationEvidence.push(evidenceLine);
    });

    // Degree + Institution is STRONG education evidence, even without CGPA or coursework
    if (hasDegree && hasInstitution) {
      if (hasField && hasGradYear) {
        educationScore = 100;
        educationState = "present_strong";
      } else if (hasField || hasGradYear) {
        educationScore = 95;
        educationState = "present_strong";
      } else {
        educationScore = 90;
        educationState = "present_strong";
      }
    } else if (hasDegree || hasInstitution) {
      educationScore = 60;
      educationState = "present_weak";
      issues.push({
        severity: "important",
        code: "incomplete_education",
        title: "Complete education details",
        description: "Include both degree title and college/university name.",
        recommendation: "Ensure degree title, university name, and graduation year are present.",
        section: "education",
      });
    }
  } else {
    educationScore = 0;
    educationState = "missing";
    issues.push({
      severity: "critical",
      code: "missing_education",
      title: "Missing education credentials",
      description: "ATS screening filters resumes without recognized degree or university details.",
      recommendation: "Add your degree, university name, and graduation year.",
      section: "education",
    });
  }

  if (educationScore < 95) {
    itemsToAdd.push({
      section: "education",
      priority: educationScore === 0 ? "CRITICAL" : "HIGH",
      title: "Complete Academic Credentials",
      description: "Ensure degree title, university name, graduation year, and GPA/coursework are clearly displayed.",
      reason: "ATS filters check degree requirements for role qualifications.",
      actionType: "ADD_EDUCATION",
    });
  }

  // ==========================================
  // 5. Projects
  // ==========================================
  const projects = canonical.projects || [];
  let projectsScore = 0;
  let projectsState: SectionState = "missing";
  const projectEvidence: string[] = [];
  const projectScores: AtsAnalysisResult["projectScores"] = [];

  if (projects.length >= 2) {
    let strongProjects = 0;
    projects.forEach((p) => {
      const techCount = p.technologies?.length || 0;
      const isComplex = ["intermediate", "advanced", "complex_end_to_end"].includes(p.complexity);
      const score = isComplex && techCount >= 3 ? 92 : techCount >= 1 ? 75 : 60;
      if (score >= 80) strongProjects++;

      projectScores.push({
        name: p.name,
        score,
        complexity: p.complexity,
        feedback: [
          `Complexity: ${p.complexity}`,
          `Tech stack: ${p.technologies?.join(", ") || "None specified"}`,
          p.measurable_impact ? `Impact: ${p.measurable_impact}` : "Consider adding measurable metrics or outcomes.",
        ],
      });
      projectEvidence.push(`${p.name} (${p.complexity}, ${techCount} tech)`);
    });

    projectsScore = strongProjects >= 2 ? 95 : 80;
    projectsState = "present_strong";
  } else if (projects.length === 1) {
    projectsScore = 65;
    projectsState = "present_weak";
    const p = projects[0];
    projectScores.push({
      name: p.name,
      score: 65,
      complexity: p.complexity,
      feedback: ["Add a second technical project to demonstrate broader stack versatility."],
    });
    projectEvidence.push(`${p.name} (single project)`);
    issues.push({
      severity: "important",
      code: "few_projects",
      title: "Add at least 2 technical projects",
      description: "Recruiters evaluate technical breadth across at least 2 distinct implementations.",
      recommendation: "Add another project showcasing full-stack integration or database architecture.",
      section: "projects",
    });
  } else {
    projectsScore = 0;
    projectsState = "missing";
    issues.push({
      severity: classification.type === "fresher" ? "critical" : "important",
      code: "missing_projects",
      title: "Missing technical projects",
      description: "Projects are the primary proof of engineering capability for developers.",
      recommendation: "Add 2+ substantial projects with tech stack, architecture, and live links.",
      section: "projects",
    });
  }

  if (projectsScore < 95) {
    if (projects.length < 2) {
      itemsToAdd.push({
        section: "projects",
        priority: candidateType === "fresher" ? "CRITICAL" : "HIGH",
        title: "Add At Least 2 In-Depth Projects",
        description: "Detail architecture, technologies used, problems solved, and measurable impact for at least 2 complete projects.",
        reason: "Projects are the primary proof of hands-on technical competency.",
        actionType: "ADD_PROJECT",
      });
    } else {
      itemsToAdd.push({
        section: "projects",
        priority: "HIGH",
        title: "Add Quantifiable Metrics to Project Outcomes",
        description: "Quantify results (e.g. latency reduced by 35%, supporting 10k+ requests/day, 99.9% uptime).",
        reason: "ATS algorithms and engineering managers heavily favor quantifiable achievements over generic duty lists.",
        actionType: "ADD_METRICS",
        example: "Engineered real-time analytics pipeline reducing database query latency by 45% across 50k+ daily events.",
      });
    }
  }

  // ==========================================
  // 6. Internship Experience
  // ==========================================
  const internships =
    canonical.internship_experience ||
    ((canonical as Record<string, unknown>).internships as Array<{
      role?: string;
      company?: string;
      responsibilities?: string[];
      skills?: string[];
      highlights?: string[];
    }>) ||
    [];
  let internshipScore = 0;
  let internshipState: SectionState = "missing";
  const internshipEvidence: string[] = [];

  if (internships.length > 0) {
    const hasDetailed = internships.some(
      (i) =>
        (i.responsibilities?.length || 0) > 0 ||
        (i.skills?.length || 0) > 0 ||
        ((i as { highlights?: string[] }).highlights?.length || 0) > 0
    );
    internshipScore = hasDetailed ? 95 : 75;
    internshipState = "present_strong";
    internships.forEach((i) => {
      const role = (i.role || "").trim();
      const company = (i.company || "").trim();
      const internshipLine = role && company ? `${role} at ${company}` : role || company;
      if (internshipLine) internshipEvidence.push(internshipLine);
    });
  } else if (candidateType === "experienced") {
    // EXPERIENCED: Internships are strictly N/A. Experienced candidates are evaluated on professional work experience.
    internshipScore = 0;
    internshipState = "not_applicable";
  } else {
    // FRESHER without internships
    internshipScore = 40;
    internshipState = "missing";
    itemsToAdd.push({
      section: "internship",
      priority: "MEDIUM",
      title: "Add Internship or Practical Industry Training",
      description: "Include any internships, open-source fellowships, or practical training programs.",
      reason: "Practical industry exposure distinguishes top fresher candidates in ATS ranking.",
      actionType: "ADD_INTERNSHIP",
    });
  }

  // ==========================================
  // 7. Professional Experience
  // ==========================================
  let experienceScore = 0;
  let experienceState: SectionState = "missing";
  const experienceEvidence: string[] = [];

  if (experiences.length > 0) {
    const hasAchievements = experiences.some(
      (e) => (e.measurable_results?.length || 0) > 0
    );
    experienceScore = hasAchievements ? 95 : 85;
    experienceState = "present_strong";
    experiences.forEach((e) => {
      const exp = e as Record<string, unknown>;
      const title = String(exp.job_title || exp.role || "").trim();
      const company = String(exp.company || "").trim();
      const experienceLine = title && company ? `${title} at ${company}` : title || company;
      if (experienceLine) experienceEvidence.push(experienceLine);
    });
    if (!hasAchievements) {
      itemsToAdd.push({
        section: "experience",
        priority: "HIGH",
        title: "Add Measurable Metrics to Experience Bullets",
        description: "Include quantifiable business outcomes (percentages, efficiency, latency, scale) in job bullets.",
        reason: "Recruiters and ATS rate candidate accomplishments significantly higher with empirical metrics.",
        actionType: "ADD_METRICS",
        example: "Optimized microservices architecture, boosting transaction throughput by 32% under peak load.",
      });
    }
  } else if (candidateType === "fresher") {
    // FRESHER: Professional experience is strictly N/A ONLY when there are no corporate records
    experienceScore = 0;
    experienceState = "not_applicable";
  } else {
    experienceScore = 0;
    experienceState = "missing";
    issues.push({
      severity: "critical",
      code: "missing_work_experience",
      title: "Missing professional work experience",
      description: "Experienced candidate profiles require verifiable employment records.",
      recommendation: "List your employment history with job titles, dates, and achievements.",
      section: "experience",
    });
    itemsToAdd.push({
      section: "experience",
      priority: "CRITICAL",
      title: "Add Verifiable Professional Experience",
      description: "Include employer, job title, start/end dates, and 3-4 bullet points following the Google XYZ formula.",
      reason: "For experienced roles, employment history carries the highest ATS weighting.",
      actionType: "EXPAND_BULLETS",
    });
  }

  // ==========================================
  // 8. Certifications
  // ==========================================
  const certs = canonical.certifications || [];
  let certificationsScore = 0;
  let certState: SectionState = "missing";
  const certEvidence: string[] = [];

  if (certs.length > 0) {
    certificationsScore = 90;
    certState = "present_strong";
    certs.forEach((c) => {
      const name = (c.name || "").trim();
      const issuer = (c.issuer || "").trim();
      if (!name && !issuer) return;
      certEvidence.push(issuer && name ? `${name} (${issuer})` : name || issuer);
    });
  } else {
    certificationsScore = 50; // Missing optional cert is no heavy penalty
    certState = "missing";
    itemsToAdd.push({
      section: "certifications",
      priority: "MEDIUM",
      title: "Add Industry Certifications & Credentials",
      description: "Add recognized industry credentials (AWS, Azure, GCP, Meta, Coursera, HackerRank, etc.).",
      reason: "Validates technical proficiency and commitment to continuous learning.",
      actionType: "ADD_CERTIFICATION",
    });
  }

  // ==========================================
  // 9. Achievements / Awards
  // ==========================================
  const achs = canonical.achievements || [];
  let achievementsScore = 0;
  let achState: SectionState = "missing";
  const achEvidence: string[] = [];

  if (achs.length > 0) {
    achievementsScore = 90;
    achState = "present_strong";
    achs.forEach((a) => {
      const title = (a.title || "").trim();
      if (title) achEvidence.push(title);
    });
  } else {
    achievementsScore = 50; // Missing optional achievement is no heavy penalty
    achState = "missing";
  }

  // ==========================================
  // Dynamic Weighting & Re-normalization
  // ==========================================
  const excludedSections: (keyof AtsSectionWeights)[] = [];
  if (candidateType === "fresher") {
    excludedSections.push("experience");
  }
  if (candidateType === "experienced" || experiences.length > 0) {
    excludedSections.push("internship");
  }

  const { normalized: weights } = calculateNormalizedWeights(candidateType, excludedSections);

  // Compute total normalized weighted sum
  const weightedSum =
    (contactScore * weights.contact) / 100 +
    (summaryScore * weights.summary) / 100 +
    (skillsScore * weights.skills) / 100 +
    (educationScore * weights.education) / 100 +
    (internshipScore * weights.internship) / 100 +
    (projectsScore * weights.projects) / 100 +
    (experienceScore * weights.experience) / 100 +
    (certificationsScore * weights.certifications) / 100 +
    (achievementsScore * weights.achievements) / 100;

  const overallScore = Math.min(100, Math.max(0, Number(weightedSum.toFixed(1))));

  function toFrontendStatus(score: number, state: SectionState): FrontendSectionStatus {
    if (state === "not_applicable") return "not_applicable";
    if (score >= 80) return "excellent";
    if (score >= 60) return "good";
    return "needs_improvement";
  }

  const sectionScores: Record<string, CanonicalSectionScore> = {
    contact: {
      section: "contact",
      label: "Contact Information",
      score: contactScore,
      weight: weights.contact,
      weightedScore: Number(((contactScore * weights.contact) / 100).toFixed(1)),
      state: contactState,
      status: toFrontendStatus(contactScore, contactState),
      explanation: contactScore >= 80
        ? "Full name, professional email, phone number, and links are complete."
        : !hasName
        ? "Candidate full name could not be detected in the header."
        : !hasEmail && !hasPhone
        ? "Missing both phone and email contact details."
        : !hasEmail
        ? "Missing direct email address."
        : !hasPhone
        ? "Missing direct phone number."
        : "Contact details are incomplete.",
      evidence: contactEvidence,
    },
    summary: {
      section: "summary",
      label: "Professional Summary",
      score: summaryScore,
      weight: weights.summary,
      weightedScore: Number(((summaryScore * weights.summary) / 100).toFixed(1)),
      state: summaryState,
      status: toFrontendStatus(summaryScore, summaryState),
      explanation: summaryScore >= 80
        ? "Concise, specific summary with core technical competencies and target role."
        : summaryScore > 0
        ? "Summary is brief or generic. Highlight technical specializations."
        : "No professional summary detected.",
      evidence: summaryEvidence,
    },
    skills: {
      section: "skills",
      label: "Skills & Technical Stack",
      score: skillsScore,
      weight: weights.skills,
      weightedScore: Number(((skillsScore * weights.skills) / 100).toFixed(1)),
      state: skillsState,
      status: toFrontendStatus(skillsScore, skillsState),
      explanation: skillsScore >= 80
        ? `${skillsList.length} categorized skills with ${backedByEvidence} backed by project/internship evidence.`
        : "Add more categorized languages, frameworks, and developer tools.",
      evidence: skillEvidenceStrings,
    },
    education: {
      section: "education",
      label: "Education Credentials",
      score: educationScore,
      weight: weights.education,
      weightedScore: Number(((educationScore * weights.education) / 100).toFixed(1)),
      state: educationState,
      status: toFrontendStatus(educationScore, educationState),
      explanation: educationScore >= 80
        ? "Strong academic credentials with verified degree and institution name."
        : "Incomplete degree or college/university information.",
      evidence: educationEvidence,
    },
    projects: {
      section: "projects",
      label: "Technical Projects",
      score: projectsScore,
      weight: weights.projects,
      weightedScore: Number(((projectsScore * weights.projects) / 100).toFixed(1)),
      state: projectsState,
      status: toFrontendStatus(projectsScore, projectsState),
      explanation: projectsScore >= 80
        ? `${projects.length} technical projects with architecture and tooling evidence.`
        : "Add 2+ substantial projects showing practical engineering problem solving.",
      evidence: projectEvidence,
    },
    internship: {
      section: "internship",
      label: "Internship Experience",
      score: internshipScore,
      weight: weights.internship,
      weightedScore: Number(((internshipScore * weights.internship) / 100).toFixed(1)),
      state: internshipState,
      status: toFrontendStatus(internshipScore, internshipState),
      explanation: internships.length > 0
        ? `${internships.length} internship experience(s) listed.`
        : candidateType === "experienced"
        ? "Not applicable for experienced candidates (evaluated on professional work experience)."
        : "Internships provide practical experience evidence for early career candidates.",
      evidence: internshipEvidence,
    },
    experience: {
      section: "experience",
      label: "Professional Experience",
      score: experienceScore,
      weight: weights.experience,
      weightedScore: Number(((experienceScore * weights.experience) / 100).toFixed(1)),
      state: experienceState,
      status: toFrontendStatus(experienceScore, experienceState),
      explanation: experiences.length > 0
        ? `${experiences.length} professional employment record(s).`
        : candidateType === "fresher"
        ? "Not required for fresh graduates (projects and internships count instead)."
        : "Missing professional corporate employment records.",
      evidence: experienceEvidence,
    },
    certifications: {
      section: "certifications",
      label: "Certifications",
      score: certificationsScore,
      weight: weights.certifications,
      weightedScore: Number(((certificationsScore * weights.certifications) / 100).toFixed(1)),
      state: certState,
      status: toFrontendStatus(certificationsScore, certState),
      explanation: certs.length > 0
        ? `${certs.length} verified certification(s) listed.`
        : "Optional credentialing section.",
      evidence: certEvidence,
    },
    achievements: {
      section: "achievements",
      label: "Achievements & Awards",
      score: achievementsScore,
      weight: weights.achievements,
      weightedScore: Number(((achievementsScore * weights.achievements) / 100).toFixed(1)),
      state: achState,
      status: toFrontendStatus(achievementsScore, achState),
      explanation: achs.length > 0
        ? `${achs.length} academic or professional achievement(s) recognized.`
        : "Optional honors or competition recognition.",
      evidence: achEvidence,
    },
  };

  // Provide backward-compatible / alternate section score aliases (non-enumerable so Object.values / JSON serialization do not duplicate)
  Object.defineProperty(sectionScores, "workExperience", { value: sectionScores.experience, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(sectionScores, "internships", { value: sectionScores.internship, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(sectionScores, "personal", { value: sectionScores.contact, enumerable: false, writable: true, configurable: true });

  const pageCount =
    canonical.parser_metadata?.page_count ||
    ((canonical as Record<string, unknown>).classification as { pageCount?: number } | undefined)?.pageCount ||
    1;
  if (candidateType === "fresher" && pageCount > 1) {
    issues.push({
      severity: "important",
      code: "fresher_multipage",
      title: "Fresher resume exceeds 1 page",
      description: "Recruiters and ATS screening favor concise 1-page resumes for entry-level candidates.",
      recommendation: "Condense your resume to a single high-impact page.",
      section: "structure",
    });
  }

  const isHighestScore = overallScore >= 95;
  const scoreGap = Math.max(0, Number((100 - overallScore).toFixed(1)));
  const verdict = isHighestScore
    ? `Highest Match! Your resume hits the top ATS score tier (${overallScore}%).`
    : `Your resume scored ${overallScore}/100 under the ${classification.label} dynamic profile. Follow the suggestions below to reach 100%.`;

  // Populate checklist with actionable tasks derived from issues and itemsToAdd
  const seenChecklist = new Set<string>();

  for (const issue of issues) {
    const key = `${issue.section}-${issue.code}`;
    if (!seenChecklist.has(key)) {
      seenChecklist.add(key);
      checklist.push({
        id: `check-${issue.code || Math.random().toString(36).slice(2, 8)}`,
        priority: issue.severity === "critical" ? "HIGH" : issue.severity === "important" ? "MEDIUM" : "LOW",
        title: issue.title,
        description: issue.recommendation || issue.description,
        section: issue.section,
        actionType: "edit_section",
        status: "pending",
      });
    }
  }

  for (const item of itemsToAdd) {
    const key = `add-${item.section}-${item.title}`;
    if (!seenChecklist.has(key)) {
      seenChecklist.add(key);
      checklist.push({
        id: `add-${item.section}-${Math.random().toString(36).slice(2, 8)}`,
        priority: item.priority === "critical" ? "HIGH" : item.priority === "high" ? "MEDIUM" : "LOW",
        title: item.title,
        description: item.description,
        section: item.section,
        actionType: item.actionType || "add_content",
        status: "pending",
      });
    }
  }

  console.log(
    `[ATS] candidateType=${candidateType} score=${overallScore} checklistItems=${checklist.length} normalizedWeights=${JSON.stringify(weights)}`
  );

  return {
    overallScore,
    candidateClassification: classification,
    dynamicWeights: weights,
    normalizedWeights: weights,
    sectionScores,
    isHighestScore,
    scoreGap,
    verdict,
    issues,
    whatToAdd: {
      isHighestScore,
      currentScore: overallScore,
      highestPossibleScore: 100,
      scoreGap,
      verdict,
      itemsToAdd,
    },
    projectScores,
    checklist,
  };
}
