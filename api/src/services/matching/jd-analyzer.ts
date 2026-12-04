/**
 * Job Description Analyzer Service
 * Parses JD text to extract requirements, skills, experience, and certifications
 */

import { extractKeywords, type CategorizedSkill } from "@/services/parsing/keyword-extractor";

export type ExperienceLevel = "fresher" | "junior" | "mid" | "senior" | "lead" | "unknown";

export type JDAnalysis = {
  jobTitle: string | null;
  requiredExperience: string | null;
  experienceYears: number | null;
  experienceLevel: ExperienceLevel;
  
  technicalSkills: string[];
  softSkills: string[];
  tools: string[];
  certifications: string[];
  
  allKeywords: CategorizedSkill[];
  
  // Parsed sections
  responsibilities: string[];
  qualifications: string[];
};

/**
 * Extract job title from JD text
 */
export function extractJobTitle(text: string): string | null {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  
  // Non-title indicators
  const skipPatterns = [
    /^(?:pg|ug|education|qualification|location|experience|key skills|skills|salary|notice period|job description|about us|company overview|requirements):/i,
    /^(?:job description|overview|requirements|responsibilities|qualifications)$/i,
  ];

  // Common patterns for job titles
  const titlePatterns = [
    /(?:position|role|job title|title):\s*(.+)/i,
    /hiring\s+(?:for\s+)?(.+?)(?:\n|$)/i,
    /^(.+?)\s*(?:position|role|opening)/i,
  ];
  
  // Check first few lines for title
  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const line = lines[i];
    if (skipPatterns.some(sp => sp.test(line))) continue;
    
    for (const pattern of titlePatterns) {
      const match = line.match(pattern);
      if (match && match[1]) {
        const candidate = match[1].replace(/[:\-ΓÇôΓÇö|].*$/, "").trim();
        if (candidate.length > 2 && candidate.length < 100) {
          return candidate;
        }
      }
    }
    
    // If first line looks like a title (capitalized, not too long, no colons)
    if (i === 0 && line.length > 3 && line.length < 70 && /^[A-Z]/.test(line) && !line.includes(":") && !skipPatterns.some(sp => sp.test(line))) {
      return line;
    }
  }
  
  return null;
}

/**
 * Extract experience requirements from JD text
 */
function extractExperience(text: string): {
  raw: string | null;
  years: number | null;
  level: ExperienceLevel;
} {
  const lower = text.toLowerCase();
  
  // Fresher/Entry level patterns
  if (
    lower.includes("fresher") ||
    lower.includes("no experience required") ||
    lower.includes("entry level") ||
    lower.includes("0-1 year")
  ) {
    return { raw: "0-1 years", years: 0, level: "fresher" };
  }
  
  // Extract years patterns
  const yearPatterns = [
    /(\d+)\+?\s*(?:to|\-|ΓÇô)\s*(\d+)\s*years?/i,
    /(\d+)\+\s*years?/i,
    /minimum\s+(\d+)\s*years?/i,
    /at least\s+(\d+)\s*years?/i,
  ];
  
  for (const pattern of yearPatterns) {
    const match = text.match(pattern);
    if (match) {
      const years = parseInt(match[1]);
      let level: ExperienceLevel = "unknown";
      
      if (years === 0 || years === 1) level = "fresher";
      else if (years >= 1 && years <= 2) level = "junior";
      else if (years >= 3 && years <= 5) level = "mid";
      else if (years >= 6 && years <= 9) level = "senior";
      else if (years >= 10) level = "lead";
      
      return {
        raw: match[0],
        years,
        level,
      };
    }
  }
  
  // Level-based patterns
  if (lower.includes("junior") || lower.includes("associate")) {
    return { raw: "Junior level", years: 1, level: "junior" };
  }
  if (lower.includes("mid-level") || lower.includes("intermediate")) {
    return { raw: "Mid level", years: 3, level: "mid" };
  }
  if (lower.includes("senior") || lower.includes("sr.")) {
    return { raw: "Senior level", years: 6, level: "senior" };
  }
  if (lower.includes("lead") || lower.includes("principal") || lower.includes("staff")) {
    return { raw: "Lead level", years: 10, level: "lead" };
  }
  
  return { raw: null, years: null, level: "unknown" };
}

/**
 * Extract sections from JD (responsibilities, qualifications, etc.)
 */
function extractSections(text: string): {
  responsibilities: string[];
  qualifications: string[];
} {
  const responsibilities: string[] = [];
  const qualifications: string[] = [];
  
  const lines = text.split("\n");
  let currentSection: "responsibilities" | "qualifications" | "other" = "other";
  
  for (const line of lines) {
    const trimmed = line.trim();
    const lower = trimmed.toLowerCase();
    
    // Detect section headers
    if (
      lower.includes("responsibilities") ||
      lower.includes("what you'll do") ||
      lower.includes("duties")
    ) {
      currentSection = "responsibilities";
      continue;
    }
    
    if (
      lower.includes("qualifications") ||
      lower.includes("requirements") ||
      lower.includes("what we're looking for") ||
      lower.includes("must have") ||
      lower.includes("skills required")
    ) {
      currentSection = "qualifications";
      continue;
    }
    
    // Skip empty lines and very short lines
    if (trimmed.length < 10) continue;
    
    // Add to appropriate section
    if (currentSection === "responsibilities" && (trimmed.startsWith("-") || trimmed.startsWith("ΓÇó") || trimmed.startsWith("*"))) {
      responsibilities.push(trimmed.replace(/^[-ΓÇó*]\s*/, ""));
    } else if (currentSection === "qualifications" && (trimmed.startsWith("-") || trimmed.startsWith("ΓÇó") || trimmed.startsWith("*"))) {
      qualifications.push(trimmed.replace(/^[-ΓÇó*]\s*/, ""));
    }
  }
  
  return { responsibilities, qualifications };
}

/**
 * Analyze a job description and extract structured data
 */
export function analyzeJobDescription(jdText: string): JDAnalysis {
  // Extract basic info
  const jobTitle = extractJobTitle(jdText);
  const experience = extractExperience(jdText);
  const sections = extractSections(jdText);
  
  // Extract all keywords
  const allKeywords = extractKeywords(jdText);
  
  // Categorize keywords
  const technicalSkills: string[] = [];
  const softSkills: string[] = [];
  const tools: string[] = [];
  const certifications: string[] = [];
  
  for (const keyword of allKeywords) {
    switch (keyword.category) {
      case "technical":
        if (!technicalSkills.includes(keyword.normalized)) {
          technicalSkills.push(keyword.normalized);
        }
        break;
      case "soft":
        if (!softSkills.includes(keyword.normalized)) {
          softSkills.push(keyword.normalized);
        }
        break;
      case "tools":
        if (!tools.includes(keyword.normalized)) {
          tools.push(keyword.normalized);
        }
        break;
      case "certifications":
        if (!certifications.includes(keyword.normalized)) {
          certifications.push(keyword.normalized);
        }
        break;
    }
  }
  
  return {
    jobTitle,
    requiredExperience: experience.raw,
    experienceYears: experience.years,
    experienceLevel: experience.level,
    technicalSkills,
    softSkills,
    tools,
    certifications,
    allKeywords,
    responsibilities: sections.responsibilities,
    qualifications: sections.qualifications,
  };
}

/**
 * Calculate job title match score (0-100)
 */
export function calculateTitleMatch(resumeTitle: string | null, jdTitle: string | null): number {
  if (!resumeTitle || !jdTitle) return 0;
  
  const resumeLower = resumeTitle.toLowerCase();
  const jdLower = jdTitle.toLowerCase();
  
  // Exact match
  if (resumeLower === jdLower) return 100;
  
  // Common title synonyms
  const titleSynonyms: Record<string, string[]> = {
    "software engineer": ["software developer", "programmer", "software engineer", "sde"],
    "frontend developer": ["frontend engineer", "front end developer", "ui developer", "frontend developer"],
    "backend developer": ["backend engineer", "back end developer", "server developer", "backend developer"],
    "full stack": ["fullstack", "full-stack", "full stack"],
    "data scientist": ["data analyst", "ml engineer", "data scientist"],
    "devops": ["devops engineer", "sre", "site reliability engineer", "devops"],
  };
  
  // Check synonym groups
  for (const [canonical, synonyms] of Object.entries(titleSynonyms)) {
    const resumeMatches = synonyms.some(syn => resumeLower.includes(syn));
    const jdMatches = synonyms.some(syn => jdLower.includes(syn));
    
    if (resumeMatches && jdMatches) {
      return 85; // High match for synonyms
    }
  }
  
  // Partial match (one contains the other)
  if (resumeLower.includes(jdLower) || jdLower.includes(resumeLower)) {
    return 70;
  }
  
  // Check for common words
  const resumeWords = resumeLower.split(/\s+/);
  const jdWords = jdLower.split(/\s+/);
  const commonWords = resumeWords.filter(w => jdWords.includes(w) && w.length > 3);
  
  if (commonWords.length > 0) {
    return Math.min(60, commonWords.length * 20);
  }
  
  return 0;
}

/**
 * Calculate experience match score (0-100)
 */
export function calculateExperienceMatch(
  resumeYears: number,
  requiredYears: number | null
): { score: number; gap: string | null } {
  if (requiredYears === null) {
    return { score: 100, gap: null };
  }
  
  // Exact or exceeds requirement
  if (resumeYears >= requiredYears) {
    return { score: 100, gap: null };
  }
  
  // Calculate gap
  const gap = requiredYears - resumeYears;
  const gapPercentage = (gap / requiredYears) * 100;
  
  // Score degrades based on gap
  let score = 100;
  if (gapPercentage < 20) {
    score = 90; // Within 20% is still good
  } else if (gapPercentage < 40) {
    score = 70;
  } else if (gapPercentage < 60) {
    score = 50;
  } else {
    score = 30;
  }
  
  const gapText = gap === 1 
    ? `${gap} year less than required`
    : `${gap} years less than required`;
  
  return { score, gap: gapText };
}
