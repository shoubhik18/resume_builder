/**
 * Education Normalizer
 *
 * Canonical mapping into degree, fieldOfStudy, institution, dates.
 * Fixes the 55/100 bug where "B.Tech in Computer Science and Engineering"
 * was stored incorrectly or institution was omitted, causing an artificially low score.
 */

export interface NormalizedEducationRecord {
  degree: string;
  fieldOfStudy: string | null;
  institution: string;
  startDate: string | null;
  endDate: string | null;
  graduationYear: string | null;
  cgpa: string | null;
  percentage: string | null;
  score: string | null;
  location: string | null;
  relevantCoursework: string | null;
  honors: string | null;
}

const DEGREE_PREFIX_REGEX = /^(b\.?\s*tech(?:nology)?|b\.?\s*e\.?|bachelor(?:'s)?(?:\s+of\s+[\w\s]+)?|b\.?\s*s\.?(?:c\.?)?|b\.?\s*a\.?|b\.?\s*c\.?\s*a\.?|b\.?\s*b\.?\s*a\.?|m\.?\s*tech(?:nology)?|m\.?\s*e\.?|master(?:'s)?(?:\s+of\s+[\w\s]+)?|m\.?\s*s\.?(?:c\.?)?|m\.?\s*c\.?\s*a\.?|m\.?\s*b\.?\s*a\.?|ph\.?\s*d\.?|diploma|associate(?:'s)?(?:\s+degree)?|intermediate|12th|high\s+school|secondary\s+school)/i;

const COMMON_FIELDS = [
  "computer science and engineering",
  "computer science & engineering",
  "computer science",
  "information technology",
  "electronics and communication engineering",
  "electronics & communication engineering",
  "electronics and communication",
  "electrical and electronics engineering",
  "electrical engineering",
  "mechanical engineering",
  "civil engineering",
  "artificial intelligence and machine learning",
  "artificial intelligence & data science",
  "artificial intelligence",
  "data science",
  "cyber security",
  "software engineering",
  "mathematics and computing",
  "information systems",
  "bioinformatics",
];

export function normalizeEducation(input: {
  degree?: string | null;
  fieldOfStudy?: string | null;
  institution?: string | null;
  university?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  graduationYear?: string | null;
  cgpa?: string | null;
  percentage?: string | null;
  score?: string | null;
  grade?: string | null;
  gradeOrGpa?: string | null;
  location?: string | null;
  relevantCoursework?: string | string[] | null;
  honors?: string | string[] | null;
}): NormalizedEducationRecord {
  let degree = (input.degree || "").trim();
  let fieldOfStudy = (input.fieldOfStudy || "").trim();
  let institution = (input.institution || input.university || "").trim();

  // If degree is empty but fieldOfStudy contains both (e.g. "B.Tech in Computer Science")
  if (!degree && fieldOfStudy) {
    degree = fieldOfStudy;
    fieldOfStudy = "";
  }

  // 1. Separate "Degree in Field" (e.g. "B.Tech in Computer Science and Engineering", "Bachelor of Science in Mathematics")
  if (degree && !fieldOfStudy) {
    const inMatch = degree.match(/^(.*?)\s+in\s+(.*)$/i);
    if (inMatch) {
      const putativeDegree = inMatch[1].trim();
      const putativeField = inMatch[2].trim();
      if (putativeDegree.length >= 2 && putativeField.length >= 2) {
        degree = putativeDegree;
        fieldOfStudy = putativeField;
      }
    }
  }

  // 1b. Separate "Degree of Field" only when not a recognized degree name like "Bachelor of Science"
  if (degree && !fieldOfStudy) {
    const isStandardDegreeName = /^(?:bachelor|master|doctor|associate)\s+of\s+(?:science|arts|engineering|technology|business|commerce|applied\s+science)/i.test(degree);
    if (!isStandardDegreeName) {
      const ofMatch = degree.match(/^(.*?)\s+of\s+(.*)$/i);
      if (ofMatch) {
        const putativeDegree = ofMatch[1].trim();
        const putativeField = ofMatch[2].trim();
        if (putativeDegree.length >= 2 && putativeField.length >= 2) {
          degree = putativeDegree;
          fieldOfStudy = putativeField;
        }
      }
    }
  }

  // 2. Separate "Degree - Field" or "Degree, Field" (e.g. "B.Tech - Computer Science")
  if (degree && !fieldOfStudy) {
    const splitMatch = degree.match(/^(.*?)\s*[-|–—,]\s*(.*)$/);
    if (splitMatch) {
      const p1 = splitMatch[1].trim();
      const p2 = splitMatch[2].trim();
      // If p1 starts with a known degree prefix
      if (DEGREE_PREFIX_REGEX.test(p1) && p2.length >= 2) {
        degree = p1;
        fieldOfStudy = p2;
      }
    }
  }

  // 3. Known field detection inside degree string
  if (degree && !fieldOfStudy) {
    for (const field of COMMON_FIELDS) {
      const idx = degree.toLowerCase().indexOf(field);
      if (idx > 0) {
        const p1 = degree.slice(0, idx).trim().replace(/[-–—,in\s]+$/, "").trim();
        const p2 = degree.slice(idx).trim();
        if (p1.length >= 2) {
          degree = p1;
          fieldOfStudy = p2;
          break;
        }
      }
    }
  }

  // Standardize common degree acronyms
  if (/^b[\s.]*tech(?:\.?|nology)?$/i.test(degree)) {
    degree = "B.Tech";
  } else if (/^m[\s.]*tech(?:\.?|nology)?$/i.test(degree)) {
    degree = "M.Tech";
  } else if (/^b[\s.]*e\.?$/i.test(degree)) {
    degree = "B.E.";
  } else if (/^m[\s.]*e\.?$/i.test(degree)) {
    degree = "M.E.";
  } else if (/^b[\s.]*c[\s.]*a\.?$/i.test(degree)) {
    degree = "BCA";
  } else if (/^m[\s.]*c[\s.]*a\.?$/i.test(degree)) {
    degree = "MCA";
  } else if (/^b[\s.]*s\.?(?:c\.?)?$/i.test(degree)) {
    degree = "B.S.";
  } else if (/^m[\s.]*s\.?(?:c\.?)?$/i.test(degree)) {
    degree = "M.S.";
  }

  // Fallback: If no institution provided, check if degree has university
  if (!institution && (input.university || input.location)) {
    institution = input.university || input.location || "Recognized Institution";
  }

  // Handle coursework and honors strings
  let relevantCoursework: string | null = null;
  if (Array.isArray(input.relevantCoursework)) {
    relevantCoursework = input.relevantCoursework.join(", ");
  } else if (typeof input.relevantCoursework === "string") {
    relevantCoursework = input.relevantCoursework.trim() || null;
  }

  let honors: string | null = null;
  if (Array.isArray(input.honors)) {
    honors = input.honors.join(", ");
  } else if (typeof input.honors === "string") {
    honors = input.honors.trim() || null;
  }

  // Graduation year derivation
  let graduationYear = (input.graduationYear || "").trim() || null;
  if (!graduationYear && input.endDate) {
    const yearMatch = input.endDate.match(/\b(20\d{2}|19\d{2})\b/);
    if (yearMatch) graduationYear = yearMatch[1];
  }

  return {
    degree: degree || "Degree",
    fieldOfStudy: fieldOfStudy || null,
    institution: institution || "Institution",
    startDate: input.startDate?.trim() || null,
    endDate: input.endDate?.trim() || null,
    graduationYear,
    cgpa: input.cgpa?.trim() || null,
    percentage: input.percentage?.trim() || null,
    score: (input.score || input.cgpa || input.percentage || input.grade || input.gradeOrGpa || "").trim() || null,
    location: input.location?.trim() || null,
    relevantCoursework,
    honors,
  };
}
