import { matchCustomSectionHeader } from "./section-headers";
import {
  extractRawSkillItems,
  deduplicateSkills,
  normalizeSkillName,
  classifySkill,
} from "@/services/skill-intelligence";
import { normalizeExtractionSkillCategory } from "@/services/parsing/extraction-skill-categories";
import { separateProjectTechAndClient } from "@/services/parsing/project-tech-client";

export type ParsedExperience = {
  jobTitle: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  currentlyWorking?: boolean;
  description?: string;
};

export type ParsedEducation = {
  degree: string;
  institution: string;
  fieldOfStudy?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  gpa?: string;
};

export type ParsedProject = {
  name: string;
  technologies?: string;
  description?: string;
  organization?: string;
};

export type ParsedCertification = {
  name: string;
  issuer?: string;
};

export type ParsedAchievement = {
  title: string;
  organization?: string;
  description?: string;
};

export type ParsedResume = {
  personal: {
    fullName?: string;
    professionalTitle?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedin?: string;
    github?: string;
    portfolio?: string;
  };
  summary?: string;
  skills: { name: string; category: string }[];
  languages: string[];
  experiences: ParsedExperience[];
  education: ParsedEducation[];
  projects: ParsedProject[];
  certifications: ParsedCertification[];
  achievements: ParsedAchievement[];
  sectionOrder?: string[];
  unmatchedText?: string[];
  confidence: Record<string, "high" | "medium" | "low">;
};

// Common word fixes for PDF ligature-drop errors
const WORD_REPAIRS: [RegExp, string][] = [
  [/\bPro\s*cient\b/gi, "Proficient"],
  [/\bclassi\s*cation(s?)\b/gi, "classification$1"],
  [/\bwork\s*ows\b/gi, "workflows"],
  [/\bwork\s*ow\b/gi, "workflow"],
  [/\bCerti\s*cation(s?)\b/gi, "Certification$1"],
  [/\bspeci\s*c(ally)?\b/gi, "specific$1"],
  [/\bidenti\s*cation\b/gi, "identification"],
  [/\bveri\s*cation\b/gi, "verification"],
  [/\bquali\s*cation(s?)\b/gi, "qualification$1"],
  [/\bcon\s*guration(s?)\b/gi, "configuration$1"],
  [/\bcon\s*gure(d?)\b/gi, "configure$1"],
  [/\bde\s*ne(d?)\b/gi, "define$1"],
  [/\bde\s*nition(s?)\b/gi, "definition$1"],
  [/\bof\s*ce(s?)\b/gi, "office$1"],
  [/\bof\s*cer(s?)\b/gi, "officer$1"],
  [/\bef\s*cient(ly)?\b/gi, "efficient$1"],
  [/\bef\s*ciency\b/gi, "efficiency"],
  [/\bdif\s*cult(y|ies)?\b/gi, "difficult$1"],
  [/\bexibility\b/gi, "flexibility"],
  [/\bexible\b/gi, "flexible"],
  [/\bsatis\s*ed\b/gi, "satisfied"],
  [/\bin\s*uence(d?)\b/gi, "influence$1"],
  [/\baf\s*liat(e|ed|ion)\b/gi, "affiliat$1"],
  [/\buid\b/gi, "fluid"],
  [/\bex\b/gi, "flex"],
  [/\brewall\b/gi, "firewall"],
];

export function sanitizePdfText(text: string): string {
  let cleaned = text
    // Normalize line endings and page breaks (\f)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\f/g, "\n\n")
    // Convert diverse bullet symbols (including \u0088, \u02C6, ^) FIRST before stripping control characters
    .replace(/[\u0088\u02C6\^\u2022\u25AA\u25AB\u25E6▪▫◦\uF0B7\uF0A7\u25CB\u25A0\u2043\u2219]/g, "•")
    // Strip unicode replacement chars
    .replace(/[\uFFFD\uFFFE\uFFFF]/g, "")
    // Convert PDF font ligatures
    .replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi").replace(/ﬄ/g, "ffl").replace(/ﬅ/g, "ft")
    // Curly quotes
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    // Dashes
    .replace(/[\u2013\u2014\u2015]/g, "-")
    // Non-breaking spaces and diverse whitespace
    .replace(/[\u00A0\u202F\u2009\u2008\u2007\u2006\u2005\u2004\u2003\u2002\u2001\u3000]/g, " ")
    // Remove PDF page numbers / footers like "-- 1 of 3 --", "Page 1 of 2", "Page 2", "1 / 4"
    .replace(/--\s*\d+\s*(?:of|\/)\s*\d+\s*--/gi, "")
    .replace(/Page\s+\d+\s+(?:of|\/)\s+\d+/gi, "")
    .replace(/Page\s+\d+\b/gi, "")
    .replace(/^[ \t]*[-–—]?\s*\d+\s*(?:of|\/)\s*\d+\s*[-–—]?[ \t]*$/gmi, "")
    .replace(/^[ \t]*[-–—]\s*\d+\s*[-–—][ \t]*$/gmi, "")
    // Strip remaining non-printable / control chars (keep newline and tab)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/[\uE000-\uF8FF]/g, "");

  // Apply broken ligature repair
  for (const [pattern, replacement] of WORD_REPAIRS) {
    cleaned = cleaned.replace(pattern, replacement);
  }

  // Re-join soft-hyphenated words broken across line wraps or trailing spaces
  // (e.g. "relia- bility" -> "reliability", "pack- aging" -> "packaging", "re- peatable" -> "repeatable", "arti- fact" -> "artifact", "methodolo- gies" -> "methodologies")
  cleaned = cleaned
    .replace(/([a-zA-Z]{2,})-\s*\n\s*([a-z]{2,})/g, (match, p1, p2) => {
      if (/^(?:to|and|or|with|as)\b/i.test(p2)) return match;
      return `${p1}${p2}`;
    })
    .replace(/([a-zA-Z]{2,})-\s+([a-z]{2,})/g, (match, p1, p2) => {
      if (/^(?:to|and|or|with|as)\b/i.test(p2)) return match;
      return `${p1}${p2}`;
    });

  // Decouple text fused with phone numbers or pipes from PDF layout extraction (e.g. "Aman Saxena8840154168" -> "Aman Saxena 8840154168")
  cleaned = cleaned
    .replace(/([a-zA-Z])(\+?\d{10,}\b)/g, "$1 $2")
    .replace(/([a-zA-Z])([|•–—])(\w)/g, "$1 $2 $3")
    .replace(/([a-zA-Z])(\|)/g, "$1 $2")
    .replace(/(\|)([a-zA-Z])/g, "$1 $2");

  return cleaned.trim();
}

type SectionKey =
  | "header"
  | "summary"
  | "experience"
  | "education"
  | "projects"
  | "skills"
  | "certifications"
  | "achievements"
  | "languages";

function detectSectionHeading(rawLine: string): SectionKey | null {
  let line = rawLine
    .replace(/^[•\-\*\s]+/, "")
    .replace(/[:\s\-—–|*]+$/, "")
    .trim()
    .toLowerCase();

  // Strip continuation tags common in multi-page resumes: e.g. "Work Experience (Continued)", "(Cont.)", "(Page 2)"
  line = line.replace(/\s*\((?:continued|cont\.?|cont'd|page\s*\d+)\)$/i, "").trim();

  if (line.length === 0 || line.length > 55) return null;

  // Summary
  if (
    /^(summary|professional summary|executive summary|about me|career summary|profile|personal profile|career objective|objective|statement)$/i.test(
      line
    )
  ) {
    return "summary";
  }

  // Experience (exclude academic-only headings — those belong in custom_sections)
  if (/^academic experience$/i.test(line)) {
    return null;
  }
  if (
    /^(experience|work experience|professional experience|employment history|work history|career history|internships?|work & experience|relevant experience|practical experience|employment)$/i.test(
      line
    )
  ) {
    return "experience";
  }

  // Education
  if (
    /^(education|academic background|academics|educational background|academic qualifications|qualifications|academic history|degrees?)$/i.test(
      line
    )
  ) {
    return "education";
  }

  // Projects
  if (
    /^(projects?|key projects?|notable projects?|academic projects?|personal projects?|technical projects?|selected projects?|portfolio projects?|relevant projects?)$/i.test(
      line
    )
  ) {
    return "projects";
  }

  // Skills
  if (
    /^(skills?|technical skills?|soft skills?|soft skills & abilities|core competencies|areas of expertise|key skills|skills & expertise|skills & abilities|skills & tools|skills and tools|tools & technologies|tech stack|technical expertise|competencies)$/i.test(
      line
    )
  ) {
    return "skills";
  }

  // Certifications & Achievements
  if (
    /^(certifications?|licenses?|licenses & certifications?|certifications & licenses|certifications & achievements|certifications and achievements|certificates?|credentials)$/i.test(
      line
    )
  ) {
    return "certifications";
  }

  // Standalone Achievements / Awards
  if (
    /^(achievements?|awards?|honors?|honours?|accolades?|publications?|leadership|extracurriculars?|activities|honors & awards|awards & achievements)$/i.test(
      line
    )
  ) {
    return "achievements";
  }

  // Languages
  if (/^(languages?|spoken languages?|language proficiency)$/i.test(line)) {
    return "languages";
  }

  return null;
}

const DATE_REGEX =
  /\b((?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|\d{1,2}[\/-])?\s*\d{4}))\s*(?:-|–|—|to|\s{2,})\s*((?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|\d{1,2}[\/-])?\s*\d{4})|present|current)\b/i;

const SINGLE_DATE_REGEX =
  /\b(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}|\d{4})\b/i;

const JOB_TITLE_KEYWORDS =
  /\b(engineer|developer|intern|manager|lead|consultant|analyst|architect|designer|director|associate|scientist|specialist|officer|coordinator|administrator|founder|co-founder|executive|technician|trainee|full stack|frontend|backend|devops|data scientist|ai\/ml|machine learning)\b/i;

const EMPLOYMENT_TYPE_TOKEN =
  /^(?:full[- ]?time|part[- ]?time|internship|contract|freelance|temporary|apprenticeship|volunteer|self[- ]?employed)$/i;
const LOCATION_ONLY_LINE =
  /^(?:[A-Za-z][A-Za-z.\s-]{1,40},\s*)?(?:[A-Za-z][A-Za-z.\s-]{1,40}|India|USA|United States|UK|U\.K\.|Canada|Remote)\s*$/i;

function scrubExperiencePart(part: string): string {
  let cleaned = part.trim().replace(/^[|:\-–—]+\s*/, "").replace(/\s*[|:\-–—]+$/, "").trim();
  cleaned = cleaned.replace(/^(?:full[- ]?time|part[- ]?time|internship|contract|freelance)\s*[:|]?\s*/i, "").trim();
  if (EMPLOYMENT_TYPE_TOKEN.test(cleaned)) return "";
  if (DATE_REGEX.test(cleaned) && cleaned.replace(DATE_REGEX, "").replace(/[|•–—\-\s,]/g, "").trim().length === 0) {
    return "";
  }
  if (SINGLE_DATE_REGEX.test(cleaned) && cleaned.replace(SINGLE_DATE_REGEX, "").replace(/[|•–—\-\s,]/g, "").trim().length === 0) {
    return "";
  }
  return cleaned;
}

function isLocationOnlyLine(text: string): boolean {
  const t = text.trim().replace(/^[•●\-\*▪▫]\s*/, "");
  if (!t || t.length > 60 || /[.!?]$/.test(t)) return false;
  // Narrative / responsibility language is never a location
  if (
    /\b(developed|built|designed|implemented|led|managed|created|worked|responsible|improved|optimized|shipped|owned|wrote|mentored|delivered|assisted|supported|engineered|analyzed|deployed|configured|automated|maintained|collaborated|increased|reduced|fixed|tested)\b/i.test(
      t
    )
  ) {
    return false;
  }
  if (t.split(/\s+/).length > 5) return false;
  return LOCATION_ONLY_LINE.test(t);
}

function parseExperiencesFromLines(lines: string[]): { experiences: ParsedExperience[]; unmatched: string[] } {
  const experiences: ParsedExperience[] = [];
  const unmatched: string[] = [];
  let current: Partial<ParsedExperience> | null = null;
  const descBuffer: string[] = [];

  function commitCurrent() {
    if (!current) {
      descBuffer.length = 0;
      return;
    }
    const title = (current.jobTitle || "").trim();
    const company = (current.company || "").trim();
    const hasDate = Boolean(current.startDate || current.endDate);
    const description = descBuffer.join("\n").trim();
    if (!title && !company && !hasDate) {
      if (description) {
        if (experiences.length > 0) {
          const previous = experiences[experiences.length - 1];
          previous.description = [previous.description, description].filter(Boolean).join("\n");
        } else {
          unmatched.push(description);
        }
      }
    } else {
      experiences.push({
        jobTitle: title,
        company,
        startDate: current.startDate,
        endDate: current.endDate,
        currentlyWorking: current.currentlyWorking,
        location: current.location,
        description: description || undefined,
      });
    }
    current = null;
    descBuffer.length = 0;
  }

  let lastCompanyCandidate: { company: string; location?: string } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) continue;

    const nextLine = (lines[i + 1] || "").trim();
    const isBullet = /^[•●\-\*▪▫]\s*/.test(line);
    const dateRangeMatch = line.match(DATE_REGEX);
    const singleDateMatch = !dateRangeMatch ? line.match(SINGLE_DATE_REGEX) : null;
    const hasJobKeyword = JOB_TITLE_KEYWORDS.test(line);
    const nextHasDate = DATE_REGEX.test(nextLine) || SINGLE_DATE_REGEX.test(nextLine);
    const hasCompanyKeyword = /\b(?:Pvt\.?|Ltd\.?|Limited|Technologies|Solutions|Services|Systems|Consulting|Corp\.?|Corporation|Inc\.?|LLC|Labs|Infotech)\b/i.test(line);
    const previousText = descBuffer.length > 0 ? descBuffer[descBuffer.length - 1].replace(/^[•●\-\*▪▫]\s*/, "").trim() : "";
    const isWrappedLine =
      !isBullet &&
      !dateRangeMatch &&
      (
        /^[a-z(]/.test(line) ||
        /\)\s*\.?$/.test(line) ||
        (previousText.length > 0 && !/[.!?]$/.test(previousText) && !hasCompanyKeyword && !nextHasDate && line.length < 160)
      );

    if (current && (current.jobTitle || current.company) && !current.startDate && !isBullet && !isWrappedLine && (dateRangeMatch || singleDateMatch)) {
      const remaining = line.replace(DATE_REGEX, "").replace(SINGLE_DATE_REGEX, "").replace(/[|•–—\-\s,]/g, "").trim();
      if (!remaining) {
        if (dateRangeMatch) {
          current.startDate = dateRangeMatch[1].trim();
          const endPart = dateRangeMatch[2].trim();
          current.currentlyWorking = /present|current/i.test(endPart);
          current.endDate = current.currentlyWorking ? "Present" : endPart;
        } else if (singleDateMatch) {
          current.startDate = singleDateMatch[0].trim();
        }
        continue;
      }
    }

    if (!isBullet && !isWrappedLine && !dateRangeMatch && !singleDateMatch && !hasJobKeyword && line.length < 100 && !line.includes("•") && !line.includes("●")) {
      const compParts = line.split(/\s{2,}|\s+[-|–—]\s+|\t|,/i).map((p) => p.trim()).filter(Boolean);
      if (compParts.length >= 2) {
        lastCompanyCandidate = { company: compParts[0], location: compParts.slice(1).join(", ") };
      } else {
        lastCompanyCandidate = { company: line };
      }
    }

    const isHeaderLine =
      !isBullet &&
      !isWrappedLine &&
      (
        Boolean(dateRangeMatch) ||
        (hasJobKeyword && (line.includes(" - ") || line.includes(" | ") || line.includes("  ") || line.includes(" at ") || hasCompanyKeyword || nextHasDate)) ||
        (Boolean(singleDateMatch) && hasJobKeyword) ||
        (hasCompanyKeyword && nextHasDate) ||
        (hasJobKeyword && line.length < 90 && !/[.!?]$/.test(line) && !previousText)
      );

    if (isHeaderLine) {
      commitCurrent();

      let cleanedLine = line;
      let startDate: string | undefined;
      let endDate: string | undefined;
      let currentlyWorking = false;

      if (dateRangeMatch) {
        startDate = dateRangeMatch[1].trim();
        const endPart = dateRangeMatch[2].trim();
        currentlyWorking = /present|current/i.test(endPart);
        endDate = currentlyWorking ? "Present" : endPart;
        cleanedLine = cleanedLine.replace(dateRangeMatch[0], "").trim();
      } else if (singleDateMatch) {
        startDate = singleDateMatch[0].trim();
        cleanedLine = cleanedLine.replace(singleDateMatch[0], "").trim();
      }

      const parts = cleanedLine
        .split(/\s{2,}|\s*[|–—]\s*|\s+-\s+|\s+at\s+/i)
        .map((p) => scrubExperiencePart(p))
        .filter(Boolean);

      let title = "";
      let company = "";
      let location: string | undefined;

      if (parts.length >= 2) {
        if (JOB_TITLE_KEYWORDS.test(parts[1]) && !JOB_TITLE_KEYWORDS.test(parts[0])) {
          company = parts[0];
          title = parts[1];
          location = parts[2];
        } else if (JOB_TITLE_KEYWORDS.test(parts[1])) {
          company = parts[0];
          title = parts[1];
          location = parts[2];
        } else {
          title = parts[0];
          company = parts[1];
          location = parts[2];
        }
      } else if (parts.length === 1) {
        const combinedMatch = cleanedLine.match(
          /^((?:(?:Junior|Senior|Lead|Principal|Associate|Staff|Chief|Intern|Trainee)\s+)?(?:[A-Za-z/&]+\s+){0,4}(?:DevOps\s+Engineer|Cloud\s+Engineer|Software\s+Engineer|Full\s*Stack\s+Developer|Frontend\s+Developer|Backend\s+Developer|Data\s+Scientist|Data\s+Engineer|AI\/ML\s+Engineer|Project\s+Engineer|Product\s+Developer|Web\s*\/\s*IT\s+Intern|Engineer|Developer|Consultant|Manager|Analyst|Architect|Designer|Specialist|Administrator|Scientist|Intern|Lead|Technician|Executive))\s+(.+)$/i
        );
        if (combinedMatch) {
          title = combinedMatch[1].trim();
          const rest = scrubExperiencePart(combinedMatch[2]);
          if (rest.includes(",")) {
            const cParts = rest.split(",").map((s) => s.trim());
            company = scrubExperiencePart(cParts[0]);
            location = cParts.slice(1).join(", ");
          } else {
            company = rest;
          }
        } else if (JOB_TITLE_KEYWORDS.test(parts[0])) {
          title = parts[0];
        } else {
          company = parts[0];
        }
      }

      company = scrubExperiencePart(company);
      title = scrubExperiencePart(title);
      if (location) {
        const loc = scrubExperiencePart(location);
        if (!loc || EMPLOYMENT_TYPE_TOKEN.test(loc) || DATE_REGEX.test(loc) || SINGLE_DATE_REGEX.test(loc)) {
          location = undefined;
        } else {
          location = loc;
        }
      }

      if (!company && lastCompanyCandidate) {
        company = scrubExperiencePart(lastCompanyCandidate.company);
        location = location || lastCompanyCandidate.location;
        lastCompanyCandidate = null;
      }

      // Skip spurious headers that are only employment-type / date pollution
      if (!title && !company && !startDate) {
        continue;
      }

      current = {
        jobTitle: title.slice(0, 255),
        company: company.slice(0, 255),
        startDate,
        endDate,
        currentlyWorking,
        location: location ? location.slice(0, 100) : undefined,
      };
      continue;
    }

    if (current) {
      const cleanLine = line.replace(/^[•●\-\*▪▫]\s*/, "").trim();
      if (isLocationOnlyLine(cleanLine)) {
        if (!current.location) current.location = cleanLine.slice(0, 100);
        continue;
      }
      if (EMPLOYMENT_TYPE_TOKEN.test(cleanLine) || scrubExperiencePart(cleanLine) === "") {
        continue;
      }
      if (isBullet || descBuffer.length === 0) {
        descBuffer.push(`• ${cleanLine}`);
      } else {
        const lastIdx = descBuffer.length - 1;
        descBuffer[lastIdx] = `${descBuffer[lastIdx]} ${cleanLine}`;
      }
    } else if (
      line &&
      !isLocationOnlyLine(line) &&
      !EMPLOYMENT_TYPE_TOKEN.test(line.replace(/^[•●\-\*▪▫]\s*/, "").trim())
    ) {
      unmatched.push(line);
    }
  }

  commitCurrent();
  return { experiences, unmatched };
}
function parseEducationFromLines(lines: string[]): ParsedEducation[] {
  const educationList: ParsedEducation[] = [];
  const degreeRegex =
    /\b(bachelor(?:'s)?|master(?:'s)?|phd|doctorate|b\.?tech|b\.?e\.?|m\.?tech|m\.?e\.?|b\.?s\.?|b\.?a\.?|m\.?s\.?|m\.?b\.?a\.?|bca|mca|b\.?sc|m\.?sc|b\.?com|m\.?com|associate(?:'s)?|diploma|intermediate|board of intermediate|higher secondary|senior secondary|high school|secondary education|degree)\b/i;
  const institutionRegex =
    /\b(university|college|institute|school|academy|polytechnic|campus|vidyalaya|cbit|iit|nit|iiit|bits)\b/i;

  let current: {
    degree?: string;
    institution?: string;
    fieldOfStudy?: string;
    startDate?: string;
    endDate?: string;
    gpa?: string;
    location?: string;
  } | null = null;

  const commitCurrent = () => {
    if (!current) return;
    const hasMeaningfulContent =
      (current.degree && current.degree.toLowerCase() !== "degree") ||
      (current.institution && current.institution.toLowerCase() !== "university / college") ||
      current.startDate ||
      current.endDate;

    if (hasMeaningfulContent) {
      educationList.push({
        degree: (current.degree || "Degree").slice(0, 255),
        institution: (current.institution || "University / College").slice(0, 255),
        fieldOfStudy: current.fieldOfStudy?.slice(0, 255),
        startDate: current.startDate,
        endDate: current.endDate,
        gpa: current.gpa,
        location: current.location?.slice(0, 100),
      });
    }
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    // Add space after commas if missing e.g. "B.E,Information" -> "B.E, Information"
    let line = lines[i].replace(/,([^\s\d])/g, ", $1").trim();
    if (!line) continue;

    // 1. Extract dates if present
    let startDate: string | undefined;
    let endDate: string | undefined;
    const dateMatch = line.match(DATE_REGEX);
    const singleDateMatch = !dateMatch ? line.match(SINGLE_DATE_REGEX) : null;
    if (dateMatch) {
      startDate = dateMatch[1].trim();
      endDate = dateMatch[2].trim();
      line = line.replace(dateMatch[0], "").trim();
    } else if (singleDateMatch) {
      startDate = singleDateMatch[0].trim();
      line = line.replace(singleDateMatch[0], "").trim();
    }

    // 2. Extract GPA / Marks / Percentage (labeled or bare parenthetical like (7.84/10))
    let gpa: string | undefined;
    const gpaMatch =
      line.match(/\b(?:cgpa|gpa|marks?|percentage|aggregate)\s*[:=]?\s*([0-9.]+(?:\s*\/\s*[0-9.]+)?%?)/i) ||
      line.match(/\(([0-9]+\.[0-9]+(?:\s*\/\s*[0-9]+(?:\.[0-9]+)?)?)\)/);
    if (gpaMatch) {
      gpa = gpaMatch[0].trim();
      line = line.replace(gpaMatch[0], "").trim();
    }

    // Location-only education lines attach to current entry
    if (isLocationOnlyLine(line) && current) {
      current.location = line.replace(/^[•●\-\*▪▫]\s*/, "").trim();
      if (gpa) current.gpa = gpa;
      continue;
    }

    // Strip trailing or leading pipes, dashes, commas
    line = line.replace(/^[|\-–—,\s]+|[|\-–—,\s]+$/g, "").trim();

    const hasDeg = degreeRegex.test(line);
    const hasInst = institutionRegex.test(line);

    // If current already has an entry and new line introduces a new institution, degree, or date, commit!
    if (current && (current.institution || current.degree)) {
      if (hasInst || (hasDeg && current.degree) || startDate) {
        commitCurrent();
      }
    }

    if (!current) {
      current = {};
    }

    if (startDate || endDate) {
      current.startDate = startDate || current.startDate;
      current.endDate = endDate || current.endDate;
    }
    if (gpa) {
      current.gpa = gpa;
    }

    if (!line) continue;

    // Split line into parts by pipe, dash with spaces, 2+ spaces, or comma
    const parts = line
      .split(/\s*\|\s*|\s+[-–—]\s+|\s{2,}|,\s*/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      const instPart = parts.find((p) => institutionRegex.test(p));
      const degPart = parts.find((p) => degreeRegex.test(p) && p !== instPart);
      const otherParts = parts.filter((p) => p !== instPart && p !== degPart);

      if (instPart) current.institution = instPart;
      if (degPart) current.degree = degPart;

      if (otherParts.length > 0) {
        for (const op of otherParts) {
          if (!current.fieldOfStudy && !institutionRegex.test(op) && !degreeRegex.test(op)) {
            current.fieldOfStudy = op;
          }
        }
      }

      if (!current.institution && parts.length > 0) {
        current.institution = parts[0];
      }
      if (!current.degree && parts.length > 1) {
        current.degree = parts[1];
      }
    } else if (parts.length === 1) {
      const single = parts[0];
      if (institutionRegex.test(single) && !degreeRegex.test(single)) {
        current.institution = single;
      } else if (degreeRegex.test(single) && !institutionRegex.test(single)) {
        current.degree = single;
      } else if (institutionRegex.test(single) && degreeRegex.test(single)) {
        const sub = single.split(/,\s*/);
        if (sub.length >= 2) {
          const sInst = sub.find((p) => institutionRegex.test(p));
          const sDeg = sub.find((p) => degreeRegex.test(p) && p !== sInst);
          if (sInst) current.institution = sInst;
          if (sDeg) current.degree = sDeg;
        } else {
          current.institution = single;
        }
      } else if (/^major\s+in\s+/i.test(single)) {
        current.fieldOfStudy = single.replace(/^major\s+in\s+/i, "");
      } else if (!current.institution) {
        current.institution = single;
      } else if (!current.degree) {
        current.degree = single;
      }
    }

    // If degree contains "Board of Intermediate" or "Intermediate"
    if (current.degree && /\b(?:board of\s+)?intermediate\b/i.test(current.degree)) {
      const streamMatch = current.degree.match(/\b(MPC|BiPC|MEC|CEC|HEC|Science|Commerce|Arts)\b/i);
      if (streamMatch && !current.fieldOfStudy) {
        current.fieldOfStudy = streamMatch[0].toUpperCase();
      }
      current.degree = "Intermediate";
    } else if (current.degree) {
      // Separate field of study if in "Degree in Field" (e.g., "Bachelor of Science in Computer Science")
      const inMatch = current.degree.match(/^(.*?)\s+in\s+(.*)$/i);
      if (inMatch && !current.fieldOfStudy) {
        current.degree = inMatch[1].trim();
        current.fieldOfStudy = inMatch[2].trim();
      }
    }

    // If degree or institution has trailing stream like "MPC"
    if (current.degree && /\b(MPC|BiPC|MEC|CEC|HEC|CSE|ECE|EEE|IT|ME|CE)\b/i.test(current.degree)) {
      const groupMatch = current.degree.match(/\b(MPC|BiPC|MEC|CEC|HEC|CSE|ECE|EEE|IT|ME|CE)\b/i);
      if (groupMatch && !current.fieldOfStudy) {
        current.fieldOfStudy = groupMatch[0].toUpperCase();
        current.degree = current.degree.replace(groupMatch[0], "").trim().replace(/[,\s-]+$/, "");
      }
    }
  }

  commitCurrent();
  return educationList;
}

const KNOWN_TECH_KEYWORDS =
  /\b(python|javascript|typescript|react|node|java|c\+\+|c#|html|css|sql|mysql|postgresql|mongodb|aws|gcp|azure|docker|kubernetes|git|pandas|numpy|scikit-learn|tensorflow|pytorch|flask|django|spring|express|next\.js|rest|graphql|linux)\b/i;

function parseProjectsFromLines(lines: string[]): { projects: ParsedProject[]; unmatched: string[] } {
  const projects: ParsedProject[] = [];
  const unmatched: string[] = [];
  let current: Partial<ParsedProject> | null = null;
  const descBuffer: string[] = [];

  function commitCurrent() {
    if (current && current.name) {
      const separated = separateProjectTechAndClient({
        bullets: descBuffer,
        technologies: current.technologies
          ? current.technologies.split(/[,;]/).map((item) => item.trim()).filter(Boolean)
          : [],
        organization: current.organization,
      });
      let technologies = separated.technologies;
      if (technologies.length === 0 && separated.bullets.length > 0) {
        const textToScan = `${current.name} ${separated.bullets.join(" ")}`.trim();
        const found: string[] = [];
        const techList = [
          "Python", "FastAPI", "Flask", "Django", "React", "TypeScript", "Node.js", "FAISS",
          "RAG", "LLMs", "NLP", "REST APIs", "Scikit-Learn", "Pandas", "NumPy", "Git", "GitHub",
          "Docker", "Kubernetes", "AWS", "Azure", "Databricks", "SQL", "PostgreSQL", "MongoDB", "Redis"
        ];
        for (const tech of techList) {
          const re = new RegExp(`\\b${tech.replace(".", "\\.")}\\b`, "i");
          if (re.test(textToScan) && !found.includes(tech)) {
            found.push(tech);
          }
        }
        if (found.length > 0) technologies = found.slice(0, 6);
      }
      current.description = separated.bullets.length
        ? separated.bullets.map((line) => `• ${line}`).join("\n")
        : undefined;
      current.technologies = technologies.length ? technologies.join(", ") : undefined;
      current.organization = separated.organization || undefined;
      projects.push(current as ParsedProject);
    } else if (descBuffer.length > 0) {
      unmatched.push(descBuffer.join("\n"));
    }
    current = null;
    descBuffer.length = 0;
  }

  function readProjectHeader(headerLine: string): Partial<ParsedProject> {
    let projectName = headerLine;
    let technologies: string | undefined;

    if (headerLine.includes(" | ")) {
      const parts = headerLine.split(" | ").map((p) => p.trim());
      projectName = parts[0];
      technologies = parts.slice(1).join(", ");
    } else if (headerLine.includes(" - ") || headerLine.includes(" – ") || headerLine.includes(" — ")) {
      const parts = headerLine.split(/\s+[-|–—]\s+/).map((p) => p.trim());
      projectName = parts[0];
      technologies = parts.slice(1).join(", ");
    } else {
      const multiParts = headerLine.split(/\s{2,}/).map((p) => p.trim()).filter(Boolean);
      if (multiParts.length >= 2 && KNOWN_TECH_KEYWORDS.test(multiParts[multiParts.length - 1])) {
        technologies = multiParts[multiParts.length - 1];
        projectName = multiParts.slice(0, -1).join(" ");
      } else {
        const techMatch = headerLine.match(/\b((?:Python|Java|React|HTML|CSS|JavaScript|Node|SQL|C\+\+|Scikit-learn|Pandas|NumPy|AWS|Docker)[,\s\w.-]{4,})$/i);
        if (techMatch && techMatch.index && techMatch.index > 5) {
          projectName = headerLine.slice(0, techMatch.index).trim();
          technologies = techMatch[0].trim();
        }
      }
    }

    projectName = projectName.replace(/[-|–—:]+$/, "").trim();
    return {
      name: projectName.slice(0, 255),
      technologies: technologies ? technologies.slice(0, 500) : undefined,
    };
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const heading = line.match(/^●\s*(.*)$/);
    const letterBullet = line.match(/^o\s+(.*)$/);
    const techLine = line.match(/^(?:tech(?:nology|nologies)?(?:\s+stack)?|technology stack|tools(?:\s+used)?|stack)\s*[:\-–—]\s*(.*)$/i);
    if (heading) {
      const title = heading[1].trim();
      if (title) {
        commitCurrent();
        current = readProjectHeader(title);
      } else unmatched.push(line);
      continue;
    }
    if (letterBullet) {
      const text = letterBullet[1].trim();
      if (current && text) descBuffer.push(`• ${text}`);
      else unmatched.push(line);
      continue;
    }
    if (techLine && current) {
      descBuffer.push(line);
      continue;
    }

    const isBullet = /^[•\-\*▪▫]\s*/.test(line);
    const bulletText = line.replace(/^[•\-\*▪▫]\s*/, "").trim();
    const lastDescLine = descBuffer.length > 0 ? descBuffer[descBuffer.length - 1].trim() : "";
    const previousIsLabel = /^(?:[•●▪▫\-*]\s*)?(?:tech(?:nology)?\s+stack|technology\s+stack|tools(?:\s+used)?|built\s+with|stack|technologies|technology)\s*[:\-–—]/i.test(lastDescLine);
    const isContinuation =
      !previousIsLabel &&
      !isBullet &&
      current &&
      descBuffer.length > 0 &&
      (
        /^[a-z]/.test(line) ||
        /^[0-9]/.test(line) ||
        line.length < 25 ||
        /^(and|or|with|using|to|by|in|on|for|from|at|into|across|over|implementing|building|developing|visualized|improving|backend|frontend|framework)\b/i.test(line) ||
        lastDescLine.endsWith(",") ||
        /\b(a|an|the|with|and|or|in|on|to|for|of|from|using|by|via|into|across|over|through|between|during|under|without|including|such as|as well as)$/i.test(lastDescLine) ||
        (!/[.!?:]$/.test(lastDescLine) && !line.includes(" | ") && !line.includes(" - ") && !line.includes(" – ") && !line.includes(" — "))
      );

    if (!isBullet && !isContinuation && current && /[.!?]$/.test(line) && !/\s[-–—]\s/.test(line)) {
      descBuffer.push(descBuffer.length === 0 ? line : `• ${line}`);
      continue;
    }

    // Tech-stack-only lines (e.g. "React, JavaScript, Tailwind CSS, Python…") attach to current project
    const techTokenCount = (line.match(/,/g) || []).length;
    const looksLikeTechStackOnly =
      !isBullet &&
      techTokenCount >= 2 &&
      line.length < 220 &&
      !/[.!?]$/.test(line) &&
      KNOWN_TECH_KEYWORDS.test(line) &&
      !/\b(platform|application|system|project|engine|detector|generator|manager|assistant)\b/i.test(line);

    if (looksLikeTechStackOnly && current) {
      descBuffer.push(line);
      continue;
    }

    if (!isBullet && !isContinuation) {
      if (looksLikeTechStackOnly) {
        unmatched.push(line);
        continue;
      }
      commitCurrent();
      current = readProjectHeader(line);
      continue;
    }

    if (isBullet && !current) {
      const looksLikeHeading = bulletText.length > 0 && bulletText.length < 90 && !/[.!?]$/.test(bulletText) && !/^[a-z]/.test(bulletText);
      if (looksLikeHeading) {
        commitCurrent();
        current = readProjectHeader(bulletText);
      } else unmatched.push(line);
      continue;
    }

    if (current) {
      const cleanLine = isBullet ? bulletText : line;
      if (/^(?:tech(?:nology)?\s+stack|technology\s+stack|tools(?:\s+used)?|built\s+with|stack|technologies|technology)\s*[:\-–—]/i.test(cleanLine)) {
        descBuffer.push(cleanLine);
      } else if (isBullet || descBuffer.length === 0) {
        descBuffer.push(cleanLine);
      } else {
        const lastIdx = descBuffer.length - 1;
        descBuffer[lastIdx] = `${descBuffer[lastIdx]} ${cleanLine}`;
      }
    } else {
      unmatched.push(line);
    }
  }

  commitCurrent();
  return { projects, unmatched };
}

function parseCertificationsFromLines(lines: string[]): ParsedCertification[] {
  const certs: ParsedCertification[] = [];
  for (const rawLine of lines) {
    const cleaned = rawLine.replace(/^[•\-\*▪▫]\s*/, "").trim();
    if (!cleaned) continue;

    // Check for "Cert Name - Issuer (Date)" or "Cert Name by Issuer" or "Cert Name   Issuer"
    // Use \s+[-|–—]\s+ so we don't break hyphenated words like Runner-Up
    const parts = cleaned
      .split(/\s{2,}|\s+[-|–—]\s+|\s+by\s+|\s+from\s+/i)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      certs.push({
        name: parts[0].slice(0, 255),
        issuer: parts.slice(1).join(" - ").slice(0, 255),
      });
    } else {
      certs.push({
        name: cleaned.slice(0, 255),
      });
    }
  }
  return certs;
}

function parseAchievementsFromLines(lines: string[]): ParsedAchievement[] {
  const achs: ParsedAchievement[] = [];
  for (const rawLine of lines) {
    const cleaned = rawLine.replace(/^[•\-\*▪▫\^]\s*/, "").trim();
    if (!cleaned) continue;

    const parts = cleaned
      .split(/\s{2,}|\s+[-|–—]\s+|\s+by\s+|\s+from\s+/i)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      achs.push({
        title: parts[0].slice(0, 255),
        organization: parts[1].slice(0, 255),
        description: parts.slice(2).join(" - ").slice(0, 1000) || undefined,
      });
    } else {
      achs.push({
        title: cleaned.slice(0, 255),
      });
    }
  }
  return achs;
}

function categorizeSkill(name: string): string {
  const normalized = normalizeSkillName(name);
  const classified = classifySkill(normalized);
  return normalizeExtractionSkillCategory(classified.primaryCategory);
}

function extractHeaderInfo(
  headerLines: string[],
  fullText: string,
  embeddedLinks: string[] = []
): {
  fullName?: string;
  professionalTitle?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  implicitSummary?: string;
} {
  // 1. Email: Check embedded mailto: link first, then regex in full document text
  const embeddedMail = embeddedLinks
    .find((u) => /^mailto:/i.test(u))
    ?.replace(/^mailto:/i, "")
    .trim();
  const email = embeddedMail || fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const phone = fullText.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\+?\d[\d\s().-]{7,}\d/)?.[0]?.trim();

  // 2. LinkedIn: Support embedded link annotations, typos like "lnkedin", "linkdin", "lnkd.in", and whole-page text
  const embeddedLi = embeddedLinks.find((u) => /linkedin\.com|lnkd\.in/i.test(u));
  let linkedin = embeddedLi;

  // Direct URL in document text (supports linkedin.com, lnkedin.com, linkdin.com, lnkd.in, etc.)
  if (!linkedin) {
    linkedin = fullText.match(/(?:https?:\/\/)?(?:www\.)?(?:linkedin|lnkedin|linkdin|likedin|lnkd)\.(?:com|in)\/(?:in\/[^\s,|—–•\)]+|[^\s,|—–•\)]+)/i)?.[0];
  }

  // Label e.g. "LinkedIn: username", "lnkedin: username", "LinkedIn - username", "li/username"
  if (!linkedin) {
    const liMatch = fullText.match(/(?:^|[\s•|—–-])(?:linkedin|lnkedin|linkdin|likedin|li)\s*[:\-\/]?\s*(?:in\/)?([a-zA-Z0-9_\-\s]+?)(?=(?:\s{2,}|\r?\n|\||•|—|–|Github|Email|Phone|$))/i);
    if (liMatch && liMatch[1]) {
      const cleanLi = liMatch[1].trim();
      if (cleanLi.length > 2 && !/^(?:com|profile|link|url|user)$/i.test(cleanLi)) {
        const slug = cleanLi.includes(" ") ? cleanLi.replace(/\s+/g, "-").toLowerCase() : cleanLi;
        linkedin = `https://linkedin.com/in/${slug}`;
      }
    }
  }

  // If the document has a standalone "Linkedin" or "lnkedin" anchor word (link only):
  if (!linkedin && /(?:^|[\s•|—–-])(?:linkedin|lnkedin|linkdin|likedin)\b/i.test(fullText)) {
    // If an embedded link was present that isn't mailto or github, associate it
    const candidate = embeddedLinks.find((u) => !/^mailto:/i.test(u) && !/github\.com/i.test(u));
    if (candidate) {
      linkedin = candidate;
    }
  }

  // Normalize LinkedIn format
  if (linkedin) {
    linkedin = linkedin.trim().replace(/^https?:(?!\/\/)/i, "https://");
    if (!/^https?:\/\//i.test(linkedin)) {
      linkedin = `https://${linkedin}`;
    }
    linkedin = linkedin.replace(/[.,;:)\]}>"'/\\]+$/, "");
  }

  // 3. GitHub: Support embedded links, direct URLs, and labels
  const embeddedGh = embeddedLinks.find((u) => /github\.com/i.test(u));
  let github = embeddedGh;
  if (!github) {
    github = fullText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_\-\.]+)/i)?.[0];
  }
  if (!github) {
    const ghMatch = fullText.match(/(?:^|[\s•|—–-])(?:github|gh)\s*[:\-\/]?\s*([a-zA-Z0-9_\-\.]+)/i);
    if (ghMatch && ghMatch[1] && !/^(?:com|org|io|link|url|user)$/i.test(ghMatch[1])) {
      github = `https://github.com/${ghMatch[1]}`;
    }
  }
  if (github) {
    github = github.trim().replace(/^https?:(?!\/\/)/i, "https://");
    if (!/^https?:\/\//i.test(github)) {
      github = `https://${github}`;
    }
    github = github.replace(/[.,;:)\]}>"'/\\]+$/, "");
  }

  // 4. Portfolio / Personal Website
  const embeddedPortfolio = embeddedLinks.find(
    (u) => !/linkedin\.com|lnkd\.in|github\.com|^mailto:/i.test(u) && /^https?:\/\//i.test(u)
  );
  let portfolio =
    embeddedPortfolio ||
    fullText.match(/https?:\/\/(?!(?:www\.)?(?:linkedin|lnkedin|linkdin|github)\.com)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}[^\s,)]*/i)?.[0];
  if (portfolio) {
    portfolio = portfolio.trim().replace(/[.,;:)\]}>"']+$/, "");
  }

  let location: string | undefined;
  let professionalTitle: string | undefined;
  let implicitSummary: string | undefined;
  const summaryLines: string[] = [];

  type ScoredCandidate = { line: string; score: number };
  const nameCandidates: ScoredCandidate[] = [];

  for (let i = 0; i < headerLines.length; i++) {
    const rawLine = headerLines[i].trim();
    if (!rawLine) continue;

    // Check if line is a contact line (email, phone, links, pipes)
    const isContactLine =
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(rawLine) ||
      /\b(?:github|linkedin|portfolio|leetcode|hackerrank|codechef|codeforces)\b/i.test(rawLine) ||
      /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/.test(rawLine) ||
      (rawLine.includes("|") && rawLine.split("|").length >= 2);

    // Strip known contact identifiers and URLs from line before evaluation
    let clean = rawLine
      .replace(/https?:\/\/[^\s]+/gi, "")
      .replace(/\b(?:github|gh)\s*[:\-\/]?\s*[a-zA-Z0-9_\-\.]+/gi, "")
      .replace(/\b(?:linkedin|lnkedin|linkdin|likedin|li)\s*[:\-\/]?\s*(?:in\/)?[a-zA-Z0-9_\-\s]+?(?=(?:\s{2,}|\r?\n|\||•|—|–|$))/gi, "")
      .replace(/\b(?:linkedin|lnkedin|linkdin|likedin)\b/gi, "")
      .replace(/\b(?:github|gh|portfolio|leetcode|hackerrank|codechef|codeforces)\b/gi, "")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
      .replace(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/g, "")
      .replace(/^[|•–—\-\s]+|[|•–—\-\s]+$/g, "")
      .trim();

    // Check if line is part of a summary paragraph (narrative text) - NEVER true for contact lines!
    const isSummaryLike =
      !isContactLine &&
      (
        (rawLine.length > 70 && !rawLine.includes("|")) ||
        rawLine.split(/\s+/).length > 12 ||
        /\b(with \d+\+?\s+years?|experience building|hands-on experience|proven track record|skilled in|passionate about|specialized in|demonstrated history|delivering scalable)\b/i.test(rawLine)
      );

    if (isSummaryLike) {
      summaryLines.push(rawLine);
      continue;
    }

    if (!clean) continue;

    // Location check: "City, State", "City, Country"
    const isLocation =
      !location &&
      clean.length < 60 &&
      !JOB_TITLE_KEYWORDS.test(clean) &&
      (
        /^[A-Za-z\s.'-]+,\s*[A-Za-z\s.'-]+$/.test(clean) ||
        /\b(telangana|andhra|karnataka|maharashtra|tamil nadu|delhi|mumbai|bangalore|hyderabad|pune|chennai|california|texas|ny|new york|remote|india|usa|uk)\b/i.test(clean)
      );

    if (isLocation) {
      location = clean;
      continue;
    }

    // Professional Title check: "Python AI Engineer | GenAI"
    const isTitle =
      !professionalTitle &&
      clean.length < 70 &&
      (
        ((clean.includes(" | ") || clean.includes(" - ") || clean.includes(" / ")) && JOB_TITLE_KEYWORDS.test(clean)) ||
        (JOB_TITLE_KEYWORDS.test(clean) && !clean.includes(",") && clean.split(/\s+/).length <= 6)
      );

    if (isTitle) {
      professionalTitle = clean;
      continue;
    }

    // Candidate Name evaluation
    const words = clean.split(/\s+/);
    if (
      words.length >= 1 &&
      words.length <= 5 &&
      clean.length <= 40 &&
      !clean.includes("@") &&
      !clean.includes(":") &&
      !clean.includes(";") &&
      !clean.includes("|") &&
      !clean.includes("/") &&
      !/^\+?\d/.test(clean) &&
      !/^(resume|curriculum vitae|cv|page\s*\d+)$/i.test(clean) &&
      !JOB_TITLE_KEYWORDS.test(clean)
    ) {
      let score = 10;
      // All uppercase is very common for candidate header names e.g. "KONDA VENKATA GANESH"
      if (clean === clean.toUpperCase() && /[A-Z]/.test(clean)) {
        score += 30;
      }
      // Proper Title Case
      if (/^[A-Z][a-z]+(\s+[A-Z][a-z]+)*$/.test(clean)) {
        score += 20;
      }
      // 2 or 3 words
      if (words.length >= 2 && words.length <= 3) {
        score += 15;
      }
      // No lowercase English stop-words
      if (!/\b(with|and|the|for|in|at|to|from|by)\b/i.test(clean)) {
        score += 10;
      }
      nameCandidates.push({ line: clean, score });
    }
  }

  if (summaryLines.length > 0) {
    implicitSummary = summaryLines.join(" ").replace(/\s{2,}/g, " ").trim();
  }

  // Sort candidate names by highest confidence score
  nameCandidates.sort((a, b) => b.score - a.score);
  const fullName = nameCandidates[0]?.line;

  return {
    fullName,
    professionalTitle,
    email,
    phone,
    location,
    linkedin,
    github,
    portfolio,
    implicitSummary,
  };
}

export function parseResumeText(rawText: string, embeddedLinks: string[] = []): ParsedResume {
  const text = sanitizePdfText(rawText);
  const allLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Group lines by detected section
  const sections: Record<SectionKey, string[]> = {
    header: [],
    summary: [],
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
    achievements: [],
    languages: [],
  };

  const detectedSectionOrder: string[] = [];
  let currentSection: SectionKey = "header";
  let absorbingCustomSection = false;

  for (const line of allLines) {
    if (/^soft skills?(?:\s*&\s*abilities)?$/i.test(line)) {
      absorbingCustomSection = false;
      currentSection = "skills";
      sections.skills.push("Soft Skills:");
      if (!detectedSectionOrder.includes("skills")) detectedSectionOrder.push("skills");
      continue;
    }

    if (matchCustomSectionHeader(line)) {
      absorbingCustomSection = true;
      continue;
    }

    const detected = detectSectionHeading(line);
    if (detected) {
      absorbingCustomSection = false;
      currentSection = detected;
      const mappedKey = detected === "experience" ? "experiences" : detected;
      if (!detectedSectionOrder.includes(mappedKey)) {
        detectedSectionOrder.push(mappedKey);
      }
      continue;
    }
    if (absorbingCustomSection) {
      continue;
    }
    sections[currentSection].push(line);
  }

  // Personal Info & Header Extraction (reads whole document text + all embedded PDF links)
  const headerInfo = extractHeaderInfo(sections.header, text, embeddedLinks);

  // Fallback: If text mentions linkedin/lnkedin and candidate name is known
  if (!headerInfo.linkedin && /(?:^|[\s•|—–-])(?:linkedin|lnkedin|linkdin|likedin)\b/i.test(text) && headerInfo.fullName) {
    const slug = headerInfo.fullName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slug.length > 2) {
      headerInfo.linkedin = `https://linkedin.com/in/${slug}`;
    }
  }

  // Summary: use explicit section if present, otherwise implicit from header
  let summary: string | undefined;
  if (sections.summary.length > 0) {
    // Filter out only standalone contact lines (e.g. pure email or phone number)
    const validLines = sections.summary.filter((l) => {
      const line = l.trim();
      if (!line) return false;
      const isPureContact =
        line.length < 80 &&
        (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(line) ||
         /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/.test(line)) &&
        !/\b(experience|developer|engineer|specialist|skilled|motivated|passionate|delivering|designing|proficient|building|expertise)\b/i.test(line);
      return !isPureContact;
    });
    const joined = validLines.join(" ").replace(/\s{2,}/g, " ").trim();
    if (joined.length >= 15) {
      summary = joined;
    }
  } else if (headerInfo.implicitSummary) {
    summary = headerInfo.implicitSummary;
  }

  if (summary && !detectedSectionOrder.includes("summary")) {
    detectedSectionOrder.unshift("summary");
  }

  // Skills Parsing
  // Merge wrapped continuation lines (e.g. "Azure (VMs, AKS, Load" followed by "Balancer)")
  const mergedSkillLines: string[] = [];
  for (const rawLine of sections.skills) {
    const line = rawLine.trim();
    if (!line) continue;
    const isBulletOrHeader = /^[•\-\*▪▫\^]/.test(line) || (line.includes(":") && line.indexOf(":") < 45);
    if (!isBulletOrHeader && mergedSkillLines.length > 0) {
      mergedSkillLines[mergedSkillLines.length - 1] += ` ${line}`;
    } else {
      mergedSkillLines.push(line);
    }
  }

  const skillsRaw: { name: string; category: string }[] = [];
  for (const line of mergedSkillLines) {
    const cleanLine = line.replace(/^[•\-\*▪▫\^]\s*/, "").trim();
    const colonIdx = cleanLine.indexOf(":");
    if (colonIdx > 0 && colonIdx < 45) {
      const heading = cleanLine
        .slice(0, colonIdx)
        .trim()
        .toLowerCase()
        .replace(/\s*\/\s*/g, "/")
        .replace(/\s*&\s*/g, " & ");
      const rest = cleanLine.slice(colonIdx + 1).trim();
      const mappedCategory = normalizeExtractionSkillCategory(heading);
      if (rest.length > 0) {
        // Expand parenthesized tools e.g. "AWS (EC2, S3) -> AWS, EC2, S3"
        const expandedRest = rest.replace(/\s*\(([^)]+)\)/g, ", $1");
        expandedRest
          .split(/[,;•|·]/)
          .map((s) => s.trim().replace(/^[\(\)\[\]]+|[\(\)\[\]]+$/g, ""))
          .filter((s) => s.length > 1)
          .forEach((name) => {
            const norm = normalizeSkillName(name).normalizedName || name;
            skillsRaw.push({ name: norm, category: mappedCategory });
          });
        continue;
      }
    }
    // Plain line list
    const expandedLine = cleanLine.replace(/\s*\(([^)]+)\)/g, ", $1");
    expandedLine
      .split(/[,;•|·]/)
      .map((s) => s.trim().replace(/^[\(\)\[\]]+|[\(\)\[\]]+$/g, ""))
      .filter((s) => s.length > 1)
      .forEach((name) => {
        const norm = normalizeSkillName(name).normalizedName || name;
        skillsRaw.push({ name: norm, category: categorizeSkill(norm) });
      });
  }

  const seenSkills = new Set<string>();
  const skills = skillsRaw
    .filter(({ name }) => {
      const key = name.toLowerCase();
      if (seenSkills.has(key)) return false;
      seenSkills.add(key);
      return true;
    })
    .slice(0, 100);

  // Languages
  const languages = sections.languages
    .flatMap((line) => line.split(/[,|;•·]/))
    .map((lang) => lang.replace(/^[•\-\*\s]+/, "").trim())
    .filter((lang) => lang.length > 1)
    .filter((lang, index, values) => values.findIndex((v) => v.toLowerCase() === lang.toLowerCase()) === index)
    .slice(0, 50);

  // Experiences, Education, Projects, Certifications
  const parsedExperience = parseExperiencesFromLines(sections.experience);
  const experiences = parsedExperience.experiences;
  const education = parseEducationFromLines(sections.education);
  const parsedProjects = parseProjectsFromLines(sections.projects);
  const projects = parsedProjects.projects;
  const unmatchedText = [...parsedExperience.unmatched, ...parsedProjects.unmatched];
  const certifications = parseCertificationsFromLines(sections.certifications);
  const achievements = parseAchievementsFromLines(sections.achievements);

  // Infer professionalTitle if missing from header:
  let professionalTitle = headerInfo.professionalTitle;
  if (!professionalTitle) {
    if (
      experiences.length > 0 &&
      experiences[0].jobTitle &&
      !/^(?:Professional Role|Role \/ Position)$/i.test(experiences[0].jobTitle)
    ) {
      professionalTitle = experiences[0].jobTitle;
    } else if (summary) {
      const summaryMatch = summary.match(
        /\b(?:motivated|experienced|certified|passionate|results-driven|detail-oriented)?\s*(?:and\s+[\w-]+\s+)?([A-Za-z/]+(?:\s+[A-Za-z/]+){0,2}\s+(?:Engineer|Developer|Consultant|Architect|Designer|Specialist|Administrator|Lead|Manager|Scientist|Analyst))\b/i
      );
      if (summaryMatch) {
        professionalTitle = summaryMatch[1].trim();
      }
    }
  }

  return {
    personal: {
      ...(headerInfo.fullName ? { fullName: headerInfo.fullName.slice(0, 255) } : {}),
      ...(professionalTitle ? { professionalTitle: professionalTitle.slice(0, 255) } : {}),
      ...(headerInfo.email ? { email: headerInfo.email } : {}),
      ...(headerInfo.phone ? { phone: headerInfo.phone.slice(0, 50) } : {}),
      ...(headerInfo.location ? { location: headerInfo.location.slice(0, 100) } : {}),
      ...(headerInfo.linkedin ? { linkedin: headerInfo.linkedin } : {}),
      ...(headerInfo.github ? { github: headerInfo.github } : {}),
      ...(headerInfo.portfolio ? { portfolio: headerInfo.portfolio } : {}),
    },
    ...(summary ? { summary: summary.slice(0, 5000) } : {}),
    skills,
    languages,
    experiences,
    education,
    projects,
    certifications,
    achievements,
    sectionOrder: detectedSectionOrder,
    unmatchedText,
    confidence: {
      fullName: headerInfo.fullName ? "high" : "low",
      email: headerInfo.email ? "high" : "low",
      phone: headerInfo.phone ? "high" : "low",
      summary: summary ? "high" : "low",
      skills: skills.length > 0 ? "high" : "low",
      languages: languages.length > 0 ? "high" : "low",
      experiences: experiences.length > 0 ? "high" : "low",
      education: education.length > 0 ? "high" : "low",
      projects: projects.length > 0 ? "high" : "low",
      certifications: certifications.length > 0 ? "high" : "low",
      achievements: achievements.length > 0 ? "high" : "low",
    },
  };
}
