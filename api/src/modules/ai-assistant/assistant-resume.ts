import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { resumes } from "@/db/schema";
import { getResumeSnapshot } from "@/services/resume/resume-snapshot";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BuilderResumePayload {
  id: string;
  title: string;
  templateId: string;
  theme: Record<string, unknown>;
  personal: Record<string, string>;
  summary: string;
  skills: { category: string; items: string[]; skills: string[] }[];
  experience: { id: string; jobTitle: string; company: string; employmentType: string | null; description: string; bullets: string[] }[];
  education: unknown[];
    projects: { id: string; title: string; description: string; bullets: string[] }[];
  certifications: unknown[];
  achievements: unknown[];
  languages: unknown[];
  interests: string[];
  references: unknown[];
  customSections: unknown[];
  sectionOrder: string[];
  hiddenSections: string[];
  updatedAt: string;
}

export async function getOwnedResumeRow(resumeId: string, userId: string) {
  if (!UUID_REGEX.test(resumeId) || !UUID_REGEX.test(userId)) return null;
  const [row] = await db
    .select({
      id: resumes.id,
      userId: resumes.userId,
      updatedAt: resumes.updatedAt,
      atsScore: resumes.atsScore,
      atsAnalysis: resumes.atsAnalysis,
      professionalSummary: resumes.professionalSummary,
      template: resumes.template,
      name: resumes.name,
      accentColor: resumes.accentColor,
    })
    .from(resumes)
    .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId), isNull(resumes.deletedAt)))
    .limit(1);
  return row ?? null;
}

export function snapshotToBuilder(resumeId: string, snapshot: Awaited<ReturnType<typeof getResumeSnapshot>>): BuilderResumePayload {
  const resume = snapshot.resume;
  const personal = snapshot.personal;
  const groups = new Map<string, string[]>();
  for (const skill of snapshot.skills) {
    const category = skill.category || "other";
    const list = groups.get(category) ?? [];
    list.push(skill.name);
    groups.set(category, list);
  }
  return {
    id: resumeId,
    title: resume?.name || "Resume",
    templateId: resume?.template || "classic",
    theme: { primaryColor: resume?.accentColor || "#1e40af" },
    personal: {
      fullName: personal?.fullName || "",
      jobTitle: personal?.professionalTitle || "",
      email: personal?.email || "",
      phone: personal?.phone || "",
      location: personal?.location || "",
      website: personal?.portfolio || "",
      linkedin: personal?.linkedin || "",
      github: personal?.github || "",
    },
    summary: resume?.professionalSummary || "",
    skills: [...groups.entries()].map(([category, items]) => ({ category, items, skills: items })),
    experience: snapshot.experiences.map((row) => ({
      id: row.id,
      jobTitle: row.jobTitle,
      company: row.company,
      employmentType: row.employmentType,
      description: row.description || "",
      bullets: row.bulletPoints || [],
    })),
    education: snapshot.education,
    projects: snapshot.projects.map((row) => ({
      id: row.id,
      title: row.name,
      description: row.description || "",
      bullets: row.bulletPoints || [],
    })),
    certifications: snapshot.certifications,
    achievements: snapshot.achievements,
    sectionOrder: layoutOrder(resume),
    hiddenSections: layoutHidden(resume),
    languages: [],
    interests: [],
    references: [],
    customSections: visibleCustomSections(resume),
    updatedAt: resume?.updatedAt ? new Date(resume.updatedAt).toISOString() : new Date(0).toISOString(),
  };
}

function layoutRecord(resume: { customSections?: unknown; detectedOrder?: unknown } | null | undefined) {
  const sections = Array.isArray(resume?.customSections) ? resume.customSections : [];
  const layout = sections.find((section) => section && typeof section === "object" && (section as { id?: string }).id === "__builder-layout__") as { content?: string } | undefined;
  if (!layout?.content) return null;
  try {
    return JSON.parse(layout.content) as { sectionOrder?: string[]; hiddenSections?: string[] };
  } catch {
    return null;
  }
}

function layoutOrder(resume: { customSections?: unknown; detectedOrder?: unknown } | null | undefined): string[] {
  const parsed = layoutRecord(resume);
  if (Array.isArray(parsed?.sectionOrder) && parsed.sectionOrder.length > 0) return parsed.sectionOrder;
  return Array.isArray(resume?.detectedOrder) ? resume.detectedOrder : [];
}

function layoutHidden(resume: { customSections?: unknown } | null | undefined): string[] {
  const parsed = layoutRecord(resume);
  return Array.isArray(parsed?.hiddenSections) ? parsed.hiddenSections.filter((item) => typeof item === "string") : [];
}

function visibleCustomSections(resume: { customSections?: unknown } | null | undefined) {
  const sections = Array.isArray(resume?.customSections) ? resume.customSections : [];
  return sections.filter((section) => !(section && typeof section === "object" && (section as { id?: string }).id === "__builder-layout__"));
}

export async function loadBuilderResume(resumeId: string): Promise<BuilderResumePayload | null> {
  const snapshot = await getResumeSnapshot(resumeId);
  if (!snapshot.resume) return null;
  return snapshotToBuilder(resumeId, snapshot);
}
