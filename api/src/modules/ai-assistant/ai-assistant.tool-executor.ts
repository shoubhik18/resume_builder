import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  aiResumeProposals,
  certifications,
  education,
  experiences,
  personalInformation,
  projects,
  resumeVersions,
  resumes,
  skills,
} from "@/db/schema";
import { getResumeSnapshot } from "@/services/resume/resume-snapshot";
import { scheduleBackgroundRescore } from "@/services/ats/rescore-scheduler";
import { getOwnedResumeRow, loadBuilderResume, snapshotToBuilder } from "./assistant-resume";
import {
  assertProposalPendingAndFresh,
  findAndVerifyProposalOwnership,
  validateProposalMutationInputs,
} from "./ai-assistant.proposal-validator";
import { applySectionOrderChange, isInternshipEntry, mergeBulletList, removeWholeSection } from "./ai-assistant.section-moves";
import {
  normalizeSectionName,
  sanitizeProposedPayload,
  type StoredProposal,
  type SupportedOperation,
  type SupportedSection,
} from "./ai-assistant.schemas";

type Database = typeof db;

export type ProfilePlatform = "linkedin" | "github";
export type ProfileNavigationAction = {
  type: "open_url";
  platform: ProfilePlatform;
  url: string;
  label: string;
  source: "resume" | "query";
};
export type ResolveProfileLinkResult = {
  found: boolean;
  url?: string;
  platform: ProfilePlatform;
  label: string;
  source: "resume" | "query" | "missing";
  reason?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function mapProposalRow(row: typeof aiResumeProposals.$inferSelect): StoredProposal {
  const changes = asRecord(row.proposedChanges);
  return {
    proposalId: row.id,
    resumeId: row.resumeId,
    userId: row.userId,
    conversationId: row.conversationId,
    section: row.section as StoredProposal["section"],
    operation: row.operation as StoredProposal["operation"],
    targetId: row.targetId,
    existingContent: row.beforeData ?? null,
    proposedContent: changes,
    changes,
    explanation: row.explanation,
    status: row.status as StoredProposal["status"],
    baseVersion: row.baseVersion,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function sectionBefore(_database: Database, resumeId: string, section: SupportedSection) {
  const snapshot = await getResumeSnapshot(resumeId);
  const builder = snapshot.resume ? snapshotToBuilder(resumeId, snapshot) : null;
  if (!builder) return null;
  if (section === "personal") return builder.personal;
  if (section === "summary") return { summary: builder.summary };
  if (section === "skills") return builder.skills;
  if (section === "experience") return builder.experience;
  if (section === "education") return builder.education;
  if (section === "projects") return builder.projects;
  if (section === "certifications") return builder.certifications;
  if (section === "achievements") return builder.achievements;
  if (section === "template") return { templateId: builder.templateId };
  if (section === "theme") return builder.theme;
  if (section === "sectionOrder") return { sectionOrder: builder.sectionOrder, hiddenSections: builder.hiddenSections };
  if (section === "customSections") return builder.customSections;
  if (section === "internships") return builder.experience.filter((item) => isInternshipEntry(item));
  return null;
}

export async function createEditProposalTool(input: {
  resumeId: string;
  userId: string;
  conversationId?: string;
  section: string;
  operation: string;
  targetId?: string | null;
  proposedData: Record<string, unknown>;
  explanation: string;
}, database: Database = db) {
  const owned = await getOwnedResumeRow(input.resumeId, input.userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");
  const validated = validateProposalMutationInputs({
    section: input.section,
    operation: input.operation,
    proposedData: input.proposedData,
    explanation: input.explanation,
  });
  const beforeData = await sectionBefore(database, input.resumeId, validated.section);
  const [row] = await database
    .insert(aiResumeProposals)
    .values({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId ?? null,
      section: validated.section,
      operation: validated.operation,
      targetId: input.targetId ?? null,
      beforeData,
      proposedChanges: validated.sanitizedChanges,
      explanation: validated.explanation,
      status: "pending",
      baseVersion: owned.updatedAt.toISOString(),
    })
    .returning();
  return mapProposalRow(row);
}

export const proposeResumeEditTool = createEditProposalTool;

export async function getPendingProposalsTool(resumeId: string, userId: string) {
  const rows = await db
    .select()
    .from(aiResumeProposals)
    .where(and(eq(aiResumeProposals.resumeId, resumeId), eq(aiResumeProposals.userId, userId), eq(aiResumeProposals.status, "pending")))
    .orderBy(asc(aiResumeProposals.createdAt));
  return rows.map(mapProposalRow);
}

export async function getProposalTool(resumeId: string, proposalId: string, userId: string) {
  const [row] = await db
    .select()
    .from(aiResumeProposals)
    .where(and(eq(aiResumeProposals.id, proposalId), eq(aiResumeProposals.userId, userId), eq(aiResumeProposals.resumeId, resumeId)))
    .limit(1);
  return row ? mapProposalRow(row) : null;
}

function skillNames(changes: Record<string, unknown>): string[] {
  if (Array.isArray(changes.skills)) return changes.skills.map((item) => String(item).trim()).filter(Boolean);
  if (typeof changes.name === "string" && changes.name.trim()) return [changes.name.trim()];
  return [];
}

function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\r?\n/)
      .map((item) => item.replace(/^[•\-*▪●]\s*/, "").trim())
      .filter(Boolean);
  }
  return [];
}

function resolveTargetItem<T extends { id: string }>(
  list: T[],
  targetId: string | null | undefined,
  prefix: string
): T | undefined {
  if (!targetId) return list[0];
  const byId = list.find((item) => item.id === targetId);
  if (byId) return byId;
  const indexed = targetId.match(new RegExp(`^${prefix}_(\\d+)$`, "i"));
  if (indexed) {
    const index = Number(indexed[1]) - 1;
    if (index >= 0 && index < list.length) return list[index];
  }
  return undefined;
}

async function applySectionChange(
  database: Database,
  resumeId: string,
  section: SupportedSection,
  operation: SupportedOperation,
  changes: Record<string, unknown>,
  targetId?: string | null
) {
  if (section === "sectionOrder") {
    await applySectionOrderChange(database, resumeId, changes);
    return;
  }

  if (operation === "remove" && changes.wholeSection === true) {
    if (section === "customSections") {
      const [row] = await database.select({ customSections: resumes.customSections }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
      const id = String(changes.id || changes.title || "");
      const next = (Array.isArray(row?.customSections) ? row.customSections : []).filter((item) => {
        if (!item || typeof item !== "object") return true;
        const record = item as { id?: string; title?: string };
        return record.id !== id && record.title !== id;
      });
      await database.update(resumes).set({ customSections: next, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
    }
    await removeWholeSection(database, resumeId, section === "customSections" ? String(changes.id || changes.title || section) : section);
    return;
  }

  if (section === "skills") {
    const names = skillNames(changes);
    const category = String(changes.category || changes.groupName || "other");
    if (operation === "replace") {
      await database.delete(skills).where(eq(skills.resumeId, resumeId));
    }
    if (operation === "remove") {
      for (const name of names) {
        await database.delete(skills).where(and(eq(skills.resumeId, resumeId), eq(skills.name, name)));
      }
      return;
    }
    const existing = await database.select().from(skills).where(eq(skills.resumeId, resumeId));
    const have = new Set(existing.map((row) => row.name.toLowerCase()));
    let order = existing.length;
    for (const name of names) {
      if (have.has(name.toLowerCase())) continue;
      await database.insert(skills).values({ resumeId, name, category, displayOrder: order });
      have.add(name.toLowerCase());
      order += 1;
    }
    return;
  }

  if (section === "summary") {
    const summary = String(changes.summary ?? "");
    await database.update(resumes).set({ professionalSummary: summary, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
    return;
  }

  if (section === "personal") {
    const patch = {
      fullName: typeof changes.fullName === "string" ? changes.fullName : undefined,
      professionalTitle: typeof changes.jobTitle === "string" ? changes.jobTitle : undefined,
      email: typeof changes.email === "string" ? changes.email : undefined,
      phone: typeof changes.phone === "string" ? changes.phone : undefined,
      location: typeof changes.location === "string" ? changes.location : undefined,
      linkedin: typeof changes.linkedin === "string" ? changes.linkedin : undefined,
      github: typeof changes.github === "string" ? changes.github : undefined,
      portfolio: typeof changes.website === "string" ? changes.website : undefined,
      updatedAt: new Date(),
    };
    const [existing] = await database.select({ id: personalInformation.id }).from(personalInformation).where(eq(personalInformation.resumeId, resumeId)).limit(1);
    if (existing) {
      await database.update(personalInformation).set(patch).where(eq(personalInformation.resumeId, resumeId));
    } else {
      await database.insert(personalInformation).values({ resumeId, ...patch });
    }
    return;
  }

  if (section === "template" && typeof changes.templateId === "string") {
    await database.update(resumes).set({ template: changes.templateId, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
    return;
  }

  if (section === "theme" && typeof changes.primaryColor === "string") {
    await database.update(resumes).set({ accentColor: changes.primaryColor, updatedAt: new Date() }).where(eq(resumes.id, resumeId));
    return;
  }

  if ((section === "experience" || section === "internships") && operation !== "remove") {
    const existing = await database.select().from(experiences).where(eq(experiences.resumeId, resumeId)).orderBy(asc(experiences.displayOrder));
    if (operation === "add") {
      const jobTitle = String(changes.jobTitle || "").trim();
      const company = String(changes.company || "").trim();
      if (!jobTitle || !company) throw new Error("Unsupported experience payload");
      await database.insert(experiences).values({
        resumeId,
        jobTitle,
        company,
        location: typeof changes.location === "string" ? changes.location : null,
        currentlyWorking: Boolean(changes.isCurrent),
        description: typeof changes.description === "string" ? changes.description : null,
        bulletPoints: textList(changes.bullets),
        employmentType: typeof changes.employmentType === "string" ? changes.employmentType : null,
        displayOrder: existing.length,
      });
      return;
    }
    const target = resolveTargetItem(existing, targetId, "exp");
    if (!target) throw new Error("Unsupported experience target");
    const bulletEdit = changes.addBullets !== undefined || changes.appendBullets !== undefined || changes.newBullet !== undefined || changes.removeBullets !== undefined || changes.bulletIndex !== undefined;
    const bullets = bulletEdit
      ? mergeBulletList(target.bulletPoints || [], changes)
      : changes.bullets !== undefined ? textList(changes.bullets) : null;
    const description = typeof changes.description === "string" ? changes.description : null;
    await database.update(experiences).set({
      jobTitle: typeof changes.jobTitle === "string" && changes.jobTitle.trim() ? changes.jobTitle.trim() : target.jobTitle,
      company: typeof changes.company === "string" && changes.company.trim() ? changes.company.trim() : target.company,
      location: typeof changes.location === "string" ? changes.location : target.location,
      currentlyWorking: changes.isCurrent !== undefined ? Boolean(changes.isCurrent) : target.currentlyWorking,
      description: description ?? (bullets ? bullets.join("\n") : target.description),
      bulletPoints: bullets ?? (description != null ? textList(description) : target.bulletPoints),
      employmentType: typeof changes.employmentType === "string" ? changes.employmentType : target.employmentType,
      updatedAt: new Date(),
    }).where(and(eq(experiences.id, target.id), eq(experiences.resumeId, resumeId)));
    return;
  }

  if (section === "education" && operation !== "remove") {
    const existing = await database.select().from(education).where(eq(education.resumeId, resumeId)).orderBy(asc(education.displayOrder));
    const years = educationYearRange(changes, "");
    const startDate = educationDate(changes.startDate) ?? educationDate(years.start);
    const endDate = educationDate(changes.endDate) ?? educationDate(years.end);
    if (operation === "add") {
      const institution = String(changes.institution || "").trim();
      const degree = String(changes.degree || "").trim();
      if (!institution || !degree) throw new Error("Unsupported education payload");
      await database.insert(education).values({
        resumeId,
        institution,
        degree,
        fieldOfStudy: typeof changes.fieldOfStudy === "string" ? changes.fieldOfStudy : null,
        startDate,
        endDate,
        displayOrder: existing.length,
      });
      return;
    }
    const target = resolveTargetItem(existing, targetId, "edu");
    if (!target) throw new Error("Unsupported education target");
    await database.update(education).set({
      institution: typeof changes.institution === "string" && changes.institution.trim() ? changes.institution.trim() : target.institution,
      degree: typeof changes.degree === "string" && changes.degree.trim() ? changes.degree.trim() : target.degree,
      fieldOfStudy: typeof changes.fieldOfStudy === "string" ? changes.fieldOfStudy : target.fieldOfStudy,
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      updatedAt: new Date(),
    }).where(and(eq(education.id, target.id), eq(education.resumeId, resumeId)));
    return;
  }

  if (section === "projects" && operation !== "remove") {
    const existing = await database.select().from(projects).where(eq(projects.resumeId, resumeId)).orderBy(asc(projects.displayOrder));
    const bullets = changes.bullets !== undefined ? textList(changes.bullets) : null;
    const description = typeof changes.description === "string" ? changes.description : null;
    const technologies = changes.technologies !== undefined
      ? textList(changes.technologies).join(", ") || null
      : undefined;
    if (operation === "add") {
      const name = String(changes.title || changes.name || "Untitled Project").trim();
      await database.insert(projects).values({
        resumeId,
        name,
        description: description ?? (bullets ? bullets.join("\n") : null),
        technologies: technologies ?? null,
        bulletPoints: bullets ?? (description != null ? textList(description) : []),
        projectUrl: typeof changes.link === "string" ? changes.link : null,
        displayOrder: existing.length,
      });
      return;
    }
    const titled = String(changes.title || "").trim().toLowerCase();
    const named = titled ? existing.find((row) => row.name.toLowerCase() === titled) : undefined;
    const byTarget = targetId ? resolveTargetItem(existing, targetId, "proj") : undefined;
    const target = byTarget || named || (targetId ? undefined : existing[0]);
    if (!target) throw new Error("Unsupported project target");
    const bulletEdit = changes.addBullets !== undefined || changes.appendBullets !== undefined || changes.newBullet !== undefined || changes.removeBullets !== undefined || changes.bulletIndex !== undefined;
    const mergedBullets = bulletEdit ? mergeBulletList(target.bulletPoints || [], changes) : bullets;
    await database.update(projects).set({
      name: typeof changes.title === "string" && changes.title.trim() ? changes.title.trim() : target.name,
      description: description ?? (mergedBullets ? mergedBullets.join("\n") : target.description),
      technologies: technologies !== undefined ? technologies : target.technologies,
      bulletPoints: mergedBullets ?? (description != null ? textList(description) : target.bulletPoints),
      projectUrl: typeof changes.link === "string" ? changes.link : target.projectUrl,
      organization: typeof changes.role === "string" ? changes.role : target.organization,
      updatedAt: new Date(),
    }).where(and(eq(projects.id, target.id), eq(projects.resumeId, resumeId)));
    return;
  }

  if (section === "certifications" && operation !== "remove") {
    const name = String(changes.name || "").trim();
    if (!name) throw new Error("Unsupported certification payload");
    const existing = await database.select({ id: certifications.id }).from(certifications).where(eq(certifications.resumeId, resumeId));
    await database.insert(certifications).values({
      resumeId,
      name,
      issuer: typeof changes.issuer === "string" ? changes.issuer : null,
      displayOrder: existing.length,
    });
    return;
  }

  if (section === "achievements" && operation !== "remove") {
    const title = String(changes.title || "").trim();
    if (!title) throw new Error("Unsupported achievement payload");
    const existing = await database.select({ id: achievements.id }).from(achievements).where(eq(achievements.resumeId, resumeId));
    await database.insert(achievements).values({
      resumeId,
      title,
      description: typeof changes.description === "string" ? changes.description : null,
      displayOrder: existing.length,
    });
    return;
  }

  throw new Error(`Unsupported section ${section}`);
}

export async function applyResumeEditTool(input: {
  proposalId: string;
  userId: string;
  resumeId?: string;
  force?: boolean;
  approvedByUser?: boolean;
}, database: Database = db) {
  if (!input.approvedByUser) throw new Error("DIRECT_AI_APPLY_FORBIDDEN");
  const { proposalRow, ownedResume } = await findAndVerifyProposalOwnership({
    proposalId: input.proposalId,
    userId: input.userId,
    expectedResumeId: input.resumeId,
  });
  assertProposalPendingAndFresh(proposalRow, ownedResume, { checkStale: true, force: input.force });

  const snapshot = await getResumeSnapshot(ownedResume.id);
  const [version] = await database
    .insert(resumeVersions)
    .values({
      resumeId: ownedResume.id,
      label: "Before AI edit",
      snapshot: JSON.stringify(snapshot),
    })
    .returning();

  const rawChanges = asRecord(proposalRow.proposedChanges);
  const { __preview: _ignored, ...cleanChanges } = rawChanges;
  const sanitized = sanitizeProposedPayload(proposalRow.section as SupportedSection, cleanChanges);
  if (proposalRow.section === "education") {
    const years = educationYearRange(sanitized, proposalRow.explanation);
    if (sanitized.startDate == null && years.start) sanitized.startDate = years.start;
    if (sanitized.endDate == null && years.end) sanitized.endDate = years.end;
  }
  await applySectionChange(
    database,
    ownedResume.id,
    proposalRow.section as SupportedSection,
    proposalRow.operation as SupportedOperation,
    sanitized,
    proposalRow.targetId
  );
  const appliedAt = new Date();
  await database.update(resumes).set({ updatedAt: appliedAt }).where(eq(resumes.id, ownedResume.id));
  await database
    .update(aiResumeProposals)
    .set({ baseVersion: appliedAt.toISOString() })
    .where(
      and(
        eq(aiResumeProposals.resumeId, ownedResume.id),
        eq(aiResumeProposals.userId, input.userId),
        eq(aiResumeProposals.status, "pending"),
        ne(aiResumeProposals.id, proposalRow.id),
      ),
    );

  const [updatedProposal] = await database
    .update(aiResumeProposals)
    .set({ status: "applied", updatedAt: new Date() })
    .where(eq(aiResumeProposals.id, proposalRow.id))
    .returning();

  if (process.env.NODE_ENV !== "test") scheduleBackgroundRescore(ownedResume.id);
  const builder = await loadBuilderResume(ownedResume.id);
  return {
    proposal: mapProposalRow(updatedProposal),
    resume: builder,
    version: {
      id: version.id,
      label: version.label,
      createdAt: version.createdAt.toISOString(),
    },
  };
}

export const applyApprovedEditTool = applyResumeEditTool;

export async function rejectResumeEditTool(input: { proposalId: string; userId: string; resumeId?: string }) {
  const { proposalRow } = await findAndVerifyProposalOwnership({
    proposalId: input.proposalId,
    userId: input.userId,
    expectedResumeId: input.resumeId,
  });
  const [updated] = await db
    .update(aiResumeProposals)
    .set({ status: "rejected", updatedAt: new Date() })
    .where(eq(aiResumeProposals.id, proposalRow.id))
    .returning();
  return { proposal: mapProposalRow(updated) };
}

export const declineEditProposalTool = rejectResumeEditTool;

/** Pulls a graduation range such as 2018-2022 out of education fields or the proposal explanation. */
export function educationYearRange(
  changes: Record<string, unknown>,
  explanation: string,
): { start: string | null; end: string | null } {
  const blob = [changes.startDate, changes.endDate, changes.details, changes.degree, explanation]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  const range = blob.match(/\b((?:19|20)\d{2})\b\s*(?:-|–|—|to)\s*\b((?:19|20)\d{2}|present|current)\b/i);
  if (!range) return { start: null, end: null };
  const end = /present|current/i.test(range[2]) ? null : `${range[2]}-01-01`;
  return { start: `${range[1]}-01-01`, end };
}

function educationDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" || !value.trim()) return null;
  const year = value.trim().match(/^(\d{4})$/);
  const parsed = year ? new Date(Date.UTC(Number(year[1]), 0, 1)) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function getResumeTool(resumeId: string, userId: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");
  const resume = await loadBuilderResume(resumeId);
  if (!resume) throw new Error("RESUME_NOT_FOUND");
  return {
    resume,
    metadata: { atsScore: owned.atsScore, templateId: resume.templateId, updatedAt: owned.updatedAt.toISOString() },
  };
}

export async function getResumeSectionTool(resumeId: string, userId: string, sectionName: string) {
  const { resume } = await getResumeTool(resumeId, userId);
  const section = normalizeSectionName(sectionName);
  if (!section) throw new Error(`Unsupported section ${sectionName}`);
  const value = await sectionBefore(db, resumeId, section);
  return { section, resumeId: resume.id, value };
}

export async function getAtsScoreTool(resumeId: string, userId: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");
  const analysis = asRecord(owned.atsAnalysis);
  const sections = analysis.sections ?? analysis.breakdown;
  const breakdown = Array.isArray(sections)
    ? sections.map((item) => asRecord(item)).map((item) => ({ category: String(item.category || item.name || "Section"), detail: String(item.detail || item.score || "") }))
    : Object.entries(asRecord(sections)).map(([category, detail]) => ({ category, detail: String(detail) }));
  const strengths = (Array.isArray(analysis.strengths) ? analysis.strengths : []).map((item) => String(item));
  const improvements = (Array.isArray(analysis.issues) ? analysis.issues : []).map((item) => {
    const record = asRecord(item);
    return String(record.message || record.detail || item);
  });
  const score = owned.atsScore;
  const grade = score == null ? "Unscored" : score >= 85 ? "Strong" : score >= 70 ? "Competitive" : "Needs work";
  return {
    score,
    maxScore: 100,
    grade,
    official: true,
    source: "resumes.atsScore",
    breakdown,
    issues: Array.isArray(analysis.issues) ? analysis.issues : [],
    strengths,
    improvements,
    message:
      score == null
        ? "The official ATS score is not stored yet. Confirm the experience level in the builder to score this resume."
        : "This is the stored official ATS score.",
  };
}

export async function generateResumePDFTool(resumeId: string, userId: string) {
  const { resume } = await getResumeTool(resumeId, userId);
  return {
    readyForClientPdfExport: false,
    message: "The builder already renders and downloads the PDF. Accept an edit to refresh that preview.",
    templateId: resume.templateId,
  };
}

export async function undoResumeEditTool(input: { resumeId: string; userId: string; versionId?: string }) {
  const owned = await getOwnedResumeRow(input.resumeId, input.userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");
  const rows = input.versionId
    ? await db.select().from(resumeVersions).where(and(eq(resumeVersions.id, input.versionId), eq(resumeVersions.resumeId, input.resumeId))).limit(1)
    : await db.select().from(resumeVersions).where(eq(resumeVersions.resumeId, input.resumeId)).orderBy(desc(resumeVersions.createdAt)).limit(1);
  const version = rows[0];
  if (!version) throw new Error("VERSION_NOT_FOUND");
  return { versionId: version.id, label: version.label, restored: false, message: "Restore this snapshot from the version list in the builder." };
}

export function normalizeSocialProfileUrl(platform: ProfilePlatform, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const handle = trimmed.replace(/^@/, "");
  if (!/^[A-Za-z0-9-]{1,80}$/.test(handle)) return null;
  return platform === "github" ? `https://github.com/${handle}` : `https://www.linkedin.com/in/${handle}`;
}

export async function resolveProfileLinkTool(input: {
  resumeId: string;
  userId: string;
  platform: ProfilePlatform;
  target?: string;
}): Promise<ResolveProfileLinkResult> {
  const { resume } = await getResumeTool(input.resumeId, input.userId);
  const fromQuery = input.target ? normalizeSocialProfileUrl(input.platform, input.target) : null;
  if (fromQuery && input.target && /https?:\/\/|@/i.test(input.target)) {
    return { found: true, url: fromQuery, platform: input.platform, label: input.platform === "github" ? "GitHub profile" : "LinkedIn profile", source: "query" };
  }
  const saved = input.platform === "github" ? resume.personal.github : resume.personal.linkedin;
  const url = saved ? normalizeSocialProfileUrl(input.platform, saved) : fromQuery;
  if (!url) {
    return { found: false, platform: input.platform, label: input.platform, source: "missing", reason: `No ${input.platform} profile is saved on this resume.` };
  }
  return { found: true, url, platform: input.platform, label: input.platform === "github" ? "GitHub profile" : "LinkedIn profile", source: saved ? "resume" : "query" };
}

export async function analyzeJobDescriptionTool(input: {
  resumeId: string;
  userId: string;
  jobDescription: string;
  targetRole?: string;
}) {
  const { resume } = await getResumeTool(input.resumeId, input.userId);
  const known = new Set(resume.skills.flatMap((group) => group.items.map((item) => item.toLowerCase())));
  const words = input.jobDescription
    .split(/[^A-Za-z0-9+#.]+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 2);
  const unique = [...new Set(words.map((word) => word.toLowerCase()))];
  const matched = unique.filter((word) => known.has(word));
  const missing = unique.filter((word) => !known.has(word)).slice(0, 12);
  const matchScore = unique.length === 0 ? 0 : Math.round((matched.length / unique.length) * 100);
  return {
    targetRole: input.targetRole || resume.personal.jobTitle || null,
    matchedKeywords: matched,
    missingKeywords: missing,
    matchScore,
    note: "Missing keywords are suggestions. They are not written onto the resume until you accept a proposal.",
  };
}

export async function listResumeVersions(resumeId: string, userId: string) {
  const owned = await getOwnedResumeRow(resumeId, userId);
  if (!owned) throw new Error("RESUME_NOT_FOUND");
  const rows = await db.select().from(resumeVersions).where(eq(resumeVersions.resumeId, resumeId)).orderBy(desc(resumeVersions.createdAt));
  return rows.map((row) => ({
    id: row.id,
    resumeId: row.resumeId,
    label: row.label,
    createdAt: row.createdAt.toISOString(),
  }));
}
