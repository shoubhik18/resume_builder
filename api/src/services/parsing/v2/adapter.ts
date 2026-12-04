import { CanonicalResumeSchema, type CanonicalResume } from "@/services/resume/canonical-resume";
import { normalizeCategorizedSkills } from "@/services/parsing/extraction-skill-categories";
import type { ParsedResumeV2 } from "./assemble";
import { formatDateRange, type PartialDate } from "./text-utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function evidence(value: string | null | undefined) {
  const text = value?.trim() || null;
  return text ? { value: text, evidence: text, source: "v2" } : undefined;
}

function partialLabel(d: PartialDate | null): string | null {
  if (!d) return null;
  if (!d.month) return String(d.year);
  return `${MONTHS[d.month - 1]} ${d.year}`;
}

function linkByKind(parsed: ParsedResumeV2, kind: "linkedin" | "github") {
  return parsed.contact.links.find((l) => l.kind === kind)?.url ?? null;
}

export function v2ToCanonical(parsed: ParsedResumeV2): CanonicalResume {
  const jobs = parsed.experience.filter((e) => e.employmentType !== "internship");
  const internships = parsed.experience.filter((e) => e.employmentType === "internship");
  const portfolio = parsed.contact.links.find((l) => l.kind === "other" || l.kind === "portfolio")?.url ?? null;

  const skillRecord: Record<string, string[]> = {};
  const evidenceItems: CanonicalResume["skills"]["evidence"] = [];
  for (const group of parsed.skills) {
    const label = group.category?.trim() || "miscellaneous";
    skillRecord[label] = [...(skillRecord[label] ?? []), ...group.items];
    for (const item of group.items) {
      evidenceItems.push({
        skill: item,
        normalized_skill: item,
        category: label,
        evidence_level: "listed_only",
        sources: [{ section: "skills", evidence: item }],
      });
    }
  }
  const categorized = normalizeCategorizedSkills(skillRecord);
  const normalized = Object.values(categorized).flat();

  const projects = parsed.projects.map((project) => ({
    name: project.name ?? "",
    organization: project.organization,
    technologies: project.technologies,
    duration: formatDateRange(project.dates),
    bullet_points: project.bullets,
    implementation_details: project.bullets.join("\n"),
  }));

  const sourceLength = [
    parsed.contact.fullName,
    parsed.summary,
    ...parsed.experience.flatMap((e) => [e.headerText, ...e.bullets]),
    ...parsed.projects.flatMap((p) => [p.name, ...p.bullets, ...p.technologies]),
    ...parsed.education.flatMap((e) => [e.institution, e.degree]),
    ...parsed.unmatchedText,
  ].filter(Boolean).join("\n").length;

  const canonical = CanonicalResumeSchema.parse({
    parser_metadata: {
      parser: parsed.meta.parser,
      version: parsed.meta.parserVersion,
      extraction_status: "complete",
      source_text_length: sourceLength,
      page_count: parsed.meta.pageCount,
      warnings: parsed.warnings,
    },
    contact_information: {
      full_name: evidence(parsed.contact.fullName),
      email: evidence(parsed.contact.email),
      phone: evidence(parsed.contact.phone),
      location: evidence(parsed.contact.location),
      linkedin: evidence(linkByKind(parsed, "linkedin")),
      github: evidence(linkByKind(parsed, "github")),
      portfolio: evidence(portfolio),
    },
    professional_summary: {
      raw_text: parsed.summary,
    },
    skills: {
      categorized,
      normalized,
      evidence: evidenceItems,
    },
    professional_experience: jobs.map((job) => ({
      job_title: job.title ?? "",
      company: job.company ?? "",
      location: job.location,
      employment_type: job.employmentType,
      dates: formatDateRange(job.dates),
      current_status: job.dates?.isCurrent ?? false,
      responsibilities: job.bullets,
      description: "",
    })),
    internship_experience: internships.map((job) => ({
      role: job.title ?? "",
      company: job.company ?? "",
      dates: formatDateRange(job.dates),
      responsibilities: job.bullets,
      description: "",
    })),
    education: parsed.education.map((edu) => ({
      institution: edu.institution,
      degree: edu.degree,
      field_of_study: edu.fieldOfStudy,
      start_date: partialLabel(edu.dates?.start ?? null),
      end_date: edu.dates?.isCurrent ? null : partialLabel(edu.dates?.end ?? null),
      graduation_year: edu.dates?.end ? String(edu.dates.end.year) : edu.dates?.start ? String(edu.dates.start.year) : null,
      cgpa: edu.gpa,
    })),
    projects,
    certifications: parsed.certifications.map((cert) => ({
      name: cert.text,
      date: cert.dates?.text ?? null,
      year: cert.dates?.end ? String(cert.dates.end.year) : cert.dates?.start ? String(cert.dates.start.year) : null,
    })),
    achievements: parsed.achievements.map((item) => ({
      title: item.text,
    })),
    languages: parsed.languages.map((language) => ({ language })),
    custom_sections: parsed.customSections.map((section) => ({
      title: section.title,
      section_type: section.style,
      items: section.items,
      content: section.style === "text" ? section.items.join("\n") : null,
    })),
    unmatched_text: parsed.unmatchedText,
    needsReview: parsed.needsReview,
  });

  canonical.projects.forEach((project, index) => {
    (project as { bullet_points?: string[] }).bullet_points = parsed.projects[index]?.bullets ?? [];
  });
  return canonical;
}
