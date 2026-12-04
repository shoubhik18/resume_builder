import { z } from "zod";
import { CanonicalResume, CanonicalResumeSchema } from "@/services/resume/canonical-resume";

const SKILL_KEYS = [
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
] as const;

const reviewJobSchema = z.object({
  company: z.string().optional().default(""),
  jobTitle: z.string().optional().default(""),
  employmentType: z.string().optional().default(""),
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  isCurrent: z.boolean().optional().default(false),
  description: z.string().optional().default(""),
  responsibilities: z.array(z.string()).optional().default([]),
  technologies: z.array(z.string()).optional().default([]),
  location: z.union([z.string(), z.object({ city: z.string().optional() }).passthrough()]).optional(),
}).passthrough();

const reviewProjectSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional().default(""),
  responsibilities: z.array(z.string()).optional().default([]),
  technologies: z.array(z.string()).optional().default([]),
  githubUrl: z.string().optional().default(""),
  liveUrl: z.string().optional().default(""),
}).passthrough();

const reviewEducationSchema = z.object({
  institution: z.string().optional().default(""),
  degree: z.string().optional().default(""),
  fieldOfStudy: z.string().optional().default(""),
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  grade: z.object({ value: z.string().optional() }).partial().optional(),
}).passthrough();

const reviewCertificationSchema = z.object({
  name: z.string().optional().default(""),
  issuingOrganization: z.string().optional().default(""),
  issueDate: z.string().optional().default(""),
  credentialId: z.string().optional().default(""),
  credentialUrl: z.string().optional().default(""),
});

const reviewAchievementSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional().default(""),
  date: z.string().optional().default(""),
  organization: z.string().optional().default(""),
});

const reviewCustomSectionSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional().default(""),
  section_type: z.string().optional().default("bullets"),
  sectionType: z.string().optional(),
  items: z.array(z.string()).optional().default([]),
  content: z.string().optional().nullable(),
}).passthrough();

export const reviewedResumeSchema = z.object({
  personal: z.object({
    fullName: z.string().optional().default(""),
    jobTitle: z.string().optional().default(""),
    email: z.string().optional().default(""),
    phone: z.string().optional().default(""),
    location: z.union([z.string(), z.object({ city: z.string().optional() }).passthrough()]).optional(),
    linkedIn: z.string().optional().default(""),
    github: z.string().optional().default(""),
    portfolio: z.string().optional().default(""),
    website: z.string().optional().default(""),
  }).partial().optional(),
  summary: z.string().optional(),
  skills: z.record(z.string(), z.array(z.string())).optional(),
  experience: z.array(reviewJobSchema).optional(),
  education: z.array(reviewEducationSchema).optional(),
  projects: z.array(reviewProjectSchema).optional(),
  certifications: z.array(reviewCertificationSchema).optional(),
  achievements: z.array(reviewAchievementSchema).optional(),
  languages: z.array(z.object({
    id: z.string().optional(),
    language: z.string().optional().default(""),
    proficiency: z.string().optional().default(""),
  })).optional(),
  customSections: z.array(reviewCustomSectionSchema).optional(),
  custom_sections: z.array(reviewCustomSectionSchema).optional(),
}).passthrough();

export type ReviewedResumeForm = z.infer<typeof reviewedResumeSchema>;

function locationText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object" && "city" in value) return String((value as { city?: string }).city || "").trim();
  return "";
}

function dateParts(dates?: string | null): { start: string; end: string } {
  const text = (dates || "").trim();
  if (!text) return { start: "", end: "" };
  const parts = text.split(/\s+(?:-|–|—|to)\s+/i);
  if (parts.length >= 2) return { start: parts[0].trim(), end: parts.slice(1).join(" ").trim() };
  return { start: text, end: "" };
}

function evidence(value: string) {
  const text = value.trim();
  return { value: text || null, evidence: text || null, source: "review" };
}

function isFragmentTitle(title: string): boolean {
  const text = title.trim();
  if (!text) return true;
  return /^[•●]/.test(text) || /^o\s+/.test(text) || /^[a-z(]/.test(text) || /\)\s*\.?$/.test(text);
}

export function prepareReviewedCanonical(
  stored: unknown,
  review: z.input<typeof reviewedResumeSchema>
): { ok: true; canonical: CanonicalResume } | { ok: false; error: string } {
  const parsedReview = reviewedResumeSchema.safeParse(review);
  if (!parsedReview.success) return { ok: false, error: "VALIDATION_ERROR" };
  const form = parsedReview.data;
  const base = CanonicalResumeSchema.safeParse(stored ?? {});
  if (!base.success) return { ok: false, error: "VALIDATION_ERROR" };
  const next = structuredClone(base.data);
  const personal = form.personal;

  if (personal) {
    next.contact_information = {
      ...next.contact_information,
      full_name: evidence(personal.fullName || ""),
      email: evidence(personal.email || ""),
      phone: evidence(personal.phone || ""),
      location: evidence(locationText(personal.location)),
      linkedin: evidence(personal.linkedIn || ""),
      github: evidence(personal.github || ""),
      portfolio: evidence(personal.portfolio || personal.website || ""),
      website: evidence(personal.website || ""),
    };
    next.professional_summary = {
      ...next.professional_summary,
      target_role: personal.jobTitle || next.professional_summary?.target_role || null,
    };
  }

  if (typeof form.summary === "string") {
    next.professional_summary = {
      ...next.professional_summary,
      raw_text: form.summary,
    };
  }

  if (form.skills) {
    const categorized: Record<string, string[]> = {};
    for (const key of SKILL_KEYS) {
      const values = form.skills[key];
      if (!Array.isArray(values)) continue;
      const clean = values.map((item) => item.trim()).filter(Boolean);
      if (clean.length > 0) categorized[key] = clean;
    }
    const normalized = Array.from(new Set(Object.values(categorized).flat()));
    next.skills = {
      categorized,
      normalized,
      evidence: normalized.map((skill) => {
        const category = SKILL_KEYS.find((key) => (categorized[key] || []).includes(skill)) || "miscellaneous";
        return {
          skill,
          normalized_skill: skill,
          category,
          evidence_level: "listed_only" as const,
          sources: [{ section: "skills", evidence: skill }],
        };
      }),
    };
  }

  if (form.experience) {
    const storedCount =
      (next.professional_experience?.length ?? 0) + (next.internship_experience?.length ?? 0);
    if (form.experience.length === 0 && storedCount > 0) {
      // Invariant I4: empty review payload must not wipe stored jobs.
    } else {
    const storedJobs = [
      ...(next.professional_experience || []).map((entry) => ({ ...entry, kind: "professional" as const })),
      ...(next.internship_experience || []).map((entry) => ({ company: entry.company, job_title: entry.role, dates: entry.dates, kind: "internship" as const })),
    ];
    const professional: CanonicalResume["professional_experience"] = [];
    const internships: CanonicalResume["internship_experience"] = [];
    for (const job of form.experience) {
      const match = storedJobs.find((entry) =>
        entry.company.trim().toLowerCase() === job.company.trim().toLowerCase() &&
        (entry.job_title || "").trim().toLowerCase() === job.jobTitle.trim().toLowerCase()
      );
      const previous = dateParts(match?.dates);
      const dates = job.startDate.trim() === previous.start && job.endDate.trim() === previous.end
        ? match?.dates || null
        : [job.startDate.trim(), job.endDate.trim()].filter(Boolean).join(" - ") || null;
      const responsibilities = job.responsibilities.map((item) => item.trim()).filter(Boolean);
      const internship = job.employmentType.toLowerCase().includes("intern");
      if (internship) {
        internships.push({
          company: job.company.trim(),
          role: job.jobTitle.trim(),
          dates,
          technologies: job.technologies,
          skills: [],
          responsibilities,
          projects: [],
          achievements: [],
          measurable_results: [],
          description: job.description || null,
        });
      } else {
        professional.push({
          company: job.company.trim(),
          job_title: job.jobTitle.trim(),
          employment_type: job.employmentType || null,
          location: locationText(job.location) || null,
          dates,
          current_status: job.isCurrent || /present|current/i.test(job.endDate),
          responsibilities,
          technologies: job.technologies,
          projects: [],
          achievements: [],
          measurable_results: [],
          description: job.description || null,
        });
      }
    }
    next.professional_experience = professional;
    next.internship_experience = internships;
    }
  }

  if (form.education) {
    next.education = form.education.map((item) => ({
      institution: item.institution || null,
      degree: item.degree || null,
      field_of_study: item.fieldOfStudy || null,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      cgpa: item.grade?.value || null,
    }));
  }

  if (form.projects) {
    next.projects = form.projects.map((project) => ({
      name: project.title.trim(),
      technologies: project.technologies,
      frameworks: [],
      tools: [],
      implementation_details: project.responsibilities.filter(Boolean).join("\n") || null,
      original_description: project.description || null,
      github_url: project.githubUrl || null,
      url: project.liveUrl || null,
      complexity: "basic" as const,
    }));
  }

  if (form.certifications) {
    next.certifications = form.certifications.map((item) => ({
      name: item.name.trim(),
      issuer: item.issuingOrganization.trim() || null,
      date: item.issueDate.trim() || null,
      credential_id: item.credentialId.trim() || null,
      credential_url: item.credentialUrl.trim() || null,
      related_skills: [],
    }));
  }

  if (form.achievements) {
    next.achievements = form.achievements.map((item) => ({
      title: item.title.trim(),
      description: item.description.trim() || null,
      date: item.date.trim() || null,
      organization: item.organization.trim() || null,
    }));
  }

  if (form.languages) {
    next.languages = form.languages
      .filter((item) => item.language.trim())
      .map((item) => ({
        id: item.id,
        language: item.language.trim(),
        proficiency: item.proficiency.trim() || undefined,
      }));
  }

  const submittedCustom = form.customSections ?? form.custom_sections;
  if (Array.isArray(submittedCustom)) {
    next.custom_sections = submittedCustom
      .map((section, idx) => {
        const title = (section.title || "").trim();
        if (!title) return null;
        const items = (section.items || []).map((item) => String(item).trim()).filter(Boolean);
        const content = section.content ? String(section.content).trim() : null;
        const sectionType = (section.section_type || section.sectionType || "bullets").trim() || "bullets";
        return {
          id: section.id || `custom-sec-${idx + 1}`,
          title,
          section_type: sectionType,
          items,
          content: content || null,
        };
      })
      .filter(Boolean) as CanonicalResume["custom_sections"];
  }

  const warnings: string[] = [];
  for (const entry of [...(next.professional_experience || []), ...(next.internship_experience || [])]) {
    const title = "job_title" in entry ? entry.job_title : entry.role;
    const company = entry.company || "";
    const dates = entry.dates || "";
    if (!company || !dates) warnings.push(`Employment entry "${title || company || "untitled"}" is missing ${!company ? "a company" : "dates"}.`);
  }
  for (const project of next.projects || []) {
    if (isFragmentTitle(project.name || "")) warnings.push(`Project "${project.name || "untitled"}" needs a real title.`);
  }
  next.needsReview = warnings.length > 0;
  if (next.parser_metadata) {
    const prior = (next.parser_metadata.warnings || []).filter((warning) => !warning.startsWith("Employment entry") && !warning.startsWith("Project "));
    next.parser_metadata.warnings = [...prior, ...warnings];
  }

  const parsed = CanonicalResumeSchema.safeParse(next);
  if (!parsed.success) return { ok: false, error: "VALIDATION_ERROR" };
  return { ok: true, canonical: parsed.data };
}
