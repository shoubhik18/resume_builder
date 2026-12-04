import { CanonicalResume } from "./canonical-resume";
import { normalizeExtractionSkillCategory } from "@/services/parsing/extraction-skill-categories";
import { normalizeExperienceContent } from "@/services/resume/experience-content";

export interface DatabaseMappedResume {
  resumeUpdate: {
    professionalSummary: string | null;
    targetRole?: string | null;
    customSections?: any[];
    unmatchedText?: any[];
    detectedOrder?: string[];
  };
  personal: {
    resumeId: string;
    fullName: string | null;
    professionalTitle: string | null;
    email: string | null;
    phone: string | null;
    location: string | null;
    linkedin: string | null;
    github: string | null;
    portfolio: string | null;
  };
  education: Array<{
    resumeId: string;
    degree: string;
    institution: string;
    fieldOfStudy: string | null;
    location: string | null;
    startDate: Date | null;
    endDate: Date | null;
    gpa: string | null;
    relevantCoursework: string | null;
    honors: string | null;
    displayOrder: number;
  }>;
  experiences: Array<{
    resumeId: string;
    jobTitle: string;
    company: string;
    location: string | null;
    startDate: Date | null;
    endDate: Date | null;
    currentlyWorking: boolean;
    description: string | null;
    bulletPoints?: string[];
    displayOrder: number;
  }>;
  skills: Array<{
    resumeId: string;
    name: string;
    category: string;
    displayOrder: number;
  }>;
  projects: Array<{
    resumeId: string;
    name: string;
    organization: string | null;
    technologies: string | null;
    description: string | null;
    bulletPoints?: string[];
    projectUrl: string | null;
    githubUrl: string | null;
    displayOrder: number;
  }>;
  certifications: Array<{
    resumeId: string;
    name: string;
    issuer: string | null;
    issueDate: Date | null;
    credentialId: string | null;
    credentialUrl: string | null;
    displayOrder: number;
  }>;
  achievements: Array<{
    resumeId: string;
    title: string;
    organization: string | null;
    description: string | null;
    type: string;
    displayOrder: number;
  }>;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/**
 * Parses a single date string into a Date object
 */
export function parseSingleDate(val?: string | null): Date | null {
  if (!val) return null;
  const str = String(val).trim();
  if (!str) return null;

  // Single 4-digit year: "2024"
  if (/^\d{4}$/.test(str)) {
    const d = new Date(`${str}-01-01T00:00:00.000Z`);
    return isNaN(d.getTime()) ? null : d;
  }

  // "YYYY-MM" or "YYYY/MM"
  const yyyyMm = str.match(/^(\d{4})[-/](\d{1,2})$/);
  if (yyyyMm) {
    const year = yyyyMm[1];
    const month = yyyyMm[2].padStart(2, "0");
    const d = new Date(`${year}-${month}-01T00:00:00.000Z`);
    return isNaN(d.getTime()) ? null : d;
  }

  // "MM/YYYY" or "MM-YYYY"
  const mmYyyy = str.match(/^(\d{1,2})[-/](\d{4})$/);
  if (mmYyyy) {
    const month = mmYyyy[1].padStart(2, "0");
    const year = mmYyyy[2];
    const d = new Date(`${year}-${month}-01T00:00:00.000Z`);
    return isNaN(d.getTime()) ? null : d;
  }

  // "Month YYYY" e.g. "Aug 2023", "August 2023", "Feb 2025"
  const monthYear = str.match(/^([a-zA-Z]+)[,\s]+(\d{4})$/i);
  if (monthYear) {
    const mStr = monthYear[1].toLowerCase();
    const mNum = MONTH_MAP[mStr];
    if (mNum) {
      const year = monthYear[2];
      const mPadded = String(mNum).padStart(2, "0");
      const d = new Date(`${year}-${mPadded}-01T00:00:00.000Z`);
      return isNaN(d.getTime()) ? null : d;
    }
  }

  // Standard Date parse fallback
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Parses date ranges like "2022 - 2026", "Aug 2023 - Oct 2023", "Feb 2025 - Present"
 */
export function parseDateRange(dateStr?: string | null): {
  startDate: Date | null;
  endDate: Date | null;
  currentlyWorking: boolean;
} {
  if (!dateStr || !dateStr.trim()) {
    return { startDate: null, endDate: null, currentlyWorking: false };
  }

  const str = dateStr.trim();
  const isPresent = /\b(present|current|now|ongoing|till date)\b/i.test(str);

  // Require whitespace around "-" or "to" so values such as "2020-01" stay intact.
  const spaced = str.split(/\s+(?:[-–—]|to)\s+/i);
  let rangeParts: [string, string] | null =
    spaced.length >= 2 ? [spaced[0], spaced.slice(1).join(" ")] : null;
  if (!rangeParts) {
    const years = str.match(/^(\d{4})\s*[-–—]\s*(\d{4})$/);
    if (years) rangeParts = [years[1], years[2]];
  }

  if (rangeParts) {
    const start = parseSingleDate(rangeParts[0]);
    const end = isPresent ? null : parseSingleDate(rangeParts[1]);
    return {
      startDate: start,
      endDate: end,
      currentlyWorking: isPresent,
    };
  }

  // Single date or year
  const single = parseSingleDate(str);
  return {
    startDate: single,
    endDate: null,
    currentlyWorking: isPresent,
  };
}

function safeStr(val: any, maxLen = 255, fallback: string = ""): string {
  if (typeof val !== "string" || !val.trim()) return fallback;
  return val.trim().slice(0, maxLen);
}

function safeNullableStr(val: any, maxLen = 255): string | null {
  if (typeof val !== "string" || !val.trim()) return null;
  const s = val.trim();
  return s.length > 0 ? s.slice(0, maxLen) : null;
}

/**
 * Cleans extracted candidate name of titles, emails, or links
 */
export function cleanCandidateName(rawName?: string | null): string | null {
  if (!rawName) return null;
  let name = rawName.trim();

  // Strip phone numbers from name if concatenated (e.g. "Aman Saxena8840154168")
  name = name.replace(/\d{7,}.*$/, "").trim();

  // Strip title suffixes if present (e.g. "Rajkumar Malyala AI/ML Engineer — Generative AI", "John Smith Full Stack Developer")
  name = name.replace(/\s+(?:(?:Full[- ]?Stack|Frontend|Backend|Senior|Junior|Lead|Principal|AI\/ML|Software|DevOps|Data|Machine Learning)\s+)?(?:Engineer|Developer|Programmer|Intern|Student|Specialist|Consultant|Architect).*$/i, "").trim();
  name = name.replace(/\s+(?:Full[- ]?Stack|Frontend|Backend|Data|AI\/ML)$/i, "").trim();

  // Strip trailing pipes, dashes, or trailing slash notations (e.g. "Name | Full Stack" or "Name — Title")
  name = name.replace(/\s*[|–—]\s*.*$/, "").trim();
  name = name.replace(/\s+\/.*$/, "").trim();

  // If the extracted name is a generic placeholder or section heading, reject it
  if (/^(?:profile(?:\s+summary)?|summary|resume|curriculum(?:\s+vitae)?|cv|education|experience|contact(?:\s+information)?|skills|career(?:\s+objective)?)$/i.test(name)) {
    return null;
  }

  // Name should be between 2 and 60 chars and contain alphabetical characters
  if (name.length < 2 || !/[a-zA-Z]/.test(name)) {
    return null;
  }

  return name.slice(0, 255);
}

/**
 * Cleans institution name removing link pollution
 */
export function cleanInstitution(rawInst?: string | null): string {
  if (!rawInst) return "";
  let inst = rawInst.trim();

  // Remove [Links: ...] if leaked into institution
  inst = inst.replace(/\[Links:.*?\]/gi, "").trim();

  if (!inst || inst.toLowerCase() === "institution") {
    return "";
  }

  return inst.slice(0, 255);
}

/**
 * Title stored on the resume. Uses only text that was extracted.
 * candidate_type is a scoring classification and is never used as a job title.
 */
export function selectResumeTargetRole(canonical: CanonicalResume): string | null {
  const candidates = [
    canonical.professional_summary?.target_role,
    canonical.professional_summary?.professional_identity,
    canonical.professional_experience?.[0]?.job_title,
    canonical.internship_experience?.[0]?.role,
  ];
  for (const candidate of candidates) {
    const value = safeNullableStr(candidate, 255);
    if (value) return value;
  }
  return null;
}

/**
 * Maps validated CanonicalResume JSON into exact database table rows
 */
export function mapCanonicalResumeToDatabaseRows(
  canonical: CanonicalResume,
  resumeId: string
): DatabaseMappedResume {
  // 1. Personal Information
  const rawFullName = canonical.contact_information?.full_name?.value;
  const cleanedName = cleanCandidateName(rawFullName);
  const professionalTitle = selectResumeTargetRole(canonical);

  const personal = {
    resumeId,
    fullName: cleanedName,
    professionalTitle,
    email: safeNullableStr(canonical.contact_information?.email?.value, 255),
    phone: safeNullableStr(canonical.contact_information?.phone?.value, 50),
    location: safeNullableStr(canonical.contact_information?.location?.value, 255),
    linkedin: safeNullableStr(canonical.contact_information?.linkedin?.value, 500),
    github: safeNullableStr(canonical.contact_information?.github?.value, 500),
    portfolio: safeNullableStr(canonical.contact_information?.portfolio?.value, 500),
  };

  // 2. Summary
  const summaryRaw = canonical.professional_summary?.raw_text;
  const professionalSummary = summaryRaw && summaryRaw.trim().length > 10
    ? summaryRaw.trim().slice(0, 5000)
    : null;

  // 3. Education
  const educationRows = (canonical.education || []).map((edu, index) => {
    // Determine dates
    let startDate: Date | null = null;
    let endDate: Date | null = null;

    if (edu.start_date || edu.end_date || edu.graduation_year) {
      if (edu.start_date && (edu.end_date || edu.graduation_year)) {
        startDate = parseSingleDate(edu.start_date);
        endDate = parseSingleDate(edu.end_date || edu.graduation_year);
      } else {
        const parsed = parseDateRange(edu.end_date || edu.start_date || edu.graduation_year);
        startDate = parsed.startDate;
        endDate = parsed.endDate || parsed.startDate;
      }
    }

    // Degree vs FieldOfStudy separation
    let degree = safeStr(edu.degree, 255);
    let fieldOfStudy = safeNullableStr(edu.field_of_study || edu.specialization, 255);

    if (!degree || degree.toLowerCase() === "degree") {
      if (fieldOfStudy && /bachelor|master|b\.?tech|m\.?tech|b\.?sc|m\.?sc|mca|bca|phd|diploma/i.test(fieldOfStudy)) {
        degree = fieldOfStudy;
        fieldOfStudy = null;
      } else {
        degree = "";
      }
    }

    const institution = cleanInstitution(edu.institution);

    return {
      resumeId,
      degree,
      institution,
      fieldOfStudy,
      location: safeNullableStr(edu.location, 255),
      startDate,
      endDate,
      gpa: safeNullableStr(edu.cgpa ?? edu.percentage, 50),
      relevantCoursework: edu.relevant_coursework && edu.relevant_coursework.length > 0
        ? edu.relevant_coursework.join(", ").slice(0, 1000)
        : null,
      honors: edu.honors && edu.honors.length > 0
        ? edu.honors.join(", ").slice(0, 500)
        : null,
      displayOrder: index,
    };
  });

  // 4. Experiences (Combine Professional + Internship)
  const experienceRows: Array<DatabaseMappedResume["experiences"][0]> = [];

  const preserveV2Bullets = canonical.parser_metadata?.parser?.startsWith("v2") === true;
  const verbatimBullets = (items: string[]) =>
    items.map((item) => item.replace(/^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219\u25CF]+\s*/, "").trim()).filter(Boolean);

  (canonical.professional_experience || []).forEach((exp, index) => {
    const dateRange = parseDateRange(exp.dates);
    const isCurrent = exp.current_status !== undefined && exp.current_status !== null
      ? Boolean(exp.current_status)
      : dateRange.currentlyWorking;

    const rawBullets =
      (exp.responsibilities && exp.responsibilities.length > 0)
        ? exp.responsibilities
        : exp.description
          ? exp.description.split("\n").map((s) => s.replace(/^[•\-\*▪●]\s*/, "").trim()).filter(Boolean)
          : [];
    const { description: normDesc, bullets } = preserveV2Bullets
      ? { description: "", bullets: verbatimBullets(rawBullets) }
      : normalizeExperienceContent(exp.description, rawBullets);

    experienceRows.push({
      resumeId,
      jobTitle: safeStr(exp.job_title, 255, ""),
      company: safeStr(exp.company, 255, ""),
      location: safeNullableStr(exp.location, 255),
      startDate: dateRange.startDate,
      endDate: isCurrent ? null : dateRange.endDate,
      currentlyWorking: isCurrent,
      description: normDesc ? normDesc.slice(0, 5000) : null,
      bulletPoints: bullets,
      displayOrder: index,
    });
  });

  (canonical.internship_experience || []).forEach((intern, index) => {
    const isAlreadyInternOrTrainee = intern.role && /intern|trainee/i.test(intern.role);
    const roleStr = intern.role
      ? (isAlreadyInternOrTrainee ? intern.role : `${intern.role} (Intern)`)
      : "";

    const dateRange = parseDateRange(intern.dates);
    const rawInternBullets =
      (intern.responsibilities && intern.responsibilities.length > 0)
        ? intern.responsibilities
        : intern.description
          ? intern.description.split("\n").map((s) => s.replace(/^[•\-\*▪●]\s*/, "").trim()).filter(Boolean)
          : [];
    const { description: internDesc, bullets: internBullets } = preserveV2Bullets
      ? { description: "", bullets: verbatimBullets(rawInternBullets) }
      : normalizeExperienceContent(intern.description, rawInternBullets);

    experienceRows.push({
      resumeId,
      jobTitle: safeStr(roleStr, 255, ""),
      company: safeStr(intern.company, 255, ""),
      location: null,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      currentlyWorking: false,
      description: internDesc ? internDesc.slice(0, 5000) : null,
      bulletPoints: internBullets,
      displayOrder: (canonical.professional_experience || []).length + index,
    });
  });

  // 5. Skills — persist the 13 extraction category keys
  const seenSkills = new Set<string>();
  const skillRows: Array<DatabaseMappedResume["skills"][0]> = [];
  let skillOrder = 0;

  const skillCategoryMap = new Map<string, string>();
  if (canonical.skills?.categorized) {
    for (const [cat, skList] of Object.entries(canonical.skills.categorized)) {
      if (Array.isArray(skList)) {
        const normalizedCat = normalizeExtractionSkillCategory(cat);
        for (const skName of skList) {
          if (typeof skName === "string") {
            skillCategoryMap.set(skName.toLowerCase().trim(), normalizedCat);
          }
        }
      }
    }
  }
  if (Array.isArray(canonical.skills?.evidence)) {
    for (const item of canonical.skills.evidence) {
      const normalizedCat = normalizeExtractionSkillCategory(item.category);
      if (item.skill) {
        skillCategoryMap.set(item.skill.toLowerCase().trim(), normalizedCat);
      }
      if (item.normalized_skill) {
        skillCategoryMap.set(item.normalized_skill.toLowerCase().trim(), normalizedCat);
      }
    }
  }

  (canonical.skills?.normalized || []).forEach((sk) => {
    const cleaned = safeStr(sk, 255);
    if (!cleaned) return;
    const lower = cleaned.toLowerCase();
    if (seenSkills.has(lower)) return;
    seenSkills.add(lower);

    const category = normalizeExtractionSkillCategory(skillCategoryMap.get(lower) || "miscellaneous");

    skillRows.push({
      resumeId,
      name: cleaned,
      category,
      displayOrder: skillOrder++,
    });
  });

  // 6. Projects — prefer AI responsibilities (implementation_details) like experience does
  const projectRows = (canonical.projects || []).map((proj, index) => {
    const stripBullet = (s: string) => s.replace(/^[•\-\*▪●]\s*/, "").trim();
    const splitNarrative = (raw?: string | null): string[] =>
      raw
        ? raw.split(/\n|;/).map(stripBullet).filter(Boolean)
        : [];

    const explicitBullets = Array.isArray((proj as any).bullet_points)
      ? (proj as any).bullet_points.filter((b: unknown) => typeof b === "string" && b.trim())
      : Array.isArray((proj as any).bullets)
        ? (proj as any).bullets.filter((b: unknown) => typeof b === "string" && b.trim())
        : [];

    const projBullets =
      explicitBullets.length > 0
        ? explicitBullets.map((b: string) => stripBullet(String(b))).filter(Boolean)
        : (() => {
            const fromImpl = splitNarrative(proj.implementation_details);
            if (fromImpl.length > 0) return fromImpl;
            const fromContribution = splitNarrative(proj.candidate_contribution);
            if (fromContribution.length > 0) return fromContribution;
            const fromResults = splitNarrative(proj.results);
            if (fromResults.length > 0) return fromResults;
            const original = safeNullableStr(proj.original_description ?? proj.problem_solved, 5000);
            return original ? [original] : [];
          })();

    const originalDesc = safeNullableStr(proj.original_description ?? proj.problem_solved, 5000);
    const description = originalDesc
      ?? (projBullets.length > 0 ? projBullets.join("\n").slice(0, 5000) : null);

    return {
      resumeId,
      name: safeStr(proj.name, 255, ""),
      organization: safeNullableStr(proj.organization, 255),
      technologies: proj.technologies && proj.technologies.length > 0
        ? proj.technologies.join(", ").slice(0, 500)
        : null,
      description,
      bulletPoints: projBullets,
      projectUrl: safeNullableStr(proj.url, 500),
      githubUrl: safeNullableStr(proj.github_url, 500),
      displayOrder: index,
    };
  });

  // 7. Certifications
  const certRows = (canonical.certifications || []).map((cert, index) => ({
    resumeId,
    name: safeStr(cert.name, 255, ""),
    issuer: safeNullableStr(cert.issuer, 255),
    issueDate: parseSingleDate(cert.date || cert.year),
    credentialId: safeNullableStr(cert.credential_id, 255),
    credentialUrl: safeNullableStr(cert.credential_url, 500),
    displayOrder: index,
  }));

  // 8. Achievements
  const achievementRows = (canonical.achievements || []).map((ach, index) => ({
    resumeId,
    title: safeStr(ach.title, 255, ""),
    organization: safeNullableStr(ach.organization, 255),
    description: safeNullableStr(ach.description ?? ach.measurable_result, 2000),
    type: safeStr(ach.type as any, 100, "other"),
    displayOrder: index,
  }));

  return {
    resumeUpdate: {
      professionalSummary,
      targetRole: professionalTitle,
      customSections: canonical.custom_sections || [],
      unmatchedText: canonical.unmatched_text || [],
      detectedOrder: canonical.detected_order || [],
    },
    personal,
    education: educationRows,
    experiences: experienceRows,
    skills: skillRows,
    projects: projectRows,
    certifications: certRows,
    achievements: achievementRows,
  };
}
