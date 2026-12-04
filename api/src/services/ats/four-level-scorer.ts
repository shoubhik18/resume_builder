import { CanonicalEducation, CanonicalResume } from "@/services/resume/canonical-resume";
import { calculateProfessionalYears, isMeaningfulEmployment, scoringExperience } from "./experience-years";
import {
  AI_CHECK_SUFFIXES,
  BASE_WEIGHTS,
  CERTIFICATE_COUNT_TARGETS,
  CERTIFICATE_POINTS,
  CONTACT_POINTS,
  CUSTOM_BONUS,
  CUSTOM_POINTS,
  EDUCATION_POINTS,
  ENTRY_REMAINING_BASE,
  ENTRY_WORK_WEIGHT,
  ExperienceLevel,
  PROJECT_COUNT_TARGETS,
  PROJECT_POINTS,
  SECTION_KEYS,
  SKILL_CATEGORY_KEYS,
  SKILL_POINTS,
  SUMMARY_POINTS,
  SectionKey,
  WORK_POINTS,
  internshipPoints,
  levelPoints,
  skillCountFraction,
  skillCountFractionV2,
  workPoints,
} from "./four-level-spec";
import { env } from "@/config/env";
import { mapExtractedSkills } from "./skill-category-map";

function activeScoringVersion(): 1 | 2 {
  const raw = process.env.ATS_SCORING_VERSION?.trim();
  if (raw) return Number(raw) >= 2 ? 2 : 1;
  return env.atsScoringVersion;
}
import { bulletCount, hasDateToken, hasUrlOrDetail, isEmail, isMeaningfulText, isPhone, wordCount } from "./resume-text";

export interface QualitativeJudgment {
  id: string;
  pass: boolean;
  quote: string;
}

export interface QualitativeEvaluation {
  status: "available" | "unavailable";
  judgments: QualitativeJudgment[];
}

export interface ScoreCheck {
  id: string;
  section: SectionKey | "custom";
  points: number;
  earned: number;
  applicable: boolean;
}

export interface FourLevelScore {
  overallScore: number;
  level: ExperienceLevel;
  scoreStatus: "confirmed";
  aiEvaluation: "available" | "unavailable";
  redistributed: boolean;
  weights: Partial<Record<SectionKey, number>>;
  sectionScores: Record<string, { score: number; earned: number; applicable: number; weight: number; optional: boolean }>;
  customBonus: number;
  achievementsBonus: number;
  checks: ScoreCheck[];
  issues: Array<{
    code: string;
    title: string;
    severity: "suggestion";
    description: string;
    recommendation: string;
    section: string;
  }>;
  years: ReturnType<typeof calculateProfessionalYears>;
  scoringVersion?: number;
}

const CHECK_LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  linkedin: "LinkedIn",
  github: "GitHub",
  location: "Location",
  portfolio: "Portfolio",
  present: "Summary present",
  word_count: "Summary length of 30–80 words",
  target_role: "Target role",
  key_skills: "Two or more key skills",
  background: "Summary background",
  achievement: "Summary achievement",
  no_filler: "No filler phrases",
  recent_degree: "Recent degree",
  recent_college: "Recent college",
  recent_years: "Recent education years",
  recent_cgpa: "Recent CGPA",
  twelfth_institution: "12th or diploma institution",
  twelfth_years: "12th or diploma years",
  twelfth_cgpa: "12th or diploma CGPA",
  tenth_school: "10th school",
  tenth_years: "10th years",
  tenth_cgpa: "10th CGPA",
  count: "Count",
  tech_stack: "Tech stack",
  name_bullets: "Name and 2–4 bullets",
  action_verbs: "Action verbs",
  result: "Result or impact",
  results: "Numbers or results",
  link: "Link",
  duration: "Duration",
  dates: "Dates",
  title: "Job title",
  company: "Company",
  bullets: "3–5 bullets",
  technologies: "Technologies",
  leadership: "Leadership or ownership",
  issuer: "Issued by",
  date: "Date",
  heading: "Heading",
  item_text: "Item with text",
  item_detail: "Item-specific detail",
  programming_languages: "Programming languages",
  frameworks: "Frameworks & libraries",
  databases: "Databases",
  cloud: "Cloud & DevOps",
  tools: "Developer tools",
  core_concepts: "Core computer science concepts",
  testing: "Testing & QA",
  soft_skills: "Soft skills",
};

export function formatCheckRecommendation(checkId: string, section: string, defaultLabel: string): { title: string; description: string; recommendation: string } {
  const FRIENDLY_RECOMMENDATIONS: Record<string, { title: string; description: string; recommendation: string }> = {
    "contact.location": {
      title: "Add Location",
      description: "Location is missing from your contact details.",
      recommendation: "Add your current location (City, State / Country) in contact details to improve geographic matching.",
    },
    "contact.email": {
      title: "Add Contact Email",
      description: "Email address is missing or invalid.",
      recommendation: "Include a professional email address so recruiters and hiring teams can reach you.",
    },
    "contact.phone": {
      title: "Add Phone Number",
      description: "Contact phone number is missing.",
      recommendation: "Provide a valid phone number with area/country code in your header.",
    },
    "contact.linkedin": {
      title: "Add LinkedIn Profile",
      description: "LinkedIn profile URL is not listed.",
      recommendation: "Include your LinkedIn profile URL to boost your professional credibility.",
    },
    "contact.github": {
      title: "Add GitHub / Portfolio",
      description: "GitHub profile or code repository URL is missing.",
      recommendation: "Add your GitHub or personal portfolio link to showcase your code repositories and live work.",
    },
    "contact.name": {
      title: "Add Full Name",
      description: "Candidate name is missing from header.",
      recommendation: "Specify your full name prominently at the top of the resume.",
    },
    "summary.present": {
      title: "Add Professional Summary",
      description: "Professional summary section is missing.",
      recommendation: "Include a concise professional summary highlighting your core expertise and target role.",
    },
    "summary.word_count": {
      title: "Optimize Summary Length",
      description: "Summary length is outside the ideal range.",
      recommendation: "Aim for a concise summary between 30 and 80 words for optimal ATS readability.",
    },
    "summary.target_role": {
      title: "Specify Target Role",
      description: "Target job title is not clearly mentioned in your summary.",
      recommendation: "Clearly state your target role or specialty (e.g. 'Full Stack Developer') in your summary.",
    },
    "summary.key_skills": {
      title: "Highlight Key Skills in Summary",
      description: "Fewer than two core technical skills are mentioned in the summary.",
      recommendation: "Mention 2–3 of your strongest core skills directly within your summary statement.",
    },
    "summary.background": {
      title: "Clarify Domain Background",
      description: "Summary lacks clear background or industry domain context.",
      recommendation: "Briefly outline your professional background and primary technical domains.",
    },
    "summary.achievement": {
      title: "Include Notable Achievement",
      description: "No standout accomplishment highlighted in summary.",
      recommendation: "Highlight a quantifiable accomplishment or standout impact in your summary paragraph.",
    },
    "summary.no_filler": {
      title: "Eliminate Generic Phrases",
      description: "Summary contains generic filler phrases.",
      recommendation: "Replace generic buzzwords with concrete technical competencies and project outcomes.",
    },
    "education.recent_degree": {
      title: "Specify Degree Name",
      description: "Degree or qualification title is missing.",
      recommendation: "Specify your exact degree or major (e.g. 'Bachelor of Technology in Computer Science').",
    },
    "education.recent_college": {
      title: "Add College / University",
      description: "Institution name is missing from education.",
      recommendation: "Include the full name of your university or college institution.",
    },
    "education.recent_years": {
      title: "Add Graduation Dates",
      description: "Start or completion years are missing from education.",
      recommendation: "Specify graduation start and end years (e.g. '2020 – 2024').",
    },
    "education.twelfth_institution": {
      title: "Add 12th / Diploma Institution",
      description: "12th standard, intermediate, or diploma institution is missing.",
      recommendation: "Include your 12th standard, intermediate, or diploma institution name.",
    },
    "education.twelfth_years": {
      title: "Add 12th / Diploma Years",
      description: "Completion years for 12th or diploma are missing.",
      recommendation: "Specify your completion year for 12th standard or diploma education.",
    },
    "education.tenth_school": {
      title: "Add 10th Standard School",
      description: "Secondary (10th) school name is missing.",
      recommendation: "Include your 10th standard / secondary school name.",
    },
    "education.tenth_years": {
      title: "Add 10th Completion Year",
      description: "Completion year for 10th standard is missing.",
      recommendation: "Specify your completion year for 10th standard board examinations.",
    },
    "skills.programming_languages": {
      title: "List Programming Languages",
      description: "No programming languages identified in technical skills.",
      recommendation: "List your primary programming languages (e.g. TypeScript, Python, JavaScript, Java).",
    },
    "skills.frameworks": {
      title: "Add Frameworks & Libraries",
      description: "Frameworks category has few or no entries.",
      recommendation: "Add web/backend frameworks you work with (e.g. React, Next.js, Node.js, Express, Django).",
    },
    "skills.databases": {
      title: "Add Databases",
      description: "Databases category has few or no entries.",
      recommendation: "List databases and data stores you have experience with (e.g. PostgreSQL, MongoDB, Redis).",
    },
    "skills.cloud": {
      title: "Add Cloud & DevOps Tools",
      description: "Cloud or infrastructure skills are not highlighted.",
      recommendation: "Include cloud platforms or deployment tools (e.g. AWS, Docker, Kubernetes, CI/CD).",
    },
    "skills.tools": {
      title: "Add Developer Tools",
      description: "Development tools category could be strengthened.",
      recommendation: "List essential developer tools and utilities (e.g. Git, Postman, Linux, VS Code).",
    },
    "skills.core_concepts": {
      title: "Add Core CS Concepts",
      description: "Core technical concepts are missing.",
      recommendation: "Highlight foundational concepts (e.g. REST APIs, Data Structures, System Design, Microservices).",
    },
    "skills.testing": {
      title: "Add Testing Skills",
      description: "Testing methodologies or tools are not mentioned.",
      recommendation: "Include testing frameworks and QA practices (e.g. Jest, Vitest, Cypress, Playwright).",
    },
    "projects.count": {
      title: "Include Notable Projects",
      description: "Resume has fewer than the recommended number of projects.",
      recommendation: "Include at least 2–3 in-depth technical projects to demonstrate practical hands-on capability.",
    },
    "projects.tech_stack": {
      title: "Specify Project Tech Stack",
      description: "Technologies are missing from project entries.",
      recommendation: "Explicitly list the languages, frameworks, and databases used for each project.",
    },
    "projects.name_bullets": {
      title: "Format Project Bullets",
      description: "Projects need clearer naming and 2–4 detailed bullet points.",
      recommendation: "Provide a descriptive project title with 2–4 concise bullet points explaining what you built.",
    },
    "projects.action_verbs": {
      title: "Use Strong Action Verbs in Projects",
      description: "Project bullet points lack impactful action verbs.",
      recommendation: "Begin each project bullet with strong action verbs like 'Architected', 'Implemented', or 'Engineered'.",
    },
    "projects.result": {
      title: "Add Measurable Impact to Projects",
      description: "Project points do not highlight quantifiable results.",
      recommendation: "Include numbers, metrics, or concrete results (e.g. 'reduced latency by 35%', 'supporting 500+ daily users').",
    },
    "projects.link": {
      title: "Add Project Links",
      description: "Project repository or live demo URLs are missing.",
      recommendation: "Add GitHub repository or live preview URLs so recruiters can inspect your project code.",
    },
    "work.title": {
      title: "Specify Job Title",
      description: "Job title is missing from one or more work experiences.",
      recommendation: "Specify your exact role or professional title for every employment position.",
    },
    "work.company": {
      title: "Add Company Name",
      description: "Employer name is missing from work experience.",
      recommendation: "Include the official company or organization name for all work entries.",
    },
    "work.dates": {
      title: "Specify Employment Dates",
      description: "Start or end dates are missing from work experience.",
      recommendation: "Add clear start and end dates (e.g. 'Mar 2023 – Present') for all work history.",
    },
    "work.bullets": {
      title: "Optimize Work Bullet Points",
      description: "Work entries have fewer than the recommended 3–5 bullet points.",
      recommendation: "Aim for 3–5 concise, high-impact bullet points per position focusing on your core contributions.",
    },
    "work.technologies": {
      title: "Specify Tech Stack Used at Work",
      description: "Technologies used are not listed for employment entries.",
      recommendation: "Mention the technical tools, languages, and frameworks you utilized in each job role.",
    },
    "work.action_verbs": {
      title: "Use Dynamic Action Verbs in Experience",
      description: "Job responsibility bullets lack strong action verbs.",
      recommendation: "Start each responsibility bullet with action verbs (e.g. 'Spearheaded', 'Optimized', 'Delivered').",
    },
    "work.results": {
      title: "Quantify Work Accomplishments",
      description: "Employment bullets lack quantifiable metrics and outcomes.",
      recommendation: "Quantify achievements with business metrics, percentages, or cost/time savings.",
    },
    "work.leadership": {
      title: "Demonstrate Ownership & Initiative",
      description: "Work experience does not showcase leadership or ownership.",
      recommendation: "Highlight moments where you led initiatives, mentored peers, or took end-to-end ownership.",
    },
    "certificates.count": {
      title: "Add Relevant Certifications",
      description: "Certification section has few or no entries.",
      recommendation: "Add industry-recognized or vendor certifications (e.g. AWS, Google Cloud, Meta) to boost credibility.",
    },
    "certificates.name": {
      title: "Specify Certification Name",
      description: "Credential title is missing from certification.",
      recommendation: "State the official credential name for each certification.",
    },
    "certificates.issuer": {
      title: "Add Certification Authority",
      description: "Issuing body is missing from certification.",
      recommendation: "Specify the issuing authority or institute (e.g. 'Amazon Web Services', 'Coursera', 'HackerRank').",
    },
    "certificates.date": {
      title: "Add Certification Date",
      description: "Date of issuance is missing from certification.",
      recommendation: "Include the month and year the certification was achieved.",
    },
  };

  if (FRIENDLY_RECOMMENDATIONS[checkId]) {
    return FRIENDLY_RECOMMENDATIONS[checkId];
  }

  const cleanLabel = (CHECK_LABELS[defaultLabel] || defaultLabel).replace(/_/g, " ");
  const cleanTitle = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);
  return {
    title: cleanTitle,
    description: `${cleanTitle} can be improved to boost your ATS score.`,
    recommendation: `Add details for ${cleanTitle.toLowerCase()} in your ${section} section.`,
  };
}

function roundScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

function inRange(count: number, min: number, max: number): boolean {
  return count >= min && count <= max;
}

function classifyEducation(row: CanonicalEducation): "tenth" | "twelfth" | "recent" {
  const text = `${row.degree || ""} ${row.institution || ""} ${row.university || ""} ${row.specialization || ""}`;
  if (/\b(12th|twelfth|class\s*xii|class\s*12|hsc|higher\s+secondary|intermediate|diploma|\bpuc\b)\b/i.test(text)) return "twelfth";
  if (/\b(10th|tenth|class\s*x(?!i)|class\s*10|\bssc\b|matriculation|\bmatric\b)\b/i.test(text)) return "tenth";
  return "recent";
}

function educationYear(row: CanonicalEducation): number | null {
  const match = `${row.graduation_year || ""} ${row.end_date || ""} ${row.start_date || ""}`.match(/\b(19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
}

function pickEducation(rows: CanonicalEducation[], kind: "tenth" | "twelfth" | "recent"): CanonicalEducation | null {
  const matches = rows.filter((row) => classifyEducation(row) === kind);
  if (matches.length === 0) return null;
  return matches.reduce((best, row) => {
    const year = educationYear(row);
    const bestYear = educationYear(best);
    if (year === null) return best;
    if (bestYear === null || year > bestYear) return row;
    return best;
  });
}

function hasCgpa(row: CanonicalEducation | null): boolean {
  if (!row) return false;
  return isMeaningfulText(row.cgpa) || isMeaningfulText(row.percentage);
}

function hasEducationYears(row: CanonicalEducation | null): boolean {
  if (!row) return false;
  return hasDateToken(row.start_date) || hasDateToken(row.end_date) || hasDateToken(row.graduation_year);
}

function projectBullets(project: CanonicalResume["projects"][number]): number {
  const text = [project.original_description, project.implementation_details, project.candidate_contribution, project.objective]
    .filter((item) => isMeaningfulText(item))
    .join("\n");
  return bulletCount([], text);
}

function projectIsMeaningful(project: CanonicalResume["projects"][number]): boolean {
  return (
    isMeaningfulText(project.name) ||
    projectBullets(project) > 0 ||
    (project.technologies || []).some((item) => isMeaningfulText(item)) ||
    (project.frameworks || []).some((item) => isMeaningfulText(item)) ||
    (project.tools || []).some((item) => isMeaningfulText(item)) ||
    isMeaningfulText(project.url) ||
    isMeaningfulText(project.github_url)
  );
}

function professionalAsInternshipEntry(
  entry: CanonicalResume["professional_experience"][number],
): CanonicalResume["internship_experience"][number] {
  return {
    company: entry.company || "",
    role: entry.job_title || "",
    dates: entry.dates,
    duration: entry.duration,
    technologies: [...(entry.technologies || [])],
    skills: [],
    responsibilities: [...(entry.responsibilities || [])],
    contribution: null,
    projects: [...(entry.projects || [])],
    achievements: [...(entry.achievements || [])],
    measurable_results: [...(entry.measurable_results || [])],
    description: entry.description,
  };
}

function internshipIsMeaningful(entry: CanonicalResume["internship_experience"][number]): boolean {
  return (
    isMeaningfulText(entry.company) ||
    isMeaningfulText(entry.role) ||
    isMeaningfulText(entry.dates) ||
    isMeaningfulText(entry.duration) ||
    isMeaningfulText(entry.description) ||
    (entry.responsibilities || []).some((item) => isMeaningfulText(item)) ||
    (entry.achievements || []).some((item) => isMeaningfulText(item)) ||
    (entry.measurable_results || []).some((item) => isMeaningfulText(item))
  );
}

function certificateIsMeaningful(entry: CanonicalResume["certifications"][number]): boolean {
  return isMeaningfulText(entry.name) || isMeaningfulText(entry.issuer) || isMeaningfulText(entry.date) || isMeaningfulText(entry.year) || isMeaningfulText(entry.description);
}

function average(values: boolean[]): number {
  if (values.length === 0) return 0;
  return values.filter(Boolean).length / values.length;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

const ACTION_VERB = /\b(built|developed|implemented|designed|led|improved|created|managed|optimized|optimised|delivered|engineered|architected|launched|reduced|increased|automated|integrated|deployed|contributed|analyzed|analysed|visualized|visualised|spearheaded|owned|mentored|established|collaborated|wrote|fixed|refactored|migrated|scaled|shipped|measured|trained|completed)\b/i;
const METRIC = /\d+\s*%|\b\d+(?:\.\d+)?\b/;

function hasActionVerb(text: string): boolean {
  return ACTION_VERB.test(text);
}

function hasMetric(text: string): boolean {
  return METRIC.test(text);
}

function evidenceFraction(evaluation: QualitativeEvaluation, id: string, textPass: boolean): number {
  if (textPass) return 1;
  return passed(evaluation, id) === true ? 1 : 0;
}

function projectNarrative(project: CanonicalResume["projects"][number]): string {
  return [project.original_description, project.implementation_details, project.candidate_contribution, project.objective]
    .filter((item) => isMeaningfulText(item))
    .join("\n");
}

function roleNarrative(entry: { description?: string | null; responsibilities?: string[]; achievements?: string[]; measurable_results?: string[] }): string {
  return [entry.description || "", ...(entry.responsibilities || []), ...(entry.achievements || []), ...(entry.measurable_results || [])]
    .filter((item) => isMeaningfulText(item))
    .join("\n");
}

export function listQualitativeChecks(canonical: CanonicalResume, level: ExperienceLevel): string[] {
  const ids: string[] = [];
  const separated = scoringExperience(canonical);
  const push = (id: string, points: number) => {
    if (points > 0) ids.push(id);
  };
  push("summary.background", levelPoints(SUMMARY_POINTS, "background", level));
  push("summary.achievement", levelPoints(SUMMARY_POINTS, "achievement", level));
  push("summary.no_filler", levelPoints(SUMMARY_POINTS, "no_filler", level));

  canonical.projects.filter(projectIsMeaningful).forEach((_, index) => {
    push(`project.${index}.action_verbs`, levelPoints(PROJECT_POINTS, "action_verbs", level));
    push(`project.${index}.result`, levelPoints(PROJECT_POINTS, "result", level));
  });

  if (level === "fresher" || level === "entry") {
    separated.internships.filter(internshipIsMeaningful).forEach((_, index) => {
      push(`internship.${index}.action_verbs`, internshipPoints("action_verbs", level));
      push(`internship.${index}.results`, internshipPoints("results", level));
    });
  }

  if (level !== "fresher") {
    separated.professional.filter((entry) => isMeaningfulEmployment(entry)).forEach((_, index) => {
      push(`work.${index}.action_verbs`, workPoints("action_verbs", level));
      push(`work.${index}.results`, workPoints("results", level));
      push(`work.${index}.leadership`, workPoints("leadership", level));
    });
  }

  return ids;
}

export function judgmentsFor(canonical: CanonicalResume, level: ExperienceLevel, pass: boolean): QualitativeEvaluation {
  return {
    status: "available",
    judgments: listQualitativeChecks(canonical, level).map((id) => ({ id, pass, quote: "" })),
  };
}

export const UNAVAILABLE_QUALITATIVE: QualitativeEvaluation = { status: "unavailable", judgments: [] };

function passed(evaluation: QualitativeEvaluation, id: string): boolean | "unavailable" {
  if (evaluation.status === "unavailable") return "unavailable";
  return evaluation.judgments.some((item) => item.id === id && item.pass);
}

interface Bucket {
  earned: number;
  applicable: number;
  checks: ScoreCheck[];
}

function addCheck(bucket: Bucket, section: ScoreCheck["section"], id: string, points: number, fraction: number, evaluation: QualitativeEvaluation, optionalEmpty = false) {
  const suffix = id.split(".").pop() || id;
  const ai = AI_CHECK_SUFFIXES.has(suffix);
  // Text evidence already proved the check, so a missing model must not drop it.
  const aiMissing = ai && fraction <= 0 && passed(evaluation, id) === "unavailable";
  const applicable = points > 0 && !optionalEmpty && !aiMissing;
  const earned = !applicable ? 0 : points * Math.max(0, Math.min(1, fraction));
  if (applicable) {
    bucket.earned += earned;
    bucket.applicable += points;
  }
  bucket.checks.push({ id, section, points, earned, applicable });
}

function sectionScore(bucket: Bucket): number {
  if (bucket.applicable <= 0) return 0;
  return (bucket.earned / bucket.applicable) * 100;
}

function weightsFor(
  level: ExperienceLevel,
  meaningfulWork: boolean,
  certificatesOptional: boolean,
): { weights: Partial<Record<SectionKey, number>>; redistributed: boolean } {
  const base = { ...BASE_WEIGHTS[level] };
  let redistributed = false;
  if (level === "entry" && !meaningfulWork) {
    const weights: Partial<Record<SectionKey, number>> = {};
    for (const key of SECTION_KEYS) {
      if (key === "work") continue;
      weights[key] = base[key] * (100 / ENTRY_REMAINING_BASE);
    }
    return { weights, redistributed: true };
  }
  if ((level === "experienced" || level === "senior") && certificatesOptional && base.certificates > 0) {
    const freed = base.certificates;
    const receivers: SectionKey[] = ["work", "skills", "summary"];
    const receiverSum = receivers.reduce((sum, key) => sum + base[key], 0);
    base.certificates = 0;
    if (receiverSum > 0) {
      for (const key of receivers) base[key] += (freed * base[key]) / receiverSum;
    }
    redistributed = true;
  }
  const weights: Partial<Record<SectionKey, number>> = {};
  for (const key of SECTION_KEYS) {
    if (base[key] > 0) weights[key] = base[key];
  }
  return { weights, redistributed };
}

function customDetail(canonical: CanonicalResume): { heading: boolean; item: boolean; detail: boolean; dates: boolean; present: boolean } {
  const sections = canonical.custom_sections || [];
  if (sections.length === 0) return { heading: false, item: false, detail: false, dates: false, present: false };
  const blobs = sections.flatMap((section) => [section.content || "", ...(section.items || [])]);
  return {
    present: true,
    heading: sections.some((section) => isMeaningfulText(section.title)),
    item: blobs.some((item) => isMeaningfulText(item)),
    detail: sections.some((section) => section.section_type === "key_value" && (section.items || []).some((item) => hasUrlOrDetail(item))) || blobs.some((item) => hasUrlOrDetail(item)),
    dates: blobs.some((item) => hasDateToken(item)),
  };
}

function awardBonus(canonical: CanonicalResume, level: ExperienceLevel): number {
  if (level !== "experienced" && level !== "senior") return 0;
  const awards = (canonical.achievements || []).filter((item) => isMeaningfulText(item.title));
  if (awards.length === 0) return 0;
  const cap = level === "senior" ? 4 : 3;
  const detailed = awards.some((item) =>
    isMeaningfulText(item.description) ||
    isMeaningfulText(item.measurable_result) ||
    isMeaningfulText(item.organization) ||
    hasDateToken(item.date)
  );
  return detailed ? cap : Number((cap * 0.6).toFixed(1));
}

export function scoreConfirmedResume(
  canonical: CanonicalResume,
  level: ExperienceLevel,
  qualitative: QualitativeEvaluation
): FourLevelScore {
  const years = calculateProfessionalYears(canonical);
  const separated = scoringExperience(canonical);
  const meaningfulWork = separated.professional.some((entry) => isMeaningfulEmployment(entry));
  const certificates = canonical.certifications.filter(certificateIsMeaningful);
  const certificatesOptional = (level === "experienced" || level === "senior") && certificates.length === 0;
  const { weights, redistributed } = weightsFor(level, meaningfulWork, certificatesOptional);
  const contact = canonical.contact_information || {};
  const summary = canonical.professional_summary;
  const education = canonical.education || [];
  const recent = pickEducation(education, "recent");
  const twelfth = pickEducation(education, "twelfth");
  const tenth = pickEducation(education, "tenth");
  const skills = mapExtractedSkills(canonical);

  const buckets = Object.fromEntries(SECTION_KEYS.map((key) => [key, { earned: 0, applicable: 0, checks: [] as ScoreCheck[] }])) as Record<SectionKey, Bucket>;
  const customBucket: Bucket = { earned: 0, applicable: 0, checks: [] };

  const portfolioEmpty = !isMeaningfulText(contact.portfolio?.value) && !isMeaningfulText(contact.website?.value);
  addCheck(buckets.contact, "contact", "contact.name", levelPoints(CONTACT_POINTS, "name", level), isMeaningfulText(contact.full_name?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.email", levelPoints(CONTACT_POINTS, "email", level), isEmail(contact.email?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.phone", levelPoints(CONTACT_POINTS, "phone", level), isPhone(contact.phone?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.linkedin", levelPoints(CONTACT_POINTS, "linkedin", level), isMeaningfulText(contact.linkedin?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.github", levelPoints(CONTACT_POINTS, "github", level), isMeaningfulText(contact.github?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.location", levelPoints(CONTACT_POINTS, "location", level), isMeaningfulText(contact.location?.value) ? 1 : 0, qualitative);
  addCheck(buckets.contact, "contact", "contact.portfolio", levelPoints(CONTACT_POINTS, "portfolio", level), portfolioEmpty ? 0 : 1, qualitative, portfolioEmpty);

  const summaryText = summary?.raw_text;
  const skillMentions = (summary?.technical_skills_mentioned || []).filter((item) => isMeaningfulText(item));
  const uniqueMentions = new Set(skillMentions.map((item) => item.toLowerCase())).size;
  addCheck(buckets.summary, "summary", "summary.present", levelPoints(SUMMARY_POINTS, "present", level), isMeaningfulText(summaryText) ? 1 : 0, qualitative);
  addCheck(buckets.summary, "summary", "summary.word_count", levelPoints(SUMMARY_POINTS, "word_count", level), inRange(wordCount(summaryText), 30, 80) ? 1 : 0, qualitative);
  addCheck(buckets.summary, "summary", "summary.target_role", levelPoints(SUMMARY_POINTS, "target_role", level), isMeaningfulText(summary?.target_role) || isMeaningfulText(summary?.professional_identity) ? 1 : 0, qualitative);
  addCheck(buckets.summary, "summary", "summary.key_skills", levelPoints(SUMMARY_POINTS, "key_skills", level), Math.min(uniqueMentions / 2, 1), qualitative);
  addCheck(buckets.summary, "summary", "summary.background", levelPoints(SUMMARY_POINTS, "background", level), passed(qualitative, "summary.background") === true ? 1 : 0, qualitative);
  addCheck(buckets.summary, "summary", "summary.achievement", levelPoints(SUMMARY_POINTS, "achievement", level), passed(qualitative, "summary.achievement") === true ? 1 : 0, qualitative);
  addCheck(buckets.summary, "summary", "summary.no_filler", levelPoints(SUMMARY_POINTS, "no_filler", level), passed(qualitative, "summary.no_filler") === true ? 1 : 0, qualitative);

  addCheck(buckets.education, "education", "education.recent_degree", levelPoints(EDUCATION_POINTS, "recent_degree", level), recent && isMeaningfulText(recent.degree) ? 1 : 0, qualitative);
  addCheck(buckets.education, "education", "education.recent_college", levelPoints(EDUCATION_POINTS, "recent_college", level), recent && (isMeaningfulText(recent.institution) || isMeaningfulText(recent.university)) ? 1 : 0, qualitative);
  addCheck(buckets.education, "education", "education.recent_years", levelPoints(EDUCATION_POINTS, "recent_years", level), hasEducationYears(recent) ? 1 : 0, qualitative);
  addCheck(buckets.education, "education", "education.recent_cgpa", levelPoints(EDUCATION_POINTS, "recent_cgpa", level), hasCgpa(recent) ? 1 : 0, qualitative, !hasCgpa(recent));
  const degreePresent = Boolean(recent && isMeaningfulText(recent.degree));
  const earlySchoolOptional = degreePresent;
  const twelfthNamed = Boolean(twelfth && (isMeaningfulText(twelfth.institution) || isMeaningfulText(twelfth.university)));
  const tenthNamed = Boolean(tenth && (isMeaningfulText(tenth.institution) || isMeaningfulText(tenth.university)));
  addCheck(buckets.education, "education", "education.twelfth_institution", levelPoints(EDUCATION_POINTS, "twelfth_institution", level), twelfthNamed ? 1 : 0, qualitative, earlySchoolOptional && !twelfthNamed);
  addCheck(buckets.education, "education", "education.twelfth_years", levelPoints(EDUCATION_POINTS, "twelfth_years", level), hasEducationYears(twelfth) ? 1 : 0, qualitative, earlySchoolOptional && !hasEducationYears(twelfth));
  addCheck(buckets.education, "education", "education.twelfth_cgpa", levelPoints(EDUCATION_POINTS, "twelfth_cgpa", level), hasCgpa(twelfth) ? 1 : 0, qualitative, !hasCgpa(twelfth));
  addCheck(buckets.education, "education", "education.tenth_school", levelPoints(EDUCATION_POINTS, "tenth_school", level), tenthNamed ? 1 : 0, qualitative, earlySchoolOptional && !tenthNamed);
  addCheck(buckets.education, "education", "education.tenth_years", levelPoints(EDUCATION_POINTS, "tenth_years", level), hasEducationYears(tenth) ? 1 : 0, qualitative, earlySchoolOptional && !hasEducationYears(tenth));
  addCheck(buckets.education, "education", "education.tenth_cgpa", levelPoints(EDUCATION_POINTS, "tenth_cgpa", level), hasCgpa(tenth) ? 1 : 0, qualitative, !hasCgpa(tenth));

  const scoringVersion = activeScoringVersion();
  const skillFraction = scoringVersion >= 2 ? skillCountFractionV2 : skillCountFraction;
  for (const category of SKILL_CATEGORY_KEYS) {
    const count = skills.categories[category].length;
    addCheck(buckets.skills, "skills", `skills.${category}`, SKILL_POINTS[category][level], skillFraction(count), qualitative);
  }

  const projects = canonical.projects.filter(projectIsMeaningful);
  const projectLinkFraction = average(projects.map((project) => isMeaningfulText(project.url) || isMeaningfulText(project.github_url)));
  const projectLinkOptional = (level === "experienced" || level === "senior") && projectLinkFraction <= 0;
  addCheck(buckets.projects, "projects", "projects.count", levelPoints(PROJECT_POINTS, "count", level), Math.min(projects.length / PROJECT_COUNT_TARGETS[level], 1), qualitative);
  addCheck(buckets.projects, "projects", "projects.tech_stack", levelPoints(PROJECT_POINTS, "tech_stack", level), average(projects.map((project) => (project.technologies || []).concat(project.frameworks || [], project.tools || []).some((item) => isMeaningfulText(item)))), qualitative);
  addCheck(buckets.projects, "projects", "projects.name_bullets", levelPoints(PROJECT_POINTS, "name_bullets", level), average(projects.map((project) => isMeaningfulText(project.name) && inRange(projectBullets(project), 2, 4))), qualitative);
  addCheck(buckets.projects, "projects", "projects.action_verbs", levelPoints(PROJECT_POINTS, "action_verbs", level), average(projects.map((project, index) => evidenceFraction(qualitative, `project.${index}.action_verbs`, hasActionVerb(projectNarrative(project))) === 1)), qualitative);
  addCheck(buckets.projects, "projects", "projects.result", levelPoints(PROJECT_POINTS, "result", level), average(projects.map((project, index) => evidenceFraction(qualitative, `project.${index}.result`, hasMetric(projectNarrative(project))) === 1)), qualitative);
  addCheck(buckets.projects, "projects", "projects.link", levelPoints(PROJECT_POINTS, "link", level), projectLinkFraction, qualitative, projectLinkOptional);

  const meaningfulJobs = separated.professional.filter((entry) => isMeaningfulEmployment(entry));
  const poolFresherExperience =
    scoringVersion >= 2 && level === "fresher"
      ? [
          ...separated.internships.filter(internshipIsMeaningful),
          ...meaningfulJobs.map(professionalAsInternshipEntry),
        ]
      : [];
  const internships =
    level === "fresher" && scoringVersion >= 2
      ? poolFresherExperience
      : level === "fresher" || level === "entry"
        ? separated.internships.filter(internshipIsMeaningful)
        : [];
  if (level === "fresher" || level === "entry") {
    addCheck(buckets.internship, "internship", "internship.name", internshipPoints("name", level), average(internships.map((entry) => isMeaningfulText(entry.company) || isMeaningfulText(entry.role))), qualitative);
    addCheck(buckets.internship, "internship", "internship.duration", internshipPoints("duration", level), average(internships.map((entry) => isMeaningfulText(entry.duration) || hasDateToken(entry.dates))), qualitative);
    addCheck(buckets.internship, "internship", "internship.dates", internshipPoints("dates", level), average(internships.map((entry) => hasDateToken(entry.dates))), qualitative);
    addCheck(buckets.internship, "internship", "internship.action_verbs", internshipPoints("action_verbs", level), average(internships.map((entry, index) => evidenceFraction(qualitative, `internship.${index}.action_verbs`, hasActionVerb(roleNarrative(entry))) === 1)), qualitative);
    addCheck(buckets.internship, "internship", "internship.results", internshipPoints("results", level), average(internships.map((entry, index) => evidenceFraction(qualitative, `internship.${index}.results`, hasMetric(roleNarrative(entry))) === 1)), qualitative);
  }

  const jobs = level === "fresher" ? [] : meaningfulJobs;
  if (level !== "fresher" && weights.work) {
    const workLevel = level;
    addCheck(buckets.work, "work", "work.title", workPoints("title", workLevel), average(jobs.map((entry) => isMeaningfulText(entry.job_title))), qualitative);
    addCheck(buckets.work, "work", "work.company", workPoints("company", workLevel), average(jobs.map((entry) => isMeaningfulText(entry.company))), qualitative);
    addCheck(buckets.work, "work", "work.dates", workPoints("dates", workLevel), average(jobs.map((entry) => hasDateToken(entry.dates))), qualitative);
    addCheck(buckets.work, "work", "work.bullets", workPoints("bullets", workLevel), average(jobs.map((entry) => inRange(bulletCount(entry.responsibilities, entry.description), 3, 5))), qualitative);
    addCheck(buckets.work, "work", "work.action_verbs", workPoints("action_verbs", workLevel), average(jobs.map((entry, index) => evidenceFraction(qualitative, `work.${index}.action_verbs`, hasActionVerb(roleNarrative(entry))) === 1)), qualitative);
    addCheck(buckets.work, "work", "work.results", workPoints("results", workLevel), average(jobs.map((entry, index) => evidenceFraction(qualitative, `work.${index}.results`, hasMetric(roleNarrative(entry))) === 1)), qualitative);
    const skillsListed = SKILL_CATEGORY_KEYS.some((category) => skills.categories[category].length > 0);
    const technologyFraction = mean(jobs.map((entry) => {
      if ((entry.technologies || []).some((item) => isMeaningfulText(item))) return 1;
      return skillsListed ? 0.5 : 0;
    }));
    const leadershipFraction = average(jobs.map((_, index) => passed(qualitative, `work.${index}.leadership`) === true));
    addCheck(buckets.work, "work", "work.technologies", workPoints("technologies", workLevel), technologyFraction, qualitative);
    addCheck(buckets.work, "work", "work.leadership", workPoints("leadership", workLevel), leadershipFraction, qualitative, (workLevel === "experienced" || workLevel === "senior") && leadershipFraction <= 0);
  }

  addCheck(buckets.certificates, "certificates", "certificates.count", levelPoints(CERTIFICATE_POINTS, "count", level), Math.min(certificates.length / CERTIFICATE_COUNT_TARGETS[level], 1), qualitative, certificatesOptional);
  addCheck(buckets.certificates, "certificates", "certificates.name", levelPoints(CERTIFICATE_POINTS, "name", level), average(certificates.map((entry) => isMeaningfulText(entry.name))), qualitative, certificatesOptional);
  addCheck(buckets.certificates, "certificates", "certificates.issuer", levelPoints(CERTIFICATE_POINTS, "issuer", level), average(certificates.map((entry) => isMeaningfulText(entry.issuer))), qualitative, certificatesOptional);
  addCheck(buckets.certificates, "certificates", "certificates.date", levelPoints(CERTIFICATE_POINTS, "date", level), average(certificates.map((entry) => hasDateToken(entry.date) || hasDateToken(entry.year))), qualitative, certificatesOptional);

  const custom = customDetail(canonical);
  if (custom.present) {
    addCheck(customBucket, "custom", "custom.heading", CUSTOM_POINTS.heading, custom.heading ? 1 : 0, qualitative);
    addCheck(customBucket, "custom", "custom.item_text", CUSTOM_POINTS.item_text, custom.item ? 1 : 0, qualitative);
    addCheck(customBucket, "custom", "custom.item_detail", CUSTOM_POINTS.item_detail, custom.detail ? 1 : 0, qualitative);
    addCheck(customBucket, "custom", "custom.dates", CUSTOM_POINTS.dates, custom.dates ? 1 : 0, qualitative);
  }

  const sectionHasContent: Partial<Record<SectionKey, boolean>> = {
    internship: internships.length > 0,
    work: meaningfulJobs.length > 0,
    certificates: certificates.length > 0,
  };

  const sectionScores: FourLevelScore["sectionScores"] = {};
  let weighted = 0;
  for (const key of SECTION_KEYS) {
    const weight = weights[key] || 0;
    const score = sectionScore(buckets[key]);
    const optional =
      weight <= 0 &&
      (key === "certificates" || key === "internship" || key === "work") &&
      !(scoringVersion >= 2 && sectionHasContent[key]);
    sectionScores[key] = { score, earned: buckets[key].earned, applicable: buckets[key].applicable, weight, optional };
    weighted += (weight * score) / 100;
  }

  const customScore = sectionScore(customBucket);
  const customBonus = custom.present ? (customScore / 100) * CUSTOM_BONUS[level] : 0;
  const achievementsBonus = awardBonus(canonical, level);
  const checks = [...SECTION_KEYS.flatMap((key) => buckets[key].checks), ...customBucket.checks];
  const issues = checks
    .filter((check) => check.applicable && check.earned + 0.0001 < check.points)
    .map((check) => {
      const suffix = check.id.split(".").pop() || check.id;
      const label = CHECK_LABELS[suffix] || suffix;
      const friendly = formatCheckRecommendation(check.id, check.section, label);
      return {
        code: check.id,
        title: friendly.title,
        severity: "suggestion" as const,
        description: friendly.description,
        recommendation: friendly.recommendation,
        section: check.section,
      };
    });

  return {
    overallScore: roundScore(Math.min(100, weighted + customBonus + achievementsBonus)),
    level,
    scoreStatus: "confirmed",
    aiEvaluation: qualitative.status,
    redistributed,
    weights,
    sectionScores,
    customBonus,
    achievementsBonus,
    checks,
    issues,
    years,
    scoringVersion,
  };
}

export function awaitingConfirmation(canonical: CanonicalResume, now = new Date()) {
  const recommendation = calculateProfessionalYears(canonical, now);
  return {
    atsScore: null as null,
    experienceLevel: null as null,
    experienceLevelConfirmedAt: null as null,
    recommendedExperienceLevel: recommendation.level,
    recommendedExperienceYears: recommendation.years,
    scoreStatus: "awaiting_confirmation" as const,
    aiEvaluation: null,
    recommendation,
  };
}

export function scoreIfConfirmed(
  canonical: CanonicalResume,
  level: ExperienceLevel | null,
  qualitative: QualitativeEvaluation,
  currentScore: number | null
): { updated: boolean; atsScore: number | null; scored: FourLevelScore | null } {
  if (!level) return { updated: false, atsScore: currentScore, scored: null };
  const scored = scoreConfirmedResume(canonical, level, qualitative);
  return { updated: true, atsScore: scored.overallScore, scored };
}

export function entryRedistributionFactor(): number {
  return 100 / ENTRY_REMAINING_BASE;
}

export function removedEntryWorkWeight(): number {
  return ENTRY_WORK_WEIGHT;
}
