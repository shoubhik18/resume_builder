import type { getResumeSnapshot } from "@/services/resume/resume-snapshot";
import { extractStructuredResumeData } from "@/services/parsing/resume-structure-extractor";

import type {
  StructuredResumeData,
  WorkExperienceItem,
  ProjectItem,
  CertificationItem,
  EducationItem,
  SocialLink,
} from "./resume-content/structured-resume-types";
import { deduplicateSkillList } from "./resume-content/skillsTaxonomy";

type ResumeSnapshot = Awaited<ReturnType<typeof getResumeSnapshot>>;

function splitBullets(text: string | null | undefined): string[] {
  if (!text?.trim()) return [];
  return text
    .split(/\r?\n|•|·|\u2022/g)
    .map((s) => s.replace(/^[\s\-*]+/, "").trim())
    .filter((s) => s.length > 2);
}

function toIsoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const trimmed = String(value).trim();
  return trimmed || null;
}

const emptyEvidence = {
  sourceText: "gethired resume",
  confidence: 85,
};

function mapGroupedSkills(grouped: Record<string, string[]>): StructuredResumeData["skills"] {
  const categorized = {
    languages: grouped["Languages"] || grouped["Programming Languages"] || [],
    frontend: grouped["Frontend"] || grouped["Front-End"] || [],
    backendAndDatabases: grouped["Backend"] || grouped["Databases"] || grouped["Backend & Databases"] || [],
    cloudAndDevOps: grouped["Cloud"] || grouped["DevOps"] || grouped["Cloud & DevOps"] || [],
    toolsAndPlatforms: grouped["Tools"] || grouped["Platforms"] || [],
    softSkills: grouped["Soft Skills"] || [],
    domainSpecialties: grouped["Domain"] || grouped["Other"] || [],
  };

  const all = deduplicateSkillList([
    ...Object.values(grouped).flat(),
    ...Object.values(categorized).flat(),
  ]);

  return {
    categorized,
    all,
    evidence: {},
  };
}

export function mapSnapshotToLinkedInStructured(snapshot: ResumeSnapshot): StructuredResumeData {
  const extracted = extractStructuredResumeData(snapshot);
  const personal = extracted.personal;

  const links: SocialLink[] = [];
  if (personal.linkedin) links.push({ platform: "LinkedIn", url: personal.linkedin });
  if (personal.github) links.push({ platform: "GitHub", url: personal.github });
  if (personal.portfolio) links.push({ platform: "Portfolio", url: personal.portfolio });

  const experience: WorkExperienceItem[] = [...extracted.workExperiences, ...extracted.internships].map((row) => {
    const role = "jobTitle" in row ? row.jobTitle : row.role;
    return {
      company: row.company || "Company",
      role: role || "Role",
      startDate: toIsoDate(row.startDate),
      endDate: toIsoDate(row.endDate),
      isCurrent: Boolean("currentlyWorking" in row && row.currentlyWorking),
      location: row.location || null,
      highlights: splitBullets(row.description),
      evidence: emptyEvidence,
    };
  });

  const education: EducationItem[] = extracted.education.map((edu) => ({
    institution: edu.institution,
    degree: edu.degree || null,
    fieldOfStudy: edu.fieldOfStudy || null,
    startDate: toIsoDate(edu.startDate),
    endDate: toIsoDate(edu.endDate),
    gpa: edu.gpa || null,
    evidence: emptyEvidence,
  }));

  const projects: ProjectItem[] = extracted.projects.map((p) => ({
    name: p.name,
    description: p.description || null,
    technologies: p.technologies ? splitBullets(p.technologies) : [],
    link: p.projectUrl || p.githubUrl || null,
    evidence: emptyEvidence,
  }));

  const certifications: CertificationItem[] = extracted.certifications.map((c) => ({
    name: c.name,
    issuer: c.issuer || null,
    date: toIsoDate(c.issueDate),
    evidence: emptyEvidence,
  }));

  const grouped =
    Object.keys(extracted.groupedSkills || {}).length > 0
      ? extracted.groupedSkills
      : {
          Skills: extracted.skills.map((s) => s.name).filter(Boolean),
        };

  return {
    personalInfo: {
      name: personal.fullName || null,
      email: personal.email || null,
      phone: personal.phone || null,
      location: personal.location || null,
      links,
      evidence: emptyEvidence,
    },
    summary: extracted.summary?.trim() || null,
    experience,
    education,
    skills: mapGroupedSkills(grouped),
    projects,
    certifications,
    achievements: (snapshot.achievements || []).map((a) => ({
      title: a.title || "Achievement",
      description: a.description || null,
      evidence: emptyEvidence,
    })),
    warnings: [],
    confidenceScore: 85,
    schemaVersion: "gethired-1",
  };
}