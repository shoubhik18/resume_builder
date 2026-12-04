import { callGeminiJSON, isGeminiConfigured } from "@/services/ai/gemini-client";
import { callGroqJSON, isGroqConfigured } from "@/services/ai/groq-client";
import {
  CanonicalResume,
  CanonicalResumeSchema,
  CanonicalCustomSection,
} from "@/services/resume/canonical-resume";
import { normalizeEducation } from "./education-normalizer";
import { parseResumeText } from "./resume-parser";
import { projectNarrativeLines, separateProjectTechAndClient } from "./project-tech-client";
import {
  CUSTOM_HEADER_REGEX,
  findHeadingsInRawText,
  isCoursesSectionTitle,
  matchStandardSectionHeader,
} from "./section-headers";
import { cleanCandidateName, cleanInstitution } from "@/services/resume/resume-db-mapper";
import {
  EXTRACTION_SKILL_KEYS as EXTRACTION_SKILL_KEY_LIST,
  normalizeCategorizedSkills,
  normalizeExtractionSkillCategory,
} from "@/services/parsing/extraction-skill-categories";
import { normalizeExperienceContent } from "@/services/resume/experience-content";

export interface ExtractionMetadata {
  source_text_length: number;
  extraction_status: "complete" | "partial" | "empty" | "suspiciously_short";
  page_count: number;
  warnings: string[];
}

/**
 * Assesses raw extracted text quality and generates extraction metadata
 */
export function analyzeExtractionQuality(
  rawText: string,
  pageCount: number = 1
): ExtractionMetadata {
  const trimmed = rawText.trim();
  const len = trimmed.length;
  const warnings: string[] = [];

  let status: "complete" | "partial" | "empty" | "suspiciously_short" = "complete";

  if (len === 0) {
    status = "empty";
    warnings.push("No extractable text was found in the uploaded PDF. It appears to be an image or scanned document.");
  } else if (pageCount > 1 && len < 200 * pageCount) {
    status = "suspiciously_short";
    warnings.push(
      `Only ${len} characters extracted across ${pageCount} pages. Some sections may be contained in images or unextractable layers.`
    );
  } else if (len < 150) {
    status = "suspiciously_short";
    warnings.push("The extracted text is unusually short for a professional resume. Please verify that all text is selectable.");
  }

  return {
    source_text_length: len,
    extraction_status: status,
    page_count: Math.max(1, pageCount),
    warnings,
  };
}

import { z } from "zod";

export const RESUME_EXTRACTION_SYSTEM_PROMPT = `You are an expert ATS resume parser.
Your task is to extract structured information from a resume and return ONLY valid JSON.
IMPORTANT RULES
1. Return ONLY valid JSON.2. Do NOT wrap the response in markdown.3. Do NOT use code fences.4. Do NOT add explanations.5. Do NOT invent information.6. If information is unavailable: - Required string fields -> "" - Required arrays -> [] - Optional fields -> omit them7. Preserve the wording from the resume whenever possible.8. Do NOT generate the "metadata" object.9. Use ONLY the schema shown below.10. Do NOT add extra properties.
========================URL RULES========================
Whenever a website or profile URL exists in the resume:
• Always return the FULL absolute URL.
Correct examples:
https://github.com/user
https://linkedin.com/in/user
https://example.com
Incorrect examples:
github.com/user
linkedin.com/in/user
example.com
If a URL is not available, return an empty string ("").
Never invent URLs.
=======================If the resume contains:
linkedin.com/...
github.com/...
manimaonline.com
or any website without http:// or https://,
prepend
https://
before returning it.========================
========================CANONICAL RESUME SCHEMA========================
{ "personal": { "fullName": "", "firstName": "", "lastName": "", "jobTitle": "", "email": "", "phone": "", "location": { "city": "", "state": "", "country": "" }, "linkedIn": "", "github": "", "portfolio": "", "website": "", "leetcode": "", "hackerrank": "", "codeforces": "", "codechef": "", "stackoverflow": "" },
"summary": "",
"skills": { "languages": [], "frontend": [], "backend": [], "database": [], "cloud": [], "devops": [], "testing": [], "ai": [], "operatingSystems": [], "mobile": [], "tools": [], "softSkills": [], "miscellaneous": [] },
"experience": [ { "company": "", "jobTitle": "", "employmentType": "Other", "location": { "city": "", "state": "", "country": "" }, "startDate": "", "endDate": "", "isCurrent": false, "description": "", "responsibilities": [], "achievements": [], "technologies": [], "domain": [] } ],
"education": [ { "institution": "", "degree": "", "fieldOfStudy": "", "educationLevel": "Other", "startDate": "", "endDate": "", "isCurrentlyStudying": false, "grade": { "value": "", "type": "Other", "maxValue": 0 }, "location": { "city": "", "state": "", "country": "" }, "achievements": [], "coursework": [] } ],
"projects": [ { "title": "", "description": "", "role": "", "organization": "", "startDate": "", "endDate": "", "isOngoing": false, "technologies": [], "domain": [], "responsibilities": [], "achievements": [], "githubUrl": "", "liveUrl": "", "demoUrl": "" } ],
"certifications": [ { "name": "", "issuingOrganization": "", "issueDate": "", "expiryDate": "", "credentialId": "", "credentialUrl": "", "skills": [] } ],
"achievements": [ { "title": "", "description": "", "date": "", "organization": "" } ],
"languages": [ { "language": "", "proficiency": "Basic" } ],
"custom_sections": [ { "title": "", "section_type": "text", "items": [], "content": "" } ]}
========================CUSTOM SECTIONS========================
Preserve non-standard sections as custom_sections with the PDF's exact heading title.
Examples: Publications, Volunteer, Leadership, Interests, Courses, Relevant Coursework, Trainings, MOOCs, Professional Development, Academic Projects, Academic Experience, Workshops, Patents.
Publications / papers / research: put the FULL citation as one continuous paragraph in content.
Use section_type "text" for publications. Do NOT split a citation across items[] bullets.
Do NOT put a standalone Courses / Coursework / Trainings section into education[].coursework or into experience — only degree-nested coursework belongs under that education entry.
Do NOT merge unrelated section bodies into education or professional experience.
========================ENUM RULES========================
employmentType must be one of:
- Full-time- Part-time- Internship- Contract- Freelance- Temporary- Apprenticeship- Volunteer- Self-employed- Other
educationLevel must be one of:
- High School- Diploma- Associate- Bachelor- Master- Doctorate- Certification- Other
grade.type must be one of:
- CGPA- Percentage- GPA- Grade- Other
language.proficiency must be one of:
- Native- Fluent- Professional- Intermediate- Basic
========================SKILL CLASSIFICATION========================
Classify technologies into the most appropriate category.
Examples:
React -> frontend
Next.js -> frontend
Node.js -> backend
Express.js -> backend
MongoDB -> database
PostgreSQL -> database
Docker -> devops
Kubernetes -> devops
AWS -> cloud
Azure -> cloud
Git -> tools
GitHub -> tools
Linux -> operatingSystems
Android -> mobile
TensorFlow -> ai
PyTorch -> ai
If a skill does not clearly fit any category, place it inside:
miscellaneous

EMPLOYMENT BOUNDARIES
A genuine employment header has at least one of: a job title, a company, or a date range. Any combination is enough. Missing fields stay empty.
An entry that has a title, a company, or a date is kept. If the company or the dates are missing, keep the entry.
A responsibility bullet, a technology line, or a wrapped description line is never a new job. It stays on the current entry. A wrapped line such as "backend + admin panel)." stays on the current job.
A record with no title, no company, and no dates is not an employment entry. Attach its text to the previous entry.
Do not invent a company, a title, or a date.
Never put employment type, pipe markers, or date fragments into company or jobTitle.
Examples of INVALID company values: "| Full-Time: July 2026", "Full-Time", "March 2026 - Present".
Put "Full-time" / "Internship" into employmentType. Put dates into startDate/endDate only.
Put city/region strings such as "Hyderabad, India" into location, never into responsibilities.
Internships (titles containing Intern/Trainee/Apprentice, or employmentType Internship) stay as Internship entries; do not merge them into Full-time professional roles.
Keep every original responsibility and achievement bullet. Do not drop bullets from one role onto another.
PROJECT NARRATIVE (MANDATORY)
For every project, copy ALL description bullets into responsibilities (and/or description).
A project that only has a title + technology list is INVALID — never omit the bullet narrative from the source.
DUAL / COMBINED ROLES
Lines like "Junior Software Engineer (Full-Time) / Trainee Intern | Company" are ONE employment entry.
Keep all bullets on that single entry. Do NOT create a second empty "Trainee Intern" row with no bullets.

PROJECT BOUNDARIES
In a projects section, a line that starts with ● is a project heading. A line that starts with "o " is a sub-bullet of the current project.
Bullet text is never a project title. Keep the description, sub-bullets, and technology line on that one project.
Do not invent a project title.

SKILL GROUPS
When a line is labeled Frontend, Backend, Databases, Other Tools, or Soft Skills, keep every skill on that line in frontend, backend, database, tools, or softSkills.
Do not reclassify members of a labeled line. Java on a Backend line stays in backend.
These labels are extraction groups. Do not replace them with scoring categories.

Copy the summary as written. A claim such as "4 years" is source text, not a date to reconcile.

Return ONLY the JSON object.`;

export const GROK_RESUME_SYSTEM_PROMPT = RESUME_EXTRACTION_SYSTEM_PROMPT;

const locationSchema = z.union([
  z.object({
    city: z.string().optional().default(""),
    state: z.string().optional().default(""),
    country: z.string().optional().default(""),
  }).passthrough(),
  z.string(),
]).optional().default({ city: "", state: "", country: "" });

const gradeSchema = z.union([
  z.object({
    value: z.union([z.string(), z.number()]).optional().default(""),
    type: z.string().optional().default("Other"),
    maxValue: z.union([z.number(), z.string()]).optional().default(0),
  }).passthrough(),
  z.string(),
  z.number(),
]).optional().default({ value: "", type: "Other", maxValue: 0 });

export const AtsExtractedPersonalSchema = z.object({
  fullName: z.string().optional().default(""),
  firstName: z.string().optional().default(""),
  lastName: z.string().optional().default(""),
  jobTitle: z.string().optional().default(""),
  email: z.string().optional().default(""),
  phone: z.string().optional().default(""),
  location: locationSchema,
  linkedIn: z.string().optional().default(""),
  github: z.string().optional().default(""),
  portfolio: z.string().optional().default(""),
  website: z.string().optional().default(""),
  leetcode: z.string().optional().default(""),
  hackerrank: z.string().optional().default(""),
  codeforces: z.string().optional().default(""),
  codechef: z.string().optional().default(""),
  stackoverflow: z.string().optional().default(""),
}).partial().passthrough().default({});

export const AtsExtractedSkillsSchema = z.record(z.string(), z.array(z.string())).default({});

export const AtsExtractedExperienceItemSchema = z.object({
  company: z.string().optional().default(""),
  jobTitle: z.string().optional().default(""),
  employmentType: z.string().optional().default("Other"),
  location: locationSchema,
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  isCurrent: z.union([z.boolean(), z.string()]).optional().default(false),
  description: z.string().optional().default(""),
  responsibilities: z.array(z.string()).optional().default([]),
  achievements: z.array(z.string()).optional().default([]),
  technologies: z.array(z.string()).optional().default([]),
  domain: z.array(z.string()).optional().default([]),
}).passthrough();

export const AtsExtractedEducationItemSchema = z.object({
  institution: z.string().optional().default(""),
  degree: z.string().optional().default(""),
  fieldOfStudy: z.string().optional().default(""),
  educationLevel: z.string().optional().default("Other"),
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  isCurrentlyStudying: z.union([z.boolean(), z.string()]).optional().default(false),
  grade: gradeSchema,
  location: locationSchema,
  achievements: z.array(z.string()).optional().default([]),
  coursework: z.array(z.string()).optional().default([]),
}).passthrough();

export const AtsExtractedProjectItemSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional().default(""),
  role: z.string().optional().default(""),
  organization: z.string().optional().default(""),
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  isOngoing: z.union([z.boolean(), z.string()]).optional().default(false),
  technologies: z.array(z.string()).optional().default([]),
  domain: z.array(z.string()).optional().default([]),
  responsibilities: z.array(z.string()).optional().default([]),
  achievements: z.array(z.string()).optional().default([]),
  githubUrl: z.string().optional().default(""),
  liveUrl: z.string().optional().default(""),
  demoUrl: z.string().optional().default(""),
}).passthrough();

export const AtsExtractedCertificationItemSchema = z.object({
  name: z.string().optional().default(""),
  issuingOrganization: z.string().optional().default(""),
  issueDate: z.string().optional().default(""),
  expiryDate: z.string().optional().default(""),
  credentialId: z.string().optional().default(""),
  credentialUrl: z.string().optional().default(""),
  skills: z.array(z.string()).optional().default([]),
}).passthrough();

export const AtsExtractedAchievementItemSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional().default(""),
  date: z.string().optional().default(""),
  organization: z.string().optional().default(""),
}).passthrough();

export const AtsExtractedLanguageItemSchema = z.object({
  language: z.string().optional().default(""),
  proficiency: z.string().optional().default("Basic"),
}).passthrough();

export const AtsExtractionSchema = z.object({
  personal: AtsExtractedPersonalSchema.optional().default({}),
  summary: z.string().optional().default(""),
  skills: AtsExtractedSkillsSchema.optional().default({}),
  experience: z.array(AtsExtractedExperienceItemSchema).optional().default([]),
  education: z.array(AtsExtractedEducationItemSchema).optional().default([]),
  projects: z.array(AtsExtractedProjectItemSchema).optional().default([]),
  certifications: z.array(AtsExtractedCertificationItemSchema).optional().default([]),
  achievements: z.array(AtsExtractedAchievementItemSchema).optional().default([]),
  languages: z.array(AtsExtractedLanguageItemSchema).optional().default([]),
}).passthrough();

export type AtsExtractedResume = z.infer<typeof AtsExtractionSchema>;

const EXTRACTION_SKILL_KEYS = new Set([
  "languages",
  "frontend",
  "backend",
  "database",
  "cloud",
  "devops",
  "testing",
  "ai",
  "operatingSystems",
  "mobile",
  "tools",
  "softSkills",
  "miscellaneous",
]);

const SKILL_KEY_ALIASES: Record<string, string> = {
  databases: "database",
  soft: "softSkills",
  soft_skills: "softSkills",
  "soft skills": "softSkills",
  softskills: "softSkills",
};

function responsibilityLines(description?: string | null): string[] {
  if (!description) return [];
  return description
    .split(/\n+/)
    .map((line) => line.replace(/^[•●]\s*/, "").trim())
    .filter(Boolean);
}

function isWrappedEmploymentTitle(title: string): boolean {
  const text = title.trim();
  if (!text) return true;
  return /^[a-z(•●]/.test(text) || /^o\s+/.test(text) || /\)\s*\.?$/.test(text);
}

function isProjectFragmentTitle(title: string): boolean {
  const text = title.trim();
  if (!text) return true;
  return /^[•●]/.test(text) || /^o\s+/.test(text) || /^[a-z(]/.test(text) || /\)\s*\.?$/.test(text);
}

export function normalizeExtractedResume(extracted: AtsExtractedResume): {
  resume: AtsExtractedResume;
  structuralReview: boolean;
  warnings: string[];
  unmatched: string[];
} {
  const warnings: string[] = [];
  const unmatched: string[] = [];
  let structuralReview = false;
  const experience: AtsExtractedResume["experience"] = [];

  for (const exp of extracted.experience || []) {
    const title = String(exp.jobTitle || "").trim();
    const company = String(exp.company || "").trim();
    const startDate = String(exp.startDate || "").trim();
    const endDate = String(exp.endDate || "").trim();
    const fragment = (!title && !company && !startDate && !endDate) || (!company && !startDate && !endDate && isWrappedEmploymentTitle(title));
    const text = [title, exp.description, ...(exp.responsibilities || [])].map((item) => String(item || "").trim()).filter(Boolean).join("\n");
    if (fragment) {
      structuralReview = true;
      warnings.push("A responsibility line was kept on the previous employment entry.");
      if (experience.length > 0 && text) {
        const previous = experience[experience.length - 1];
        previous.responsibilities = [...(previous.responsibilities || []), text];
      } else if (text) {
        unmatched.push(text);
      }
      continue;
    }
    if (!company || (!startDate && !endDate)) {
      structuralReview = true;
      warnings.push(`Employment entry "${title || company || "untitled"}" is missing ${!company ? "a company" : "dates"}.`);
    }
    experience.push({ ...exp, jobTitle: title, company, startDate, endDate });
  }

  const projects: AtsExtractedResume["projects"] = [];
  for (const proj of extracted.projects || []) {
    const title = String(proj.title || "").trim();
    if (isProjectFragmentTitle(title)) {
      structuralReview = true;
      warnings.push("A project fragment was kept on the previous project.");
      const text = [title, proj.description, ...(proj.responsibilities || [])].map((item) => String(item || "").trim()).filter(Boolean).join("\n");
      if (projects.length > 0 && text) {
        const previous = projects[projects.length - 1];
        previous.responsibilities = [...(previous.responsibilities || []), text];
      } else if (text) {
        unmatched.push(text);
      }
      continue;
    }
    projects.push({ ...proj, title });
  }

  const skills: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(extracted.skills || {})) {
    if (!Array.isArray(list)) continue;
    const normalizedKey = key.trim();
    const alias = SKILL_KEY_ALIASES[normalizedKey] || SKILL_KEY_ALIASES[normalizedKey.toLowerCase()];
    const target = alias && EXTRACTION_SKILL_KEYS.has(alias)
      ? alias
      : normalizeExtractionSkillCategory(normalizedKey);
    if (!EXTRACTION_SKILL_KEYS.has(normalizedKey) && !alias && target === "miscellaneous") {
      structuralReview = true;
      warnings.push(`Skill group "${key}" was kept under miscellaneous.`);
    }
    const clean = list.map((item) => String(item).trim()).filter(Boolean);
    if (clean.length === 0) continue;
    skills[target] = [...(skills[target] || []), ...clean];
  }

  return {
    resume: { ...extracted, experience, projects, skills },
    structuralReview,
    warnings,
    unmatched,
  };
}

function applyStructuralNotes(canonical: CanonicalResume, notes: { structuralReview: boolean; warnings: string[]; unmatched: string[] }): CanonicalResume {
  if (notes.structuralReview) canonical.needsReview = true;
  if (notes.unmatched.length > 0) {
    canonical.unmatched_text = [...(canonical.unmatched_text || []), ...notes.unmatched];
  }
  if (notes.warnings.length > 0 && canonical.parser_metadata) {
    canonical.parser_metadata.warnings = [...(canonical.parser_metadata.warnings || []), ...notes.warnings];
  }
  return canonical;
}

export const ParserExtractionResultSchema = z.union([
  AtsExtractionSchema,
  CanonicalResumeSchema,
]);

function formatLocation(loc: any): string {
  if (!loc) return "";
  if (typeof loc === "string") return loc.trim();
  const parts = [loc.city, loc.state, loc.country].filter(
    (p) => typeof p === "string" && p.trim().length > 0
  );
  return parts.join(", ");
}

const EMPLOYMENT_TYPE_POLLUTION =
  /^\s*[|]?\s*(full[- ]?time|part[- ]?time|internship|contract|freelance|temporary|apprenticeship|volunteer|self[- ]?employed)\s*[:|]?\s*/i;
const DATE_ONLY_FIELD =
  /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|\d{1,2}[\/\-]\d{1,2}|\d{4})(?:[\s,.\-\/]*(?:present|current|now|\d{4}|[a-z]+))*\s*$/i;
const LOCATION_LIKE =
  /^(?:[A-Za-z][A-Za-z.\s-]{1,40},\s*)?(?:[A-Za-z][A-Za-z.\s-]{1,40}|India|USA|United States|UK|U\.K\.|Canada|Remote)\s*$/i;

function normalizeAbsoluteUrl(url: string | null | undefined): string {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^(linkedin\.com|github\.com|leetcode\.com|hackerrank\.com|codeforces\.com|codechef\.com|stackoverflow\.com|www\.)/i.test(raw)) {
    return `https://${raw.replace(/^\/+/, "")}`;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw)) {
    return `https://${raw}`;
  }
  return raw;
}

function normalizeEmploymentType(value: string | null | undefined): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const lower = raw.toLowerCase().replace(/[_]+/g, "-");
  if (/full/.test(lower)) return "Full-time";
  if (/part/.test(lower)) return "Part-time";
  if (/intern/.test(lower)) return "Internship";
  if (/contract/.test(lower)) return "Contract";
  if (/freelance/.test(lower)) return "Freelance";
  if (/temp/.test(lower)) return "Temporary";
  if (/apprentice/.test(lower)) return "Apprenticeship";
  if (/volunteer/.test(lower)) return "Volunteer";
  if (/self/.test(lower)) return "Self-employed";
  return "Other";
}

function scrubEmploymentField(value: string | null | undefined): string {
  let cleaned = String(value || "").trim();
  cleaned = cleaned.replace(EMPLOYMENT_TYPE_POLLUTION, "").trim();
  cleaned = cleaned.replace(/^[|:\-–—]+\s*/, "").trim();
  if (DATE_ONLY_FIELD.test(cleaned)) return "";
  if (/^(present|current|ongoing)$/i.test(cleaned)) return "";
  return cleaned;
}

function looksLikeLocationBullet(text: string): boolean {
  const t = text.trim().replace(/^[-•●○▪]\s*/, "");
  if (!t || t.length > 60) return false;
  if (/[.!?]$/.test(t)) return false;
  if (
    /\b(developed|built|designed|implemented|led|managed|created|worked|responsible|improved|optimized|shipped|owned|wrote|mentored|delivered|assisted|supported|engineered)\b/i.test(
      t
    )
  ) {
    return false;
  }
  if (t.split(/\s+/).length > 5) return false;
  return LOCATION_LIKE.test(t);
}

function sanitizeExperienceRecord(record: any): any {
  if (!record || typeof record !== "object") return record;
  const company = scrubEmploymentField(record.company);
  const titleKey = "job_title" in record ? "job_title" : "role";
  const title = scrubEmploymentField(record[titleKey]);
  let employmentType = normalizeEmploymentType(record.employment_type);
  const blob = `${record.company || ""} ${record[titleKey] || ""} ${record.description || ""}`;
  if (!employmentType && /full[- ]?time/i.test(blob)) employmentType = "Full-time";
  if (!employmentType && /intern|trainee|apprentice/i.test(blob)) employmentType = "Internship";

  let location = record.location || null;
  const responsibilities = Array.isArray(record.responsibilities)
    ? record.responsibilities.filter((r: string) => {
        const s = String(r || "").trim();
        if (!s) return false;
        if (looksLikeLocationBullet(s)) {
          if (!location) location = s.replace(/^[-•●○▪]\s*/, "").trim();
          return false;
        }
        return true;
      })
    : [];

  const { description: normDesc, bullets } = normalizeExperienceContent(
    record.description,
    responsibilities
  );

  return {
    ...record,
    company,
    [titleKey]: title,
    employment_type: employmentType,
    location,
    responsibilities: bullets,
    description: normDesc || null,
  };
}

/** Post-normalize AI/rule fields before persist (dates/URLs/employment type/skills). */
export function normalizeCanonicalFields(canonical: CanonicalResume): CanonicalResume {
  if (canonical.contact_information) {
    const c = canonical.contact_information;
    if (c.linkedin?.value) c.linkedin.value = normalizeAbsoluteUrl(c.linkedin.value);
    if (c.github?.value) c.github.value = normalizeAbsoluteUrl(c.github.value);
    if (c.portfolio?.value) c.portfolio.value = normalizeAbsoluteUrl(c.portfolio.value);
  }

  canonical.professional_experience = (canonical.professional_experience || []).map(sanitizeExperienceRecord);
  canonical.internship_experience = (canonical.internship_experience || []).map(sanitizeExperienceRecord);

  canonical.projects = (canonical.projects || []).map((proj: any) => {
    const technologies = Array.isArray(proj.technologies)
      ? proj.technologies
      : String(proj.technologies || "")
          .split(/[,;]/)
          .map((item: string) => item.trim())
          .filter(Boolean);
    const separated = separateProjectTechAndClient({
      bullets: projectNarrativeLines(proj),
      technologies,
      organization: proj.organization || null,
    });
    const stripLabels = (value: unknown): string | null => {
      if (typeof value !== "string" || !value.trim()) return null;
      const cleaned = separateProjectTechAndClient({
        bullets: value.split(/\n+|;\s+(?=[A-Z•])/),
      }).bullets;
      return cleaned.length ? cleaned.join("\n") : null;
    };
    return {
      ...proj,
      url: normalizeAbsoluteUrl(proj.url) || null,
      github_url: normalizeAbsoluteUrl(proj.github_url) || null,
      name: scrubEmploymentField(proj.name) || proj.name,
      technologies: separated.technologies,
      organization: separated.organization,
      implementation_details: stripLabels(proj.implementation_details),
      original_description: stripLabels(proj.original_description),
      candidate_contribution: stripLabels(proj.candidate_contribution),
    };
  });

  if (canonical.skills?.categorized) {
    const categorized = { ...canonical.skills.categorized };
    for (const [key, vals] of Object.entries(categorized)) {
      if (!Array.isArray(vals)) continue;
      categorized[key] = Array.from(
        new Set(vals.map((v) => String(v || "").trim()).filter(Boolean))
      );
    }
    canonical.skills.categorized = categorized;
  }

  return canonical;
}

export function convertExtractedToCanonical(
  extracted: AtsExtractedResume,
  metadata: ExtractionMetadata,
  rawText?: string
): CanonicalResume {
  const p = extracted.personal || ({} as any);
  const fullName = cleanCandidateName(
    p.fullName || [p.firstName, p.lastName].filter(Boolean).join(" ")
  );
  const locationStr = formatLocation(p.location);
  const portfolioUrl = p.portfolio || p.website || "";

  // Group experiences into internship vs professional
  const professional_experience: any[] = [];
  const internship_experience: any[] = [];

  for (const exp of extracted.experience || []) {
    const isIntern =
      String(exp.employmentType || "").toLowerCase() === "internship" ||
      /intern|trainee|apprentice/i.test(`${exp.jobTitle} ${exp.company}`);
    const isCurrent =
      typeof exp.isCurrent === "boolean"
        ? exp.isCurrent
        : /true/i.test(String(exp.isCurrent));
    const dates = [exp.startDate, exp.endDate || (isCurrent ? "Present" : "")]
      .filter(Boolean)
      .join(" - ");

    const record = sanitizeExperienceRecord({
      company: exp.company || "",
      job_title: exp.jobTitle || "",
      employment_type: exp.employmentType || (isIntern ? "internship" : null),
      location: formatLocation(exp.location) || null,
      dates: dates || null,
      duration: null,
      current_status: isCurrent,
      responsibilities: Array.isArray(exp.responsibilities) ? exp.responsibilities : [],
      technologies: Array.isArray(exp.technologies) ? exp.technologies : [],
      projects: [],
      achievements: Array.isArray(exp.achievements) ? exp.achievements : [],
      measurable_results: Array.isArray(exp.achievements) ? exp.achievements : [],
      description: exp.description || null,
    });

    if (isIntern) {
      internship_experience.push({
        company: record.company,
        role: record.job_title,
        dates: record.dates,
        duration: null,
        technologies: record.technologies,
        skills: [],
        responsibilities: record.responsibilities,
        contribution: null,
        projects: [],
        achievements: record.achievements,
        measurable_results: record.measurable_results,
        description: record.description,
      });
    } else {
      professional_experience.push(record);
    }
  }

  // Education
  const education = (extracted.education || []).map((edu) => {
    let cgpa: string | null = null;
    let percentage: string | null = null;
    if (edu.grade) {
      if (typeof edu.grade === "object") {
        const type = String((edu.grade as any).type || "").toUpperCase();
        const val = String((edu.grade as any).value || "").trim();
        if (val) {
          if (type.includes("PERCENT")) {
            percentage = val.endsWith("%") ? val : `${val}%`;
          } else {
            cgpa = val;
          }
        }
      } else {
        const gStr = String(edu.grade).trim();
        if (gStr.includes("%")) percentage = gStr;
        else cgpa = gStr;
      }
    }

    const isCurrentEdu =
      typeof edu.isCurrentlyStudying === "boolean"
        ? edu.isCurrentlyStudying
        : /true/i.test(String(edu.isCurrentlyStudying));

    return {
      institution: cleanInstitution(edu.institution),
      degree: edu.degree || null,
      field_of_study: edu.fieldOfStudy || null,
      specialization: null,
      university: null,
      location: formatLocation(edu.location) || null,
      start_date: edu.startDate || null,
      end_date: edu.endDate || null,
      graduation_year: edu.endDate ? edu.endDate.replace(/\D/g, "").slice(-4) || null : null,
      status: isCurrentEdu ? "In Progress" : null,
      cgpa,
      percentage,
      relevant_coursework: Array.isArray(edu.coursework) ? edu.coursework : null,
      academic_achievements: Array.isArray(edu.achievements) ? edu.achievements : null,
      honors: Array.isArray(edu.achievements) ? edu.achievements : null,
      other_details: edu.educationLevel ? `Level: ${edu.educationLevel}` : null,
    };
  });

  // Projects
  const projects = (extracted.projects || []).map((proj) => {
    const isOngoing =
      typeof proj.isOngoing === "boolean"
        ? proj.isOngoing
        : /true/i.test(String(proj.isOngoing));
    const dates = [proj.startDate, proj.endDate || (isOngoing ? "Ongoing" : "")]
      .filter(Boolean)
      .join(" - ");
    const url = proj.liveUrl || proj.demoUrl || null;
    const responsibilities = Array.isArray(proj.responsibilities)
      ? proj.responsibilities.filter((r): r is string => typeof r === "string" && Boolean(r.trim()))
      : [];
    const descriptionText = typeof proj.description === "string" ? proj.description.trim() : "";
    const joinedResponsibilities = responsibilities.length > 0 ? responsibilities.join("\n") : null;
    return {
      name: proj.title || "",
      organization: proj.organization || null,
      type: proj.role || null,
      objective: proj.role || null,
      problem_solved: null,
      candidate_contribution: responsibilities.length > 0 ? responsibilities.join("; ") : null,
      technologies: Array.isArray(proj.technologies) ? proj.technologies : [],
      frameworks: [],
      tools: [],
      implementation_details: joinedResponsibilities,
      architecture: null,
      technical_depth: null,
      results: Array.isArray(proj.achievements) ? proj.achievements.join("; ") : null,
      measurable_impact: Array.isArray(proj.achievements) ? proj.achievements.join("; ") : null,
      duration: dates || null,
      url,
      github_url: proj.githubUrl || null,
      // Safety: AI often leaves description empty and puts bullets only in responsibilities
      original_description: descriptionText || joinedResponsibilities,
      complexity: "basic" as const,
    };
  });

  // Certifications
  const certifications = (extracted.certifications || []).map((cert) => ({
    name: cert.name || "",
    issuer: cert.issuingOrganization || null,
    date: cert.issueDate || null,
    year: cert.issueDate ? cert.issueDate.replace(/\D/g, "").slice(-4) || null : null,
    credential_id: cert.credentialId || null,
    credential_url: cert.credentialUrl || null,
    description: cert.expiryDate ? `Expires: ${cert.expiryDate}` : null,
    related_skills: Array.isArray(cert.skills) ? cert.skills : [],
  }));

  // Achievements
  const achievements = (extracted.achievements || []).map((ach) => ({
    title: ach.title || "Achievement",
    type: null,
    organization: ach.organization || null,
    date: ach.date || null,
    description: ach.description || null,
    measurable_result: null,
    candidate_contribution: null,
  }));

  // Skills — preserve source grouping into the 13 extraction categories
  const rawSkillsObj = extracted.skills || {};
  const categorized = normalizeCategorizedSkills(rawSkillsObj as Record<string, string[]>);
  const normalized = Array.from(
    new Set(Object.values(categorized).flat().map((s) => s.trim()).filter(Boolean))
  );

  // Languages & Soft Skills as custom sections
  const custom_sections: any[] = [];
  if (Array.isArray(extracted.languages) && extracted.languages.length > 0) {
    custom_sections.push({
      id: "custom-sec-languages",
      title: "Languages",
      section_type: "bullets",
      items: extracted.languages.map((l) => `${l.language} (${l.proficiency})`.trim()),
      content: null,
    });
  }
  if (categorized.softSkills.length > 0) {
    custom_sections.push({
      id: "custom-sec-soft-skills",
      title: "Soft Skills",
      section_type: "skills",
      items: categorized.softSkills,
      content: null,
    });
  }

  const rawCanonical: CanonicalResume = {
    parser_metadata: {
      parser: "gemini",
      version: "1.0",
      extraction_status: metadata.extraction_status,
      source_text_length: metadata.source_text_length,
      page_count: metadata.page_count,
      warnings: metadata.warnings,
    },
    candidate: {
      candidate_type: professional_experience.length > 0 ? "experienced" : "fresher",
      candidate_type_evidence: `Extracted via ATS Schema: ${professional_experience.length} professional, ${internship_experience.length} internships, ${projects.length} projects.`,
    },
    contact_information: {
      full_name: { value: fullName || null, evidence: fullName || null, source: "header" },
      email: { value: p.email || null, evidence: p.email || null, source: "header" },
      phone: { value: p.phone || null, evidence: p.phone || null, source: "header" },
      linkedin: { value: p.linkedIn || null, evidence: p.linkedIn || null, source: "header" },
      github: { value: p.github || null, evidence: p.github || null, source: "header" },
      portfolio: { value: portfolioUrl || null, evidence: portfolioUrl || null, source: "header" },
      location: { value: locationStr || null, evidence: locationStr || null, source: "header" },
      website: p.website ? { value: p.website, evidence: p.website, source: "header" } : undefined,
      leetcode: p.leetcode ? { value: p.leetcode, evidence: p.leetcode, source: "header" } : undefined,
      hackerrank: p.hackerrank ? { value: p.hackerrank, evidence: p.hackerrank, source: "header" } : undefined,
      codeforces: p.codeforces ? { value: p.codeforces, evidence: p.codeforces, source: "header" } : undefined,
      codechef: p.codechef ? { value: p.codechef, evidence: p.codechef, source: "header" } : undefined,
      stackoverflow: p.stackoverflow ? { value: p.stackoverflow, evidence: p.stackoverflow, source: "header" } : undefined,
    },
    professional_summary: {
      raw_text: extracted.summary || null,
      professional_identity: p.jobTitle || null,
      technical_skills_mentioned: [],
      career_direction: null,
      target_role: p.jobTitle || null,
      specificity: extracted.summary ? "medium" : null,
      generic_statements: [],
    },
    skills: {
      categorized,
      normalized,
      evidence: normalized.map((s) => {
        const category =
          EXTRACTION_SKILL_KEY_LIST.find((key) => (categorized[key] || []).includes(s)) || "miscellaneous";
        return {
          skill: s,
          normalized_skill: s,
          category,
          evidence_level: "listed_only" as const,
          sources: [{ section: "skills", evidence: s }],
        };
      }),
    },
    education,
    internship_experience,
    professional_experience,
    projects,
    certifications,
    achievements,
    custom_sections,
    cross_section_evidence: [],
    missing_information: [],
    needsReview: !fullName,
  };

  return postProcessCanonicalResume(rawCanonical, metadata, rawText);
}

export function toCanonicalResume(
  res: any,
  metadata: ExtractionMetadata,
  rawText?: string
): CanonicalResume {
  if (!res) return convertLegacyToCanonical(rawText || "", metadata);
  if (res && "personal" in res && !("contact_information" in res)) {
    const normalized = normalizeExtractedResume(res);
    const canonical = convertExtractedToCanonical(normalized.resume, metadata, rawText);
    return applyStructuralNotes(canonical, normalized);
  }
  return res as CanonicalResume;
}

/**
 * Builds user prompt for resume parsing
 */
export function buildResumeUserPrompt(resumeText: string): string {
  return `Extract all structured information from the following resume text into canonical JSON.
CRITICAL MANDATORY INSTRUCTIONS:
1. READ ALL CONTENT WITHOUT LEAVING ANY PART OR ANY WORDS: Every word, bullet point, phrase, metric, and section from the resume text must be extracted and preserved without omission.
2. PRESERVE THE USER'S OWN SECTIONS AS THEY ARE:
   - If the resume has distinct sections (Non-Technical Skills, Courses, Relevant Coursework, Trainings, Publications, Volunteer, Academic Projects, Academic Experience, Leadership, Interests, etc.), DO NOT fold them into education, experience, or projects unless the PDF clearly nests them under one degree or job.
   - Capture each in "custom_sections" with the exact original title, section_type ("skills", "bullets", or "text"), and all items/content.
3. Extract candidate full name and direct contact details into contact_information.
4. Internships go to internship_experience only.
5. Technical skills go into skills.

--- RESUME TEXT START ---
${resumeText}
--- RESUME TEXT END ---`;
}


/**
 * Builds targeted second prompt when key sections were missing from first attempt
 */
export function buildTargetedSecondPrompt(rawText: string, missingParts: string[]): string {
  return `IMPORTANT RETRY: The initial resume extraction missed the following required information:
${missingParts.map((p) => `- ${p}`).join("\n")}

Please re-examine the resume text very carefully. Even if the sections have non-standard headings (like "Academic Background", "History", "Engagements", "Personal Projects"), or appear in columns, extract:
1. The missing information listed above.
2. Return strictly valid JSON conforming to the canonical resume schema with all fields populated wherever information exists.

--- RESUME TEXT START ---
${rawText}
--- RESUME TEXT END ---`;
}

/**
 * Extracts first non-contact, non-header line as fallback name
 */
export function extractFirstLineName(rawText: string): { name: string | null; rawLine: string | null } {
  if (!rawText || !rawText.trim()) return { name: null, rawLine: null };
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    // Skip if it contains email
    if (line.includes("@")) continue;
    // Skip if phone number or majority numbers
    if (/^(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}$/.test(line.replace(/\s+/g, ""))) continue;
    if (line.replace(/\D/g, "").length >= 7 && line.replace(/[^a-zA-Z]/g, "").length < 3) continue;
    // Skip if URL or link
    if (/^(?:https?:\/\/|www\.|linkedin\.com|github\.com)/i.test(line)) continue;
    // Skip if [Links: ...]
    if (/^\[Links:/i.test(line)) continue;
    // Skip if standard section header or meta title
    if (/^(?:resume|curriculum\s+vitae|cv|profile\s+summary|profile|summary|objective|career\s+objective|contact|contact\s+info|personal\s+details)$/i.test(line)) continue;

    const cleaned = cleanCandidateName(line);
    if (cleaned && cleaned.length >= 2) {
      return { name: cleaned, rawLine: line };
    }
  }
  return { name: null, rawLine: null };
}

/**
 * Checks which key sections are missing
 */
export function getMissingKeySections(canonical: CanonicalResume): string[] {
  const missing: string[] = [];
  const name = canonical.contact_information?.full_name?.value;
  if (!name || name.trim().length < 2) {
    missing.push("fullName (candidate personal name at top of resume)");
  }

  const hasEdu = (canonical.education || []).length > 0;
  const hasExp = (canonical.professional_experience || []).length > 0 || (canonical.internship_experience || []).length > 0;
  const hasProj = (canonical.projects || []).length > 0;

  if (!hasEdu && !hasExp && !hasProj) {
    missing.push("education records");
    missing.push("experience / internship records");
    missing.push("projects");
  } else {
    if (!hasEdu) missing.push("education records");
    if (!hasExp) missing.push("experience / internship records");
    if (!hasProj) missing.push("projects");
  }

  return missing;
}

/**
 * Merges newly found sections from targeted second call
 */
export function mergeMissingSections(primary: CanonicalResume, secondary: CanonicalResume): void {
  // Candidate Name
  if (!primary.contact_information?.full_name?.value && secondary.contact_information?.full_name?.value) {
    if (!primary.contact_information) primary.contact_information = {};
    primary.contact_information.full_name = secondary.contact_information.full_name;
  }

  // Education
  if ((!primary.education || primary.education.length === 0) && secondary.education && secondary.education.length > 0) {
    primary.education = secondary.education;
  }

  // Experience
  if (
    (!primary.professional_experience || primary.professional_experience.length === 0) &&
    secondary.professional_experience && secondary.professional_experience.length > 0
  ) {
    primary.professional_experience = secondary.professional_experience;
  }
  if (
    (!primary.internship_experience || primary.internship_experience.length === 0) &&
    secondary.internship_experience && secondary.internship_experience.length > 0
  ) {
    primary.internship_experience = secondary.internship_experience;
  }

  // Projects
  if ((!primary.projects || primary.projects.length === 0) && secondary.projects && secondary.projects.length > 0) {
    primary.projects = secondary.projects;
  }
}

/**
 * Extracts non-standard custom sections (like Non-Technical Skills, Volunteer, Publications, Hobbies, etc.)
 * directly from raw text so nothing is lost or flattened into normal body content.
 */
function isProseCustomSectionTitle(title: string): boolean {
  return /publications?|papers?|research|patents?/i.test(title);
}

/** Join fragmented publication items into one paragraph (PDF wrap / bad AI bullets). */
export function coalescePublicationSections(
  sections: CanonicalCustomSection[]
): CanonicalCustomSection[] {
  return (sections || []).map((sec, idx) => {
    if (!sec || !isProseCustomSectionTitle(sec.title || "")) {
      return {
        ...sec,
        id: sec.id || `custom-sec-${idx + 1}`,
      };
    }
    const fromItems = Array.isArray(sec.items)
      ? sec.items.map((i) => String(i || "").trim()).filter(Boolean)
      : [];
    const existingContent = sec.content ? String(sec.content).trim() : "";
    const joined =
      existingContent ||
      fromItems.join(" ").replace(/\s{2,}/g, " ").trim();
    return {
      id: sec.id || `custom-sec-${idx + 1}`,
      title: sec.title,
      section_type: "text" as const,
      items: [],
      content: joined || null,
    };
  });
}

function titleMatches(a: string, b: string): boolean {
  return a.toLowerCase().trim() === b.toLowerCase().trim();
}

/** When the PDF has a Courses heading, pull coursework blobs out of education into custom_sections. */
export function reconcileMisplacedCoursework(canonical: CanonicalResume, rawText: string): void {
  if (!rawText?.trim()) return;
  const rawHasCourses = /\n\s*#?\s*courses?\s*(?:[:\-–—]|$)/im.test(rawText) ||
    /\n\s*#?\s*relevant coursework\s*(?:[:\-–—]|$)/im.test(rawText);
  if (!rawHasCourses) return;

  if (!Array.isArray(canonical.custom_sections)) canonical.custom_sections = [];
  let coursesSec = canonical.custom_sections.find((s) => isCoursesSectionTitle(s.title));
  const collected: string[] = [];

  for (const edu of canonical.education || []) {
    const coursework = (edu as { relevant_coursework?: string[] | null }).relevant_coursework;
    if (Array.isArray(coursework) && coursework.length > 0) {
      collected.push(...coursework.map((c) => String(c).trim()).filter(Boolean));
      (edu as { relevant_coursework?: string[] | null }).relevant_coursework = [];
    }
  }

  if (collected.length === 0) return;

  if (!coursesSec) {
    coursesSec = {
      id: `custom-sec-${canonical.custom_sections.length + 1}`,
      title: "Courses",
      section_type: "bullets",
      items: Array.from(new Set(collected)),
      content: null,
    };
    canonical.custom_sections.push(coursesSec);
    return;
  }

  const merged = Array.from(new Set([...(coursesSec.items || []), ...collected]));
  coursesSec.items = merged;
  coursesSec.section_type = coursesSec.section_type || "bullets";
}

export function appendSectionFidelityWarnings(canonical: CanonicalResume, rawText: string): void {
  const headings = findHeadingsInRawText(rawText);
  if (headings.length === 0) return;

  const mapped = new Set<string>();
  if ((canonical.education || []).length > 0) mapped.add("education");
  if ((canonical.professional_experience || []).length > 0 || (canonical.internship_experience || []).length > 0) {
    mapped.add("experience");
  }
  if ((canonical.projects || []).length > 0) mapped.add("projects");
  if ((canonical.skills?.normalized || []).length > 0) mapped.add("skills");
  for (const cs of canonical.custom_sections || []) {
    if (cs?.title) mapped.add(cs.title.toLowerCase());
  }

  const warnings = canonical.parser_metadata?.warnings ? [...canonical.parser_metadata.warnings] : [];

  for (const heading of headings) {
    const key = heading.toLowerCase();
    if (/^(experience|work experience|professional experience|employment)/i.test(heading)) {
      if (!mapped.has("experience")) {
        warnings.push(`Section heading "${heading}" was detected in the PDF but may not be fully captured in experience.`);
      }
      continue;
    }
    if (/^(education|academic)/i.test(heading) && !mapped.has("education")) {
      warnings.push(`Section heading "${heading}" was detected in the PDF but may not be fully captured in education.`);
      continue;
    }
    if (/^projects?/i.test(heading) && !mapped.has("projects")) {
      warnings.push(`Section heading "${heading}" was detected in the PDF but may not be fully captured in projects.`);
      continue;
    }
    if (isCoursesSectionTitle(heading) || /publication|volunteer|leadership|course/i.test(heading)) {
      const found = (canonical.custom_sections || []).some((cs) => titleMatches(cs.title, heading) || isCoursesSectionTitle(cs.title) && isCoursesSectionTitle(heading));
      if (!found) {
        warnings.push(`Section heading "${heading}" should appear under Additional sections — verify after review.`);
      }
    }
  }

  if (warnings.length === 0) return;
  if (!canonical.parser_metadata) {
    canonical.parser_metadata = {
      parser: "unknown",
      version: "1.0",
      extraction_status: "partial",
      source_text_length: rawText.length,
      page_count: 1,
      warnings: [],
    };
  }
  const prior = Array.isArray(canonical.parser_metadata.warnings) ? canonical.parser_metadata.warnings : [];
  canonical.parser_metadata.warnings = Array.from(new Set([...prior, ...warnings]));
}

export function extractCustomSectionsFromRawText(rawText: string): CanonicalCustomSection[] {
  if (!rawText || !rawText.trim()) return [];

  const lines = rawText.split(/\r?\n/).map((l) => l.trim());
  const customSections: CanonicalCustomSection[] = [];

  let currentTitle: string | null = null;
  let currentItems: string[] = [];
  let currentContentLines: string[] = [];
  let proseMode = false;

  const flushCurrent = () => {
    if (currentTitle && (currentItems.length > 0 || currentContentLines.length > 0)) {
      const isSkillType = /skill|competenc/i.test(currentTitle);
      if (proseMode || isProseCustomSectionTitle(currentTitle)) {
        const paragraph = [
          ...currentContentLines,
          ...currentItems,
        ]
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" ")
          .replace(/\s{2,}/g, " ")
          .trim();
        customSections.push({
          id: `custom-sec-${customSections.length + 1}`,
          title: currentTitle,
          section_type: "text",
          items: [],
          content: paragraph || null,
        });
      } else {
        customSections.push({
          id: `custom-sec-${customSections.length + 1}`,
          title: currentTitle,
          section_type: isSkillType ? "skills" : currentItems.length > 0 ? "bullets" : "text",
          items: currentItems,
          content: currentContentLines.length > 0 ? currentContentLines.join("\n") : null,
        });
      }
    }
    currentTitle = null;
    currentItems = [];
    currentContentLines = [];
    proseMode = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const customMatch = line.match(CUSTOM_HEADER_REGEX);
    if (customMatch) {
      flushCurrent();
      const rawTitle = customMatch[1].trim();
      currentTitle = rawTitle.replace(/\b\w/g, (c) => c.toUpperCase());
      proseMode = isProseCustomSectionTitle(currentTitle);
      continue;
    }

    if (matchStandardSectionHeader(line)) {
      flushCurrent();
      continue;
    }

    if (currentTitle) {
      if (proseMode) {
        // Keep citation as continuous prose — never bulletize PDF-wrapped lines.
        const clean = line.replace(/^[•\-\*]\s*/, "").trim();
        if (clean) currentContentLines.push(clean);
        continue;
      }
      if (/^[•\-\*]\s*/.test(line)) {
        const cleanBullet = line.replace(/^[•\-\*]\s*/, "").trim();
        if (cleanBullet) currentItems.push(cleanBullet);
      } else if (line.includes(",") || line.includes("|") || line.includes("•")) {
        const parts = line.split(/[,|•]/).map((p) => p.trim()).filter(Boolean);
        if (parts.length > 1) {
          currentItems.push(...parts);
        } else {
          currentItems.push(line);
        }
      } else if (line.length < 80) {
        currentItems.push(line);
      } else {
        currentContentLines.push(line);
      }
    }
  }

  flushCurrent();
  return coalescePublicationSections(customSections);
}

/**
 * Normalizes and post-processes validated canonical resume
 */
export function postProcessCanonicalResume(
  canonical: CanonicalResume,
  metadata: ExtractionMetadata,
  rawText?: string
): CanonicalResume {
  if (canonical.parser_metadata?.parser?.startsWith("v2")) {
    return canonical;
  }

  // Update parser metadata
  canonical.parser_metadata = {
    parser: canonical.parser_metadata?.parser || "rule_fallback",
    version: "1.0",
    extraction_status: metadata.extraction_status,
    source_text_length: metadata.source_text_length,
    page_count: metadata.page_count,
    warnings: metadata.warnings,
  };

  // Backfill contact information deterministically if missing or incomplete
  if (rawText) {
    const fallback = parseResumeText(rawText);
    if (!canonical.contact_information) {
      canonical.contact_information = {};
    }
    const contact = canonical.contact_information;

    // Clean candidate name if already present
    if (contact.full_name?.value) {
      const cleaned = cleanCandidateName(contact.full_name.value);
      contact.full_name.value = cleaned;
    }

    // Backfill full_name if still missing or invalid
    if (!contact.full_name?.value || contact.full_name.value.trim().length <= 1) {
      const firstLineFallback = extractFirstLineName(rawText);
      if (firstLineFallback.name) {
        contact.full_name = {
          value: firstLineFallback.name,
          evidence: firstLineFallback.rawLine || firstLineFallback.name,
          source: "first_line_fallback",
        };
        canonical.needsReview = true;
      } else if (fallback.personal?.fullName) {
        const cleanedLegacy = cleanCandidateName(fallback.personal.fullName);
        if (cleanedLegacy) {
          contact.full_name = {
            value: cleanedLegacy,
            evidence: fallback.personal.fullName,
            source: "header_fallback",
          };
          canonical.needsReview = true;
        }
      }
    }

    // Backfill email if missing or invalid
    if (!contact.email?.value || !contact.email.value.includes("@")) {
      if (fallback.personal?.email) {
        contact.email = {
          value: fallback.personal.email,
          evidence: fallback.personal.email,
          source: "header_fallback",
        };
      }
    }

    // Backfill phone if missing or invalid
    if (!contact.phone?.value || contact.phone.value.replace(/\D/g, "").length < 7) {
      if (fallback.personal?.phone) {
        contact.phone = {
          value: fallback.personal.phone,
          evidence: fallback.personal.phone,
          source: "header_fallback",
        };
      }
    }

    // Backfill linkedin
    if (!contact.linkedin?.value && fallback.personal?.linkedin) {
      contact.linkedin = {
        value: fallback.personal.linkedin,
        evidence: fallback.personal.linkedin,
        source: "header_fallback",
      };
    }

    // Backfill github
    if (!contact.github?.value && fallback.personal?.github) {
      contact.github = {
        value: fallback.personal.github,
        evidence: fallback.personal.github,
        source: "header_fallback",
      };
    }

    // Backfill portfolio
    if (!contact.portfolio?.value && fallback.personal?.portfolio) {
      contact.portfolio = {
        value: fallback.personal.portfolio,
        evidence: fallback.personal.portfolio,
        source: "header_fallback",
      };
    }

    // Backfill location
    if (!contact.location?.value && fallback.personal?.location) {
      contact.location = {
        value: fallback.personal.location,
        evidence: fallback.personal.location,
        source: "header_fallback",
      };
    }
  }

  // Sanitize professional_summary: only remove standalone contact header lines (e.g. pure email or phone lines)
  if (canonical.professional_summary?.raw_text) {
    const raw = canonical.professional_summary.raw_text.trim();
    // If it's a real paragraph with descriptive prose, keep it intact!
    const isProse = raw.length > 80 && /\b(experience|developer|engineer|specialist|skilled|motivated|passionate|delivering|designing|proficient|building|expertise)\b/i.test(raw);
    if (!isProse) {
      const isPureContact =
        raw.length < 100 &&
        (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(raw) ||
         /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/.test(raw));
      if (isPureContact) {
        canonical.professional_summary.raw_text = null;
      }
    }
  }

  // 1. Normalize Education records
  canonical.education = (canonical.education || []).map((edu) => {
    const normalized = normalizeEducation({
      degree: edu.degree,
      fieldOfStudy: edu.field_of_study || edu.specialization,
      institution: cleanInstitution(edu.institution),
      university: edu.university,
      location: edu.location,
      startDate: edu.start_date,
      endDate: edu.end_date,
      graduationYear: edu.graduation_year,
      cgpa: edu.cgpa,
      percentage: edu.percentage,
      relevantCoursework: edu.relevant_coursework,
      honors: edu.honors,
    });

    return {
      degree: normalized.degree,
      specialization: edu.specialization || null,
      field_of_study: normalized.fieldOfStudy,
      institution: cleanInstitution(normalized.institution),
      university: edu.university || null,
      location: normalized.location,
      start_date: normalized.startDate,
      end_date: normalized.endDate,
      graduation_year: normalized.graduationYear,
      status: edu.status || null,
      cgpa: normalized.cgpa,
      percentage: normalized.percentage,
      relevant_coursework: edu.relevant_coursework || (normalized.relevantCoursework ? [normalized.relevantCoursework] : null),
      academic_achievements: edu.academic_achievements || null,
      honors: edu.honors || (normalized.honors ? [normalized.honors] : null),
      other_details: edu.other_details || null,
    };
  });

  // 2. Promote any internship records that are actually full-time employment or permanent roles
  const promotedToProf: any[] = [];
  const keptInternships: any[] = [];

  (canonical.internship_experience || []).forEach((item) => {
    const combinedStr = `${item.role || ""} ${item.company || ""} ${item.description || ""} ${(item.responsibilities || []).join(" ")}`;
    const isFullTime = /full[- ]?time/i.test(combinedStr);
    const hasPermanentTitle = /(?:junior\s+)?software\s+engineer|\bfull[- ]?stack\b|\bdeveloper\b|\bconsultant\b|\banalyst\b/i.test(item.role || "") && !/internship|intern$/i.test((item.role || "").trim());

    if (isFullTime || hasPermanentTitle) {
      let cleanTitle = (item.role || "")
        .replace(/\s*\/\s*trainee\s*intern/i, "")
        .replace(/\s*\(intern\)/i, "")
        .trim();
      if (!/full[- ]?time/i.test(cleanTitle) && isFullTime) {
        cleanTitle = `${cleanTitle} (Full-Time)`;
      }

      promotedToProf.push({
        company: item.company || "",
        job_title: cleanTitle,
        employment_type: "full-time",
        location: null,
        dates: item.dates || null,
        duration: item.duration || null,
        current_status: /present|current/i.test(item.dates || "") || Boolean(combinedStr.match(/present|current/i)),
        responsibilities: item.responsibilities || [],
        technologies: item.technologies || [],
        projects: item.projects || [],
        achievements: item.achievements || [],
        measurable_results: item.measurable_results || [],
        description: item.description || null,
      });
    } else {
      keptInternships.push(item);
    }
  });

  if (promotedToProf.length > 0) {
    canonical.professional_experience = [
      ...(canonical.professional_experience || []),
      ...promotedToProf,
    ];
    canonical.internship_experience = keptInternships;
  }

  // 3. Candidate Classification Inference based on canonical data
  const expCount = (canonical.professional_experience || []).length;
  const internCount = (canonical.internship_experience || []).length;
  const projCount = (canonical.projects || []).length;

  if (expCount > 0) {
    canonical.candidate.candidate_type = "experienced";
    canonical.candidate.candidate_type_evidence = `Candidate has ${expCount} professional employment record(s) (${internCount} internships, ${projCount} projects). Treated as experienced professional.`;
  } else {
    canonical.candidate.candidate_type = "fresher";
    canonical.candidate.candidate_type_evidence = `Candidate has no full-time professional experience records (${internCount} internships, ${projCount} projects). Evaluated on project depth, skills, and coursework.`;
  }

  // 4. Custom Sections Preservation (e.g. Non-Technical Skills, Volunteer, Publications, etc.):
  if (!Array.isArray(canonical.custom_sections)) {
    canonical.custom_sections = [];
  }

  canonical.custom_sections = coalescePublicationSections(
    canonical.custom_sections
      .filter((sec) => sec && sec.title && (sec.items?.length > 0 || sec.content))
      .map((sec, idx) => ({
        id: sec.id || `custom-sec-${idx + 1}`,
        title: sec.title.trim(),
        section_type: sec.section_type || "bullets",
        items: Array.isArray(sec.items) ? sec.items.map((i) => String(i).trim()).filter(Boolean) : [],
        content: sec.content ? String(sec.content).trim() : null,
      }))
  );

  // Backfill any custom or non-technical sections found in the raw text that were missed
  if (rawText) {
    const extractedCustom = extractCustomSectionsFromRawText(rawText);
    for (const ec of extractedCustom) {
      const existingIdx = canonical.custom_sections.findIndex(
        (cs) => cs.title.toLowerCase().trim() === ec.title.toLowerCase().trim()
      );
      if (existingIdx < 0) {
        canonical.custom_sections.push(ec);
        continue;
      }
      // Prefer prose paragraph for publications when AI stored fragmented bullets
      if (isProseCustomSectionTitle(ec.title)) {
        const existing = canonical.custom_sections[existingIdx];
        const existingWeak =
          (!existing.content || existing.content.trim().length < 40) &&
          (existing.items?.length || 0) > 1;
        if (existingWeak && ec.content) {
          canonical.custom_sections[existingIdx] = ec;
        }
      }
    }
    canonical.custom_sections = coalescePublicationSections(canonical.custom_sections);
    reconcileMisplacedCoursework(canonical, rawText);
    appendSectionFidelityWarnings(canonical, rawText);
  }

  // Ensure non-technical or soft skills in skills.categorized have their own section preserved
  const softOrNonTech = [
    ...(canonical.skills?.categorized?.["non_technical_skills"] || []),
    ...(canonical.skills?.categorized?.["Non-Technical Skills"] || []),
    ...(canonical.skills?.categorized?.["soft_skills"] || []),
    ...(canonical.skills?.categorized?.["Soft Skills"] || []),
  ];
  if (softOrNonTech.length > 0) {
    const hasNonTechSec = canonical.custom_sections.some((cs) =>
      /non[- ]?technical|soft skills/i.test(cs.title)
    );
    if (!hasNonTechSec) {
      canonical.custom_sections.push({
        id: `custom-sec-${canonical.custom_sections.length + 1}`,
        title: "Non-Technical Skills",
        section_type: "skills",
        items: Array.from(new Set(softOrNonTech)),
        content: null,
      });
    }
  }

  return normalizeCanonicalFields(canonical);
}

/**
 * Fallback: Maps rule-based parser output to CanonicalResume JSON
 */
export function convertLegacyToCanonical(
  legacyText: string,
  metadata: ExtractionMetadata,
  embeddedLinks: string[] = []
): CanonicalResume {
  const parsed = parseResumeText(legacyText, embeddedLinks);

  // Group internships vs experiences
  const internshipRecords: any[] = [];
  const professionalRecords: any[] = [];

  parsed.experiences.forEach((exp) => {
    const combined = `${exp.jobTitle} ${exp.company} ${exp.description || ""}`;
    const isFullTime = /full[- ]?time/i.test(combined);
    const hasPermanentTitle = /(?:junior\s+)?software\s+engineer|\bfull[- ]?stack\b|\bdeveloper\b|\bconsultant\b|\banalyst\b/i.test(exp.jobTitle) && !/internship|intern$/i.test(exp.jobTitle.trim());
    const isIntern = /intern|trainee|apprentice/i.test(`${exp.jobTitle} ${exp.company}`) && !isFullTime && !hasPermanentTitle;

    if (isIntern) {
      internshipRecords.push({
        company: exp.company,
        role: exp.jobTitle,
        dates: [exp.startDate, exp.endDate].filter(Boolean).join(" - ") || null,
        duration: null,
        technologies: [],
        skills: [],
        responsibilities: responsibilityLines(exp.description),
        contribution: null,
        projects: [],
        achievements: [],
        measurable_results: [],
        description: exp.description || null,
      });
    } else {
      let cleanTitle = exp.jobTitle
        .replace(/\s*\/\s*trainee\s*intern/i, "")
        .replace(/\s*\(intern\)/i, "")
        .trim();
      if (!/full[- ]?time/i.test(cleanTitle) && isFullTime) {
        cleanTitle = `${cleanTitle} (Full-Time)`;
      }

      professionalRecords.push({
        company: exp.company,
        job_title: cleanTitle || exp.jobTitle,
        employment_type: isFullTime ? "full-time" : null,
        location: exp.location || null,
        dates: [exp.startDate, exp.endDate].filter(Boolean).join(" - ") || null,
        duration: null,
        current_status: exp.currentlyWorking || null,
        responsibilities: responsibilityLines(exp.description),
        technologies: [],
        projects: [],
        achievements: [],
        measurable_results: [],
        description: exp.description || null,
      });
    }
  });

  const educationRecords = parsed.education.map((edu) => {
    const norm = normalizeEducation({
      degree: edu.degree,
      fieldOfStudy: edu.fieldOfStudy,
      institution: cleanInstitution(edu.institution),
      startDate: edu.startDate,
      endDate: edu.endDate,
      cgpa: edu.gpa,
      location: edu.location,
    });
    return {
      degree: norm.degree,
      specialization: null,
      field_of_study: norm.fieldOfStudy,
      institution: cleanInstitution(norm.institution),
      university: null,
      location: norm.location,
      start_date: norm.startDate,
      end_date: norm.endDate,
      graduation_year: norm.graduationYear,
      status: null,
      cgpa: norm.cgpa,
      percentage: norm.percentage,
      relevant_coursework: null,
      academic_achievements: null,
      honors: null,
      other_details: null,
    };
  });

  const rawName = cleanCandidateName(parsed.personal.fullName);
  const firstLine = extractFirstLineName(legacyText);
  const finalName = rawName || firstLine.name;

  const rawCanonical: CanonicalResume = {
    parser_metadata: {
      parser: "rule_fallback",
      version: "1.0",
      extraction_status: metadata.extraction_status,
      source_text_length: metadata.source_text_length,
      page_count: metadata.page_count,
      warnings: [...metadata.warnings, "Processed using deterministic rule-based fallback parser."],
    },
    candidate: {
      candidate_type: professionalRecords.length > 0 ? "experienced" : "fresher",
      candidate_type_evidence: `Evaluated via rule fallback: ${professionalRecords.length} professional jobs, ${internshipRecords.length} internships.`,
    },
    contact_information: {
      full_name: { value: finalName || null, evidence: finalName || null, source: "header" },
      email: { value: parsed.personal.email || null, evidence: parsed.personal.email || null, source: "header" },
      phone: { value: parsed.personal.phone || null, evidence: parsed.personal.phone || null, source: "header" },
      linkedin: { value: parsed.personal.linkedin || null, evidence: parsed.personal.linkedin || null, source: "header" },
      github: { value: parsed.personal.github || null, evidence: parsed.personal.github || null, source: "header" },
      portfolio: { value: parsed.personal.portfolio || null, evidence: parsed.personal.portfolio || null, source: "header" },
      location: { value: parsed.personal.location || null, evidence: parsed.personal.location || null, source: "header" },
    },
    professional_summary: {
      raw_text: parsed.summary || null,
      professional_identity: parsed.personal.professionalTitle || null,
      technical_skills_mentioned: [],
      career_direction: null,
      target_role: parsed.personal.professionalTitle || null,
      specificity: parsed.summary ? "medium" : null,
      generic_statements: [],
    },
    skills: {
      categorized: normalizeCategorizedSkills(
        parsed.skills.reduce<Record<string, string[]>>((acc, s) => {
          const c = normalizeExtractionSkillCategory(s.category);
          if (!acc[c]) acc[c] = [];
          acc[c].push(s.name);
          return acc;
        }, {})
      ),
      normalized: parsed.skills.map((s) => s.name),
      evidence: parsed.skills.map((s) => ({
        skill: s.name,
        normalized_skill: s.name,
        category: normalizeExtractionSkillCategory(s.category),
        evidence_level: "listed_only" as const,
        sources: [{ section: "skills", evidence: s.name }],
      })),
    },
    education: educationRecords,
    internship_experience: internshipRecords,
    professional_experience: professionalRecords,
    projects: parsed.projects.map((p) => ({
      name: p.name,
      organization: p.organization || null,
      type: null,
      objective: null,
      problem_solved: null,
      candidate_contribution: null,
      technologies: p.technologies ? p.technologies.split(/[,;]/).map((t) => t.trim()) : [],
      frameworks: [],
      tools: [],
      implementation_details: null,
      architecture: null,
      technical_depth: null,
      results: null,
      measurable_impact: null,
      duration: null,
      url: null,
      original_description: p.description || null,
      complexity: "basic",
    })),
    certifications: parsed.certifications.map((c) => ({
      name: c.name,
      issuer: c.issuer || null,
      date: null,
      year: null,
      credential_id: null,
      credential_url: null,
      description: null,
      related_skills: [],
    })),
    achievements: (parsed.achievements || []).map((a) => ({
      title: a.title,
      type: null,
      organization: a.organization || null,
      date: null,
      description: a.description || null,
      measurable_result: null,
      candidate_contribution: null,
    })),
    custom_sections: legacyText.trim() ? extractCustomSectionsFromRawText(legacyText) : [],
    cross_section_evidence: [],
    missing_information: [],
    needsReview: !finalName || (!rawName && Boolean(firstLine.name)),
  };

  const processed = postProcessCanonicalResume(rawCanonical, metadata, legacyText);
  const structuralWarnings: string[] = [];
  const employment = [...(processed.professional_experience || []), ...(processed.internship_experience || [])];
  for (const entry of employment) {
    const title = ("job_title" in entry ? entry.job_title : entry.role) || "";
    const company = entry.company || "";
    const dates = entry.dates || "";
    if (!company || !dates) {
      structuralWarnings.push(`Employment entry "${title || company || "untitled"}" is missing ${!company ? "a company" : "dates"}.`);
    }
  }
  for (const project of processed.projects || []) {
    if (isProjectFragmentTitle(project.name || "")) {
      structuralWarnings.push(`Project "${project.name || "untitled"}" needs a real title.`);
    }
  }
  if (parsed.unmatchedText?.length) {
    processed.unmatched_text = [...(processed.unmatched_text || []), ...parsed.unmatchedText];
  }
  if (structuralWarnings.length > 0) {
    processed.needsReview = true;
    if (processed.parser_metadata) {
      processed.parser_metadata.warnings = [...(processed.parser_metadata.warnings || []), ...structuralWarnings];
    }
  }
  return processed;
}

/**
 * Main Grok Resume Parser entrypoint
 * Tries Grok first without text truncation.
 * If key sections or fullName missing, does 1 targeted second call.
 * If Grok errors, times out, or returns invalid JSON on both attempts, falls back to Gemini.
 * If Gemini also fails or neither is configured, falls back to rule parser with first-line fallback.
 */
export type ResumeParserUsed = "gemini" | "groq" | "rule_fallback";

/** Accept provider JSON loosely; normalize + CanonicalResume Zod gate below. */
const ProviderExtractionLooseSchema = z.union([
  ParserExtractionResultSchema,
  z.record(z.string(), z.unknown()),
]);

/** True when resume text likely contains a section the AI left empty. */
export function rawTextSuggestsSection(
  rawText: string,
  kind: "education" | "projects" | "experience"
): boolean {
  if (kind === "education") {
    return /\b(education|academic background|academics|qualifications)\b/i.test(rawText);
  }
  if (kind === "projects") {
    return /\b(projects?|personal projects?|academic projects?)\b/i.test(rawText);
  }
  return /\b(experience|work experience|professional experience|employment|internship)\b/i.test(rawText);
}

function projectHasNarrative(p: any): boolean {
  const bullets = Array.isArray(p?.responsibilities) ? p.responsibilities.filter(Boolean) : [];
  const impl = String(p?.implementation_details || "").trim();
  const desc = String(p?.original_description || p?.description || "").trim();
  return bullets.length > 0 || impl.length > 40 || desc.length > 40;
}

export function projectsLackNarratives(canonical: CanonicalResume): boolean {
  const projects = canonical.projects || [];
  if (projects.length === 0) return false;
  const lacking = projects.filter((p) => !projectHasNarrative(p)).length;
  return lacking >= Math.ceil(projects.length / 2);
}

export function isIncompleteExtraction(canonical: CanonicalResume, rawText: string): boolean {
  const eduMissing = (canonical.education || []).length === 0 && rawTextSuggestsSection(rawText, "education");
  const projMissing = (canonical.projects || []).length === 0 && rawTextSuggestsSection(rawText, "projects");
  const expMissing =
    (canonical.professional_experience || []).length === 0 &&
    (canonical.internship_experience || []).length === 0 &&
    rawTextSuggestsSection(rawText, "experience");
  const sparseProjects =
    rawTextSuggestsSection(rawText, "projects") && projectsLackNarratives(canonical);
  return (
    eduMissing ||
    projMissing ||
    expMissing ||
    sparseProjects ||
    !canonical.contact_information?.full_name?.value
  );
}

function mergeSparseExperienceBullets(primary: CanonicalResume, rule: CanonicalResume): void {
  const ruleJobs = [
    ...(rule.professional_experience || []).map((j) => ({ kind: "pro" as const, job: j })),
    ...(rule.internship_experience || []).map((j) => ({ kind: "intern" as const, job: j })),
  ];
  const fillList = (list: any[], useRole: boolean) => {
    for (const entry of list) {
      const bullets = Array.isArray(entry.responsibilities) ? entry.responsibilities : [];
      const desc = String(entry.description || "").trim();
      if (bullets.length > 0 || desc.length > 40) continue;
      const title = String(useRole ? entry.role || entry.job_title || "" : entry.job_title || "").toLowerCase();
      const company = String(entry.company || "").toLowerCase();
      const match = ruleJobs.find(({ job }) => {
        const rt = String(("job_title" in job ? job.job_title : job.role) || "").toLowerCase();
        const rc = String(job.company || "").toLowerCase();
        return (company && rc && (rc.includes(company) || company.includes(rc))) ||
          (title && rt && (rt.includes(title) || title.includes(rt)));
      });
      if (!match) continue;
      const rb = Array.isArray(match.job.responsibilities) ? match.job.responsibilities : [];
      const rd = String(match.job.description || "").trim();
      if (rb.length > 0) entry.responsibilities = rb;
      else if (rd) {
        entry.description = rd;
        entry.responsibilities = rd
          .split(/\n+/)
          .map((l: string) => l.replace(/^[•●\-\*]\s*/, "").trim())
          .filter(Boolean);
      }
    }
  };
  fillList(primary.professional_experience || [], false);
  fillList(primary.internship_experience || [], true);

  // Same-company empty shell (e.g. empty Trainee Intern next to filled Junior SE at AIdeas)
  const allJobs = [
    ...(primary.professional_experience || []).map((j) => ({ bucket: "pro" as const, job: j })),
    ...(primary.internship_experience || []).map((j) => ({ bucket: "intern" as const, job: j })),
  ];
  for (const { job } of allJobs) {
    const bullets = Array.isArray(job.responsibilities) ? job.responsibilities : [];
    const desc = String(job.description || "").trim();
    if (bullets.length > 0 || desc.length > 40) continue;
    const company = String(job.company || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!company) continue;
    const sibling = allJobs.find(({ job: other }) => {
      if (other === job) return false;
      const oc = String(other.company || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!oc || (!oc.includes(company) && !company.includes(oc))) return false;
      const ob = Array.isArray(other.responsibilities) ? other.responsibilities : [];
      return ob.length > 0 || String(other.description || "").trim().length > 40;
    });
    if (!sibling) continue;
    job.responsibilities = [...(sibling.job.responsibilities || [])];
    if (!job.description && sibling.job.description) job.description = sibling.job.description;
  }
}

function mergeSparseProjectNarratives(primary: CanonicalResume, rule: CanonicalResume): void {
  const ruleProjects = rule.projects || [];
  if (!ruleProjects.length) return;
  for (const proj of primary.projects || []) {
    if (projectHasNarrative(proj)) continue;
    const name = String(proj.name || "").toLowerCase();
    if (!name) continue;
    const match = ruleProjects.find((rp) => {
      const rn = String(rp.name || "").toLowerCase();
      return rn && (name.includes(rn) || rn.includes(name) || name.split(/\s+/)[0] === rn.split(/\s+/)[0]);
    });
    if (!match) continue;
    const matchAny = match as any;
    const projAny = proj as any;
    const rd = String(match.original_description || matchAny.description || match.implementation_details || "").trim();
    const rb = Array.isArray(matchAny.responsibilities) ? matchAny.responsibilities.filter(Boolean) : [];
    if (rb.length > 0) {
      projAny.responsibilities = rb;
      proj.implementation_details = rb.join("\n");
    } else if (rd) {
      const lines = rd
        .split(/\n+/)
        .map((l) => l.replace(/^[•●\-\*]\s*/, "").trim())
        .filter(Boolean);
      projAny.responsibilities = lines;
      proj.implementation_details = lines.join("\n");
      proj.original_description = proj.original_description || rd;
    }
    if ((!proj.technologies || proj.technologies.length === 0) && match.technologies?.length) {
      proj.technologies = match.technologies;
    }
  }
}

/** Fill empty edu/projects/exp bullets from rule parser without overwriting filled AI fields. */
export function mergeRuleBackfill(primary: CanonicalResume, rule: CanonicalResume): CanonicalResume {
  mergeMissingSections(primary, rule);
  mergeSparseExperienceBullets(primary, rule);
  mergeSparseProjectNarratives(primary, rule);
  if ((!primary.custom_sections || primary.custom_sections.length === 0) && rule.custom_sections?.length) {
    primary.custom_sections = rule.custom_sections;
  } else if (rule.custom_sections?.length) {
    for (const sec of rule.custom_sections) {
      const idx = (primary.custom_sections || []).findIndex(
        (c) => c.title.toLowerCase().trim() === sec.title.toLowerCase().trim()
      );
      if (idx < 0) {
        primary.custom_sections = [...(primary.custom_sections || []), sec];
      } else if (isProseCustomSectionTitle(sec.title) && sec.content && primary.custom_sections) {
        const existing = primary.custom_sections[idx];
        if (existing && (!existing.content || ((existing.items?.length || 0) > 1 && existing.content.length < 40))) {
          primary.custom_sections[idx] = sec;
        }
      }
    }
  }
  return primary;
}

async function extractWithProvider(
  provider: "gemini" | "groq",
  rawText: string,
  metadata: ExtractionMetadata
): Promise<CanonicalResume> {
  const userPrompt = buildResumeUserPrompt(rawText);
  const rawInitial =
    provider === "gemini"
      ? await callGeminiJSON(GROK_RESUME_SYSTEM_PROMPT, userPrompt, ProviderExtractionLooseSchema)
      : await callGroqJSON(GROK_RESUME_SYSTEM_PROMPT, userPrompt, ProviderExtractionLooseSchema);
  const initial = toCanonicalResume(rawInitial, metadata, rawText);

  // Retry on ANY missing key section (not only when all sections are empty).
  const missing = getMissingKeySections(initial);
  if (missing.length > 0) {
    console.log(`[GrokResumeParser] Sections missing (${missing.join(", ")}). Running targeted ${provider} follow-up...`);
    try {
      const targetedPrompt = buildTargetedSecondPrompt(rawText, missing);
      const secondRaw =
        provider === "gemini"
          ? await callGeminiJSON(GROK_RESUME_SYSTEM_PROMPT, targetedPrompt, ProviderExtractionLooseSchema)
          : await callGroqJSON(GROK_RESUME_SYSTEM_PROMPT, targetedPrompt, ProviderExtractionLooseSchema);
      mergeMissingSections(initial, toCanonicalResume(secondRaw, metadata, rawText));
    } catch (secondErr: any) {
      console.warn(`[GrokResumeParser] Targeted ${provider} follow-up failed:`, secondErr?.message || secondErr);
    }
  }

  const gated = CanonicalResumeSchema.safeParse(initial);
  if (!gated.success) {
    throw new Error(
      `${provider} extraction failed Zod gate: ${gated.error.issues.slice(0, 3).map((i) => i.message).join("; ")}`
    );
  }
  return normalizeCanonicalFields(gated.data as CanonicalResume);
}

export async function parseResumeWithGrok(
  rawText: string,
  pageCount: number = 1,
  embeddedLinks: string[] = []
): Promise<{ canonical: CanonicalResume; parserUsed: ResumeParserUsed }> {
  const metadata = analyzeExtractionQuality(rawText, pageCount);

  // If text is completely empty, don't waste API calls
  if (metadata.extraction_status === "empty") {
    console.warn("[GrokResumeParser] Extracted text is empty. Returning empty canonical resume.");
    return {
      canonical: convertLegacyToCanonical("", metadata, embeddedLinks),
      parserUsed: "rule_fallback",
    };
  }

  let aiCanonical: CanonicalResume | null = null;
  let parserUsed: ResumeParserUsed = "rule_fallback";

  // 1) Gemini primary (with fast 7s ceiling)
  if (isGeminiConfigured()) {
    try {
      console.log(`[GrokResumeParser] Parsing via Gemini cascade (len=${rawText.length})...`);
      const aiPromise = extractWithProvider("gemini", rawText, metadata);
      const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 7000));
      aiCanonical = await Promise.race([aiPromise, timeoutPromise]);
      if (!aiCanonical) {
        console.warn("[GrokResumeParser] Gemini exceeded 7s ceiling; switching to instant rule parser.");
      } else if (isIncompleteExtraction(aiCanonical, rawText)) {
        console.warn(
          "[GrokResumeParser] Gemini returned incomplete sections; soft-failing to Groq."
        );
        aiCanonical = null;
      } else {
        parserUsed = "gemini";
        console.log("[GrokResumeParser] Successfully parsed using Gemini.");
      }
    } catch (geminiError: any) {
      console.error("[GrokResumeParser] Gemini extraction failed:", geminiError?.message || geminiError);
    }
  }

  // 2) Groq secondary (console.groq.com — GROQ_API_KEY)
  if (!aiCanonical && isGroqConfigured()) {
    try {
      console.log(`[GrokResumeParser] Attempting Groq fallback (len=${rawText.length})...`);
      aiCanonical = await extractWithProvider("groq", rawText, metadata);
      parserUsed = "groq";
      console.log("[GrokResumeParser] Successfully parsed using Groq.");
      if (isIncompleteExtraction(aiCanonical, rawText)) {
        console.warn("[GrokResumeParser] Groq incomplete; will merge rule backfill for empty sections.");
      }
    } catch (groqError: any) {
      console.error("[GrokResumeParser] Groq extraction failed:", groqError?.message || groqError);
      aiCanonical = null;
    }
  }

  // 3) Deterministic rule fallback (full) or merge into sparse AI result
  const ruleCanonical = convertLegacyToCanonical(rawText, metadata, embeddedLinks);
  if (!aiCanonical) {
    console.info("[GrokResumeParser] Using deterministic rule-based parser fallback.");
    aiCanonical = ruleCanonical;
    parserUsed = "rule_fallback";
  } else if (isIncompleteExtraction(aiCanonical, rawText)) {
    console.info("[GrokResumeParser] Merging rule backfill into incomplete AI result.");
    aiCanonical = mergeRuleBackfill(aiCanonical, ruleCanonical);
  } else {
    // Still backfill empty experience bullets / publications when AI omitted them
    mergeSparseExperienceBullets(aiCanonical, ruleCanonical);
    mergeRuleBackfill(aiCanonical, ruleCanonical);
  }

  const processed = postProcessCanonicalResume(aiCanonical, metadata, rawText);
  if (processed.parser_metadata) {
    processed.parser_metadata.parser = parserUsed;
  } else {
    processed.parser_metadata = {
      parser: parserUsed,
      version: "1.0",
      extraction_status: metadata.extraction_status,
      source_text_length: metadata.source_text_length,
      page_count: metadata.page_count,
      warnings: metadata.warnings,
    };
  }

  // If fullName is still missing after all calls, apply first line fallback
  const currentName = processed.contact_information?.full_name?.value;
  if (!currentName || currentName.trim().length < 2) {
    const firstLine = extractFirstLineName(rawText);
    if (firstLine.name) {
      if (!processed.contact_information) processed.contact_information = {};
      processed.contact_information.full_name = {
        value: firstLine.name,
        evidence: firstLine.rawLine || firstLine.name,
        source: "first_line_fallback",
      };
      processed.needsReview = true;
    }
  }

  console.log(
    `[GrokResumeParser] Result: parser=${parserUsed} name=${processed.contact_information?.full_name?.value || "NONE"} edu=${processed.education.length} exp=${processed.professional_experience.length} proj=${processed.projects.length} needsReview=${Boolean(processed.needsReview)}`
  );

  return {
    canonical: processed,
    parserUsed,
  };
}
