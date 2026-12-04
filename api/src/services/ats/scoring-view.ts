import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { isInternshipLabel } from "./resume-text";

export interface ScoringSnapshot {
  professionalSummary?: string | null;
  customSections?: unknown;
  personal?: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    location?: string | null;
    linkedin?: string | null;
    github?: string | null;
    portfolio?: string | null;
  } | null;
  experiences?: Array<{
    jobTitle?: string | null;
    company?: string | null;
    startDate?: Date | string | null;
    endDate?: Date | string | null;
    currentlyWorking?: boolean | null;
    description?: string | null;
    bulletPoints?: string[] | null;
    employmentType?: string | null;
  }>;
  education?: Array<{
    degree?: string | null;
    fieldOfStudy?: string | null;
    institution?: string | null;
    startDate?: Date | string | null;
    endDate?: Date | string | null;
    gpa?: string | null;
  }>;
  skills?: Array<{ name?: string | null; category?: string | null }>;
  projects?: Array<{
    name?: string | null;
    description?: string | null;
    technologies?: string | null;
    bulletPoints?: string[] | null;
    projectUrl?: string | null;
    githubUrl?: string | null;
  }>;
  certifications?: Array<{
    name?: string | null;
    issuer?: string | null;
    issueDate?: Date | string | null;
  }>;
}

function monthStamp(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function evidence(value: string | null | undefined) {
  const text = value?.trim() || "";
  return text ? { value: text, evidence: text, source: "database" } : undefined;
}

function sameRole(leftTitle: string, leftCompany: string, rightTitle: string, rightCompany: string): boolean {
  const titleMatches = leftTitle.trim().toLowerCase() === rightTitle.trim().toLowerCase();
  const leftOrg = leftCompany.trim().toLowerCase();
  const rightOrg = rightCompany.trim().toLowerCase();
  if (!titleMatches || !leftTitle.trim()) return false;
  if (leftOrg && rightOrg) return leftOrg === rightOrg;
  return !leftOrg && !rightOrg;
}

function technologiesFromCanonical(canonical: CanonicalResume, title: string, company: string): string[] {
  const job = (canonical.professional_experience || []).find((entry) => sameRole(entry.job_title || "", entry.company || "", title, company));
  if (job?.technologies?.length) return job.technologies.filter((item) => item.trim());
  const internship = (canonical.internship_experience || []).find((entry) => sameRole(entry.role || "", entry.company || "", title, company));
  return (internship?.technologies || []).filter((item) => item.trim());
}

export function canonicalForScoring(stored: CanonicalResume | null, snapshot: ScoringSnapshot): CanonicalResume {
  const canonical = CanonicalResumeSchema.parse(stored ? structuredClone(stored) : {});
  const personal = snapshot.personal;
  if (personal) {
    canonical.contact_information = {
      ...canonical.contact_information,
      ...(evidence(personal.fullName) ? { full_name: evidence(personal.fullName) } : {}),
      ...(evidence(personal.email) ? { email: evidence(personal.email) } : {}),
      ...(evidence(personal.phone) ? { phone: evidence(personal.phone) } : {}),
      ...(evidence(personal.location) ? { location: evidence(personal.location) } : {}),
      ...(evidence(personal.linkedin) ? { linkedin: evidence(personal.linkedin) } : {}),
      ...(evidence(personal.github) ? { github: evidence(personal.github) } : {}),
      ...(evidence(personal.portfolio) ? { portfolio: evidence(personal.portfolio) } : {}),
    };
  }

  if (typeof snapshot.professionalSummary === "string") {
    canonical.professional_summary = {
      ...canonical.professional_summary,
      raw_text: snapshot.professionalSummary,
    };
  }

  if (Array.isArray(snapshot.customSections) && snapshot.customSections.length > 0) {
    canonical.custom_sections = snapshot.customSections as CanonicalResume["custom_sections"];
  }

  if (snapshot.experiences && snapshot.experiences.length > 0) {
    const jobs = [];
    const internships = [];
    const source = CanonicalResumeSchema.parse(stored ? structuredClone(stored) : {});
    for (const entry of snapshot.experiences) {
      const start = monthStamp(entry.startDate);
      const end = entry.currentlyWorking ? "Present" : monthStamp(entry.endDate);
      const dates = start ? `${start}${end ? ` - ${end}` : ""}` : "";
      const technologies = technologiesFromCanonical(source, entry.jobTitle || "", entry.company || "");
      if (isInternshipLabel(entry.jobTitle, entry.employmentType)) {
        internships.push({
          company: entry.company || "",
          role: entry.jobTitle || "",
          dates,
          technologies,
          skills: [],
          responsibilities: entry.bulletPoints || [],
          projects: [],
          achievements: [],
          measurable_results: [],
          description: entry.description || null,
        });
      } else {
        jobs.push({
          company: entry.company || "",
          job_title: entry.jobTitle || "",
          dates,
          current_status: Boolean(entry.currentlyWorking),
          responsibilities: entry.bulletPoints || [],
          technologies,
          projects: [],
          achievements: [],
          measurable_results: [],
          description: entry.description || null,
        });
      }
    }
    canonical.professional_experience = jobs;
    if (internships.length > 0) canonical.internship_experience = internships;
  }

  if (snapshot.education && snapshot.education.length > 0) {
    canonical.education = snapshot.education.map((entry) => ({
      degree: entry.degree || "",
      field_of_study: entry.fieldOfStudy || null,
      institution: entry.institution || "",
      start_date: monthStamp(entry.startDate) || null,
      end_date: monthStamp(entry.endDate) || null,
      cgpa: entry.gpa || null,
    }));
  }

  if (snapshot.skills && snapshot.skills.length > 0) {
    const categorized: Record<string, string[]> = {};
    for (const skill of snapshot.skills) {
      const name = skill.name?.trim();
      if (!name) continue;
      const category = skill.category?.trim() || "other";
      categorized[category] = [...(categorized[category] || []), name];
    }
    canonical.skills = {
      ...canonical.skills,
      categorized,
      normalized: Object.values(categorized).flat(),
    };
  }

  if (snapshot.projects && snapshot.projects.length > 0) {
    canonical.projects = snapshot.projects.map((project) => ({
      name: project.name || "",
      technologies: (project.technologies || "").split(",").map((item) => item.trim()).filter(Boolean),
      frameworks: [],
      tools: [],
      complexity: "unknown" as const,
      original_description: project.bulletPoints?.length ? project.bulletPoints.join("\n") : project.description || null,
      url: project.projectUrl || null,
      github_url: project.githubUrl || null,
    }));
  }

  if (snapshot.certifications && snapshot.certifications.length > 0) {
    canonical.certifications = snapshot.certifications.map((entry) => ({
      name: entry.name || "",
      issuer: entry.issuer || null,
      date: monthStamp(entry.issueDate) || null,
      related_skills: [],
    }));
  }

  return canonical;
}
