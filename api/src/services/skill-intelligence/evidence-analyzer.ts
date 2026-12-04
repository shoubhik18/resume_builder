import { ClassifiedSkill } from "./classifier";
import taxonomyData from "./taxonomy.json";

export type EvidenceStrength = "strong" | "medium" | "weak" | "none";
export type EvidenceSource = "professional_experience" | "project" | "education" | "certification";

export interface SkillEvidenceItem {
  source: EvidenceSource;
  strength: "strong" | "medium" | "weak";
  text?: string;
}

export interface SkillWithEvidence extends ClassifiedSkill {
  listed: boolean;
  evidenceStrength: EvidenceStrength;
  evidence: SkillEvidenceItem[];
}

export interface ResumeSectionContext {
  experiences?: Array<{ description?: string | null; jobTitle?: string | null; company?: string | null }>;
  projects?: Array<{ description?: string | null; name?: string | null; technologies?: string | null }>;
  education?: Array<{ relevantCoursework?: string | null; degree?: string | null; institution?: string | null }>;
  certifications?: Array<{ name?: string | null; issuer?: string | null }>;
}

// Build map of canonical name -> all search patterns
const searchTermsMap = new Map<string, string[]>();
for (const s of taxonomyData.skills) {
  const terms = Array.from(new Set([s.canonical.toLowerCase(), ...s.aliases.map((a) => a.toLowerCase())]));
  searchTermsMap.set(s.canonical.toLowerCase(), terms);
}

/**
 * Checks if a given text contains references to the skill using word boundary regex.
 */
function findSkillMentionsInText(text: string, skillCanonical: string): string[] {
  if (!text) return [];
  const terms = searchTermsMap.get(skillCanonical.toLowerCase()) || [skillCanonical.toLowerCase()];
  const sentences = text.split(/(?<=[.!?\n])\s+/);
  const matchedSentences: string[] = [];

  for (const sentence of sentences) {
    const sLower = sentence.toLowerCase();
    for (const term of terms) {
      if (term.length <= 2) {
        // Strict boundary for short terms like 'c', 'r', 'go', 'js', 'ts'
        const reg = new RegExp(`(^|[^a-zA-Z0-9_#+])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^a-zA-Z0-9_#+]|$)`, "i");
        if (reg.test(sentence)) {
          matchedSentences.push(sentence.trim());
          break;
        }
      } else {
        const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const reg = new RegExp(`\\b${escaped}\\b`, "i");
        if (reg.test(sLower)) {
          matchedSentences.push(sentence.trim());
          break;
        }
      }
    }
  }

  return matchedSentences;
}

/**
 * Determines whether sentence text demonstrates strong execution
 * (e.g. action verbs, metrics, deployment, optimization).
 */
function isStrongEvidenceText(text: string): boolean {
  const actionMetricRegex = /\b(built|developed|engineered|implemented|designed|deployed|optimized|reduced|increased|scaled|architected|migrated|automated|created|delivered|achieved|\d+%\b|\$\d+|\d+\s*ms\b)/i;
  return actionMetricRegex.test(text);
}

/**
 * Cross-references classified skills against experience, projects, education,
 * and certifications to determine evidence strength and compile evidence items.
 */
export function analyzeSkillEvidence(
  skills: ClassifiedSkill[],
  context: ResumeSectionContext
): SkillWithEvidence[] {
  return skills.map((classified) => {
    const evidenceList: SkillEvidenceItem[] = [];
    let hasStrong = false;
    let hasMedium = false;

    // 1. Check Professional Experiences
    if (context.experiences && context.experiences.length > 0) {
      for (const exp of context.experiences) {
        const fullExpText = `${exp.jobTitle || ""} ${exp.company || ""} ${exp.description || ""}`;
        const matches = findSkillMentionsInText(fullExpText, classified.normalizedName);
        if (matches.length > 0) {
          const sampleText = matches[0];
          const isStrong = isStrongEvidenceText(sampleText) || (exp.description && exp.description.length > 60);
          if (isStrong) {
            hasStrong = true;
          } else {
            hasMedium = true;
          }
          evidenceList.push({
            source: "professional_experience",
            strength: isStrong ? "strong" : "medium",
            text: sampleText.slice(0, 160),
          });
        }
      }
    }

    // 2. Check Projects
    if (context.projects && context.projects.length > 0) {
      for (const proj of context.projects) {
        const fullProjText = `${proj.name || ""} ${proj.technologies || ""} ${proj.description || ""}`;
        const matches = findSkillMentionsInText(fullProjText, classified.normalizedName);
        if (matches.length > 0) {
          const sampleText = matches[0];
          const isStrong = isStrongEvidenceText(sampleText) || (proj.description && proj.description.length > 50);
          if (isStrong) {
            hasStrong = true;
          } else {
            hasMedium = true;
          }
          evidenceList.push({
            source: "project",
            strength: isStrong ? "strong" : "medium",
            text: sampleText.slice(0, 160),
          });
        }
      }
    }

    // 3. Check Education / Coursework
    if (context.education && context.education.length > 0) {
      for (const edu of context.education) {
        const eduText = `${edu.degree || ""} ${edu.relevantCoursework || ""}`;
        const matches = findSkillMentionsInText(eduText, classified.normalizedName);
        if (matches.length > 0) {
          hasMedium = true;
          evidenceList.push({
            source: "education",
            strength: "medium",
            text: matches[0].slice(0, 140),
          });
        }
      }
    }

    // 4. Check Certifications
    if (context.certifications && context.certifications.length > 0) {
      for (const cert of context.certifications) {
        const certText = `${cert.name || ""} ${cert.issuer || ""}`;
        const matches = findSkillMentionsInText(certText, classified.normalizedName);
        if (matches.length > 0) {
          hasMedium = true;
          evidenceList.push({
            source: "certification",
            strength: "medium",
            text: certText.slice(0, 140),
          });
        }
      }
    }

    // Compute overall evidence strength
    let evidenceStrength: EvidenceStrength = "weak";
    if (hasStrong) {
      evidenceStrength = "strong";
    } else if (hasMedium) {
      evidenceStrength = "medium";
    } else {
      evidenceStrength = "weak"; // Listed in skills section only
    }

    return {
      ...classified,
      listed: true,
      evidenceStrength,
      evidence: evidenceList,
    };
  });
}
