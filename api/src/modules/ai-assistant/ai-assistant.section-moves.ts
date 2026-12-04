import { eq } from "drizzle-orm";
import { experiences, projects, resumes } from "@/db/schema";
import { loadBuilderResume, type BuilderResumePayload } from "./assistant-resume";
import { normalizeSectionName, type StoredProposal } from "./ai-assistant.schemas";

const LAYOUT_ID = "__builder-layout__";
const BLOCKED = new Set(["personal", "template", "theme", "sectionOrder"]);

export function isInternshipEntry(entry: { employmentType?: string | null; jobTitle?: string | null }): boolean {
  const emp = String(entry.employmentType || "").trim();
  if (/^intern/i.test(emp)) return true;
  if (/full[-\s]?time|part[-\s]?time|contract|freelance|permanent|regular/i.test(emp)) return false;
  return /intern/i.test(String(entry.jobTitle || ""));
}

export function mergeBulletList(existing: string[], changes: Record<string, unknown>): string[] {
  const extras = [
    ...textList(changes.addBullets),
    ...textList(changes.appendBullets),
    ...textList(changes.newBullet),
  ];
  const removals = new Set(textList(changes.removeBullets).map((item) => item.toLowerCase()));
  let next = existing.filter((item) => !removals.has(item.toLowerCase()));
  if (typeof changes.bulletIndex === "number" && extras.length === 1) {
    const index = Math.max(0, Math.min(next.length, changes.bulletIndex));
    next = [...next.slice(0, index), extras[0], ...next.slice(index)];
    return unique(next);
  }
  if (extras.length > 0) return unique([...next, ...extras]);
  if (changes.bullets !== undefined && extras.length === 0 && removals.size === 0) return textList(changes.bullets);
  return next;
}

function textList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

function unique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export type ReorderResult = {
  ok: boolean;
  nextOrder: string[];
  error?: "UNKNOWN_SOURCE_SECTION" | "UNKNOWN_DESTINATION_SECTION" | "SAME_SECTION" | "ALREADY_AT_EDGE";
  summary: string;
};

export function reorderSections(
  order: string[],
  source: string,
  options: {
    destination?: string | null;
    relativePosition?: "before" | "after" | "top" | "bottom" | "swap" | "up" | "down";
    newSectionOrder?: string[];
  }
): ReorderResult {
  const current = order.length ? [...order] : ["personal", "summary", "experience", "education", "projects", "skills"];
  if (options.newSectionOrder && options.newSectionOrder.length > 0) {
    const mapped = options.newSectionOrder.map((item) => item.trim()).filter(Boolean);
    const seen = new Set(mapped);
    const nextOrder = [...mapped, ...current.filter((item) => !seen.has(item))];
    if (!nextOrder.includes("personal")) nextOrder.unshift("personal");
    return { ok: true, nextOrder, summary: `Rearranged resume sections: ${nextOrder.filter((item) => item !== "personal").join(" → ")}.` };
  }
  const sourceKey = resolveKey(source, current);
  if (!sourceKey) {
    return { ok: false, nextOrder: current, error: "UNKNOWN_SOURCE_SECTION", summary: `Could not identify resume section "${source}".` };
  }
  if (options.relativePosition === "swap") {
    const targetKey = options.destination ? resolveKey(options.destination, current) : null;
    if (!targetKey) {
      return { ok: false, nextOrder: current, error: "UNKNOWN_DESTINATION_SECTION", summary: `Please specify which section to swap "${sourceKey}" with.` };
    }
    if (sourceKey === targetKey) {
      return { ok: false, nextOrder: current, error: "SAME_SECTION", summary: `"${sourceKey}" cannot be swapped with itself.` };
    }
    const next = ensure(current, sourceKey, targetKey);
    const a = next.indexOf(sourceKey);
    const b = next.indexOf(targetKey);
    next[a] = targetKey;
    next[b] = sourceKey;
    return { ok: true, nextOrder: next, summary: `Swapped ${sourceKey} and ${targetKey}.` };
  }
  const next = ensure(current, sourceKey);
  const minIdx = next[0] === "personal" && sourceKey !== "personal" ? 1 : 0;
  const cur = next.indexOf(sourceKey);
  if (options.relativePosition === "up" || options.relativePosition === "down") {
    const target = options.relativePosition === "up" ? Math.max(minIdx, cur - 1) : Math.min(next.length - 1, cur + 1);
    if (target === cur) {
      return {
        ok: false,
        nextOrder: next,
        error: "ALREADY_AT_EDGE",
        summary: `${sourceKey} is already at the ${options.relativePosition === "up" ? "top" : "bottom"} of your resume.`,
      };
    }
    const displaced = next[target];
    next[target] = sourceKey;
    next[cur] = displaced;
    return { ok: true, nextOrder: next, summary: `Moved ${sourceKey} ${options.relativePosition}.` };
  }
  if (options.relativePosition === "top") {
    next.splice(cur, 1);
    next.splice(minIdx, 0, sourceKey);
    return { ok: true, nextOrder: next, summary: `Moved ${sourceKey} to the top.` };
  }
  if (options.relativePosition === "bottom") {
    next.splice(cur, 1);
    next.push(sourceKey);
    return { ok: true, nextOrder: next, summary: `Moved ${sourceKey} to the bottom.` };
  }
  const anchor = options.destination ? resolveKey(options.destination, next) : null;
  if (!anchor) {
    return { ok: false, nextOrder: next, error: "UNKNOWN_DESTINATION_SECTION", summary: `Please specify where to place "${sourceKey}".` };
  }
  if (anchor === sourceKey) {
    return { ok: false, nextOrder: next, error: "SAME_SECTION", summary: `"${sourceKey}" cannot be placed relative to itself.` };
  }
  next.splice(cur, 1);
  const anchorIdx = next.indexOf(anchor);
  const insertAt = options.relativePosition === "after" ? anchorIdx + 1 : anchorIdx;
  next.splice(insertAt, 0, sourceKey);
  return { ok: true, nextOrder: next, summary: `Moved ${sourceKey} ${options.relativePosition || "before"} ${anchor}.` };
}

function ensure(order: string[], ...keys: string[]): string[] {
  const next = [...order];
  for (const key of keys) if (!next.includes(key)) next.push(key);
  return next;
}

function resolveKey(name: string, order: string[]): string | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const normalized = normalizeSectionName(trimmed);
  if (normalized && normalized !== "sectionOrder") return normalized;
  const lower = trimmed.toLowerCase();
  return order.find((item) => item.toLowerCase() === lower) ?? (lower.startsWith("custom-") ? trimmed : null);
}

type ProposalCreator = (input: {
  resumeId: string;
  userId: string;
  conversationId?: string;
  section: string;
  operation: string;
  targetId?: string | null;
  proposedData: Record<string, unknown>;
  explanation: string;
}) => Promise<StoredProposal>;

let createProposal: ProposalCreator | null = null;

export function bindProposalCreator(fn: ProposalCreator) {
  createProposal = fn;
}

function propose(input: Parameters<ProposalCreator>[0]) {
  if (!createProposal) throw new Error("Proposal creator is not ready.");
  return createProposal(input);
}

type MoveInput = {
  resumeId: string;
  userId: string;
  conversationId?: string;
  sourceSection: string;
  sourceTargetId?: string | null;
  destinationSection?: string | null;
  destinationTargetId?: string | null;
  bulletText?: string | null;
  relativePosition?: "before" | "after" | "top" | "bottom" | "swap" | "up" | "down";
  newSectionOrder?: string[];
  explanation?: string;
};

export async function moveResumeContentTool(input: MoveInput): Promise<{
  moved: boolean;
  mode: string;
  proposals: StoredProposal[];
  summary: string;
  error?: string;
}> {
  const resume = await loadBuilderResume(input.resumeId);
  if (!resume) return { moved: false, mode: "missing", proposals: [], summary: "Resume not found.", error: "RESUME_NOT_FOUND" };

  const reorder =
    Boolean(input.newSectionOrder?.length) ||
    normalizeSectionName(input.sourceSection) === "sectionOrder" ||
    ["top", "bottom", "swap", "up", "down"].includes(input.relativePosition || "") ||
    ((input.relativePosition === "before" || input.relativePosition === "after") && !input.sourceTargetId && !input.bulletText);

  if (reorder) {
    const result = reorderSections(resume.sectionOrder, input.sourceSection, {
      destination: input.destinationSection,
      relativePosition: input.relativePosition,
      newSectionOrder: input.newSectionOrder,
    });
    if (!result.ok) return { moved: false, mode: "reorder_section", proposals: [], summary: result.summary, error: result.error };
    const proposal = await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: "sectionOrder",
      operation: "update",
      proposedData: { sectionOrder: result.nextOrder },
      explanation: input.explanation?.trim() || result.summary,
    });
    return { moved: true, mode: input.relativePosition === "swap" ? "swap_sections" : "reorder_section", proposals: [proposal], summary: proposal.explanation };
  }

  if (input.bulletText?.trim()) {
    return moveBullet(input, resume);
  }
  return moveEntry(input, resume);
}

async function moveBullet(input: MoveInput, resume: BuilderResumePayload) {
  const needle = input.bulletText!.trim().toLowerCase();
  const sourceJobs = resume.experience.filter((job) => matchesTarget(job, input.sourceTargetId, input.sourceSection));
  const source = sourceJobs.find((job) => job.bullets.some((bullet) => bullet.toLowerCase().includes(needle))) || sourceJobs[0];
  const bullet = source?.bullets.find((item) => item.toLowerCase().includes(needle));
  if (!source || !bullet) {
    return { moved: false, mode: "move_bullet", proposals: [], summary: "That bullet was not found on the source item.", error: "BULLET_NOT_FOUND" };
  }
  const destSection = input.destinationSection ? normalizeSectionName(input.destinationSection) : "experience";
  const proposals: StoredProposal[] = [];
  proposals.push(await propose({
    resumeId: input.resumeId,
    userId: input.userId,
    conversationId: input.conversationId,
    section: isInternshipEntry(source) ? "internships" : "experience",
    operation: "update",
    targetId: source.id,
    proposedData: { removeBullets: [bullet] },
    explanation: input.explanation?.trim() || `Removed a bullet from ${source.jobTitle}.`,
  }));
  if (destSection === "projects") {
    const project = resume.projects.find((item) => matchesTarget({ id: item.id, jobTitle: item.title, company: "" }, input.destinationTargetId, "projects")) || resume.projects[0];
    if (!project) return { moved: false, mode: "move_bullet", proposals: [], summary: "No project was found to receive the bullet.", error: "UNKNOWN_DESTINATION" };
    proposals.push(await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: "projects",
      operation: "update",
      targetId: project.id,
      proposedData: { addBullets: [bullet] },
      explanation: `Added the bullet under ${project.title}.`,
    }));
  } else {
    const dest = resume.experience.find((job) => job.id !== source.id && matchesTarget(job, input.destinationTargetId, destSection || "experience"));
    if (!dest) return { moved: false, mode: "move_bullet", proposals: [], summary: "No destination role was found.", error: "UNKNOWN_DESTINATION" };
    proposals.push(await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: isInternshipEntry(dest) ? "internships" : "experience",
      operation: "update",
      targetId: dest.id,
      proposedData: { addBullets: [bullet] },
      explanation: `Added the bullet under ${dest.jobTitle}.`,
    }));
  }
  return { moved: true, mode: "move_bullet", proposals, summary: input.explanation?.trim() || "Staged the bullet move." };
}

function matchesTarget(job: { id: string; jobTitle: string; company: string }, targetId: string | null | undefined, section: string): boolean {
  if (!targetId) {
    const intern = /intern/i.test(section);
    return intern ? isInternshipEntry(job) : !isInternshipEntry({ ...job, employmentType: (job as { employmentType?: string }).employmentType });
  }
  const lower = targetId.toLowerCase();
  return job.id === targetId || job.jobTitle.toLowerCase().includes(lower) || job.company.toLowerCase().includes(lower);
}

async function moveEntry(input: MoveInput, resume: BuilderResumePayload) {
  const sourceNorm = normalizeSectionName(input.sourceSection);
  const destNorm = input.destinationSection ? normalizeSectionName(input.destinationSection) : null;
  const job = resume.experience.find((item) => matchesTarget(item, input.sourceTargetId, input.sourceSection));
  if ((sourceNorm === "internships" || sourceNorm === "experience") && (destNorm === "experience" || destNorm === "internships") && job) {
    const employmentType = destNorm === "internships" ? "Internship" : "Full-time";
    const proposal = await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: "experience",
      operation: "update",
      targetId: job.id,
      proposedData: { employmentType, jobTitle: job.jobTitle, company: job.company },
      explanation: input.explanation?.trim() || `Moved ${job.jobTitle} to ${destNorm === "internships" ? "Internships" : "Work Experience"}.`,
    });
    return { moved: true, mode: "move_entry", proposals: [proposal], summary: proposal.explanation };
  }
  return { moved: false, mode: "move_entry", proposals: [], summary: "That move is not supported yet.", error: "UNSUPPORTED_MOVE" };
}

export async function manageResumeSectionTool(input: {
  resumeId: string;
  userId: string;
  conversationId?: string;
  action: "add" | "remove" | "hide" | "show";
  sectionName: string;
  title?: string;
  content?: string;
  items?: string[];
  position?: "top" | "bottom" | "before" | "after";
  anchorSection?: string;
  explanation?: string;
}): Promise<{ success: boolean; action: string; sectionKey: string; proposals: StoredProposal[]; summary: string; error?: string }> {
  const norm = normalizeSectionName(input.sectionName);
  if (norm && BLOCKED.has(norm)) {
    return { success: false, action: input.action, sectionKey: norm, proposals: [], summary: `Cannot ${input.action} "${input.sectionName}" as a resume section.`, error: "UNSUPPORTED_SECTION_ACTION" };
  }
  const resume = await loadBuilderResume(input.resumeId);
  if (!resume) return { success: false, action: input.action, sectionKey: input.sectionName, proposals: [], summary: "Resume not found.", error: "RESUME_NOT_FOUND" };
  const key = norm || input.title?.trim() || input.sectionName.trim();

  if (input.action === "hide" || input.action === "show") {
    const proposal = await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: "sectionOrder",
      operation: "update",
      proposedData: input.action === "hide" ? { hideSection: key } : { showSection: key },
      explanation: input.explanation?.trim() || `${input.action === "hide" ? "Hid" : "Showed"} the "${key}" section.`,
    });
    return { success: true, action: input.action, sectionKey: key, proposals: [proposal], summary: proposal.explanation };
  }

  if (input.action === "remove") {
    const proposal = await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: norm || "customSections",
      operation: "remove",
      targetId: norm ? null : key,
      proposedData: { wholeSection: true, id: key, title: key },
      explanation: input.explanation?.trim() || `Removed the "${key}" section.`,
    });
    return { success: true, action: "remove", sectionKey: key, proposals: [proposal], summary: proposal.explanation };
  }

  const placed = reorderSections(resume.sectionOrder, key, {
    destination: input.anchorSection,
    relativePosition: input.position === "after" ? "after" : input.position === "before" ? "before" : input.position,
  });
  const orderProposal = await propose({
    resumeId: input.resumeId,
    userId: input.userId,
    conversationId: input.conversationId,
    section: "sectionOrder",
    operation: "update",
    proposedData: { sectionOrder: placed.ok ? placed.nextOrder : [...resume.sectionOrder, key], showSection: key },
    explanation: input.explanation?.trim() || `Added the "${key}" section.`,
  });
  const proposals = [orderProposal];
  if (input.items?.length && (norm === "experience" || norm === "projects" || !norm)) {
    proposals.push(await propose({
      resumeId: input.resumeId,
      userId: input.userId,
      conversationId: input.conversationId,
      section: norm || "customSections",
      operation: "add",
      proposedData: norm ? { bullets: input.items, title: key, jobTitle: key, company: key } : { id: `custom-${Date.now()}`, title: input.title || key, items: input.items, content: input.content || "" },
      explanation: `Added the items you provided under ${key}.`,
    }));
  }
  return { success: true, action: "add", sectionKey: key, proposals, summary: orderProposal.explanation };
}

export async function applySectionOrderChange(
  database: Pick<typeof import("@/db").db, "select" | "update">,
  resumeId: string,
  changes: Record<string, unknown>
) {
  const [row] = await database.select({
    customSections: resumes.customSections,
    detectedOrder: resumes.detectedOrder,
  }).from(resumes).where(eq(resumes.id, resumeId)).limit(1);
  const customs = Array.isArray(row?.customSections) ? [...row.customSections] : [];
  const layoutIndex = customs.findIndex((section) => section && typeof section === "object" && (section as { id?: string }).id === LAYOUT_ID);
  const current = layoutIndex >= 0 ? readLayout(customs[layoutIndex]) : null;
  const order = textList(changes.sectionOrder).length
    ? textList(changes.sectionOrder)
    : current?.sectionOrder || (Array.isArray(row?.detectedOrder) ? row.detectedOrder : []);
  const hidden = new Set(current?.hiddenSections || textList(changes.hiddenSections));
  if (typeof changes.hideSection === "string") hidden.add(changes.hideSection);
  if (typeof changes.showSection === "string") hidden.delete(changes.showSection);
  if (typeof changes.removeSection === "string") {
    const index = order.indexOf(changes.removeSection);
    if (index >= 0) order.splice(index, 1);
  }
  const record = {
    id: LAYOUT_ID,
    title: "Builder layout",
    content: JSON.stringify({
      source: "builder",
      sectionOrder: order,
      hiddenSections: [...hidden],
      sectionTitles: current?.sectionTitles || {},
    }),
    items: [],
  };
  if (layoutIndex >= 0) customs[layoutIndex] = record;
  else customs.push(record);
  await database.update(resumes).set({
    customSections: customs,
    detectedOrder: order,
    updatedAt: new Date(),
  }).where(eq(resumes.id, resumeId));
}

function readLayout(section: { content?: string }): { sectionOrder: string[]; hiddenSections: string[]; sectionTitles: Record<string, string> } | null {
  if (!section?.content) return null;
  try {
    const parsed = JSON.parse(section.content) as { sectionOrder?: string[]; hiddenSections?: string[]; sectionTitles?: Record<string, string> };
    return {
      sectionOrder: textList(parsed.sectionOrder),
      hiddenSections: textList(parsed.hiddenSections),
      sectionTitles: parsed.sectionTitles || {},
    };
  } catch {
    return null;
  }
}

export async function removeWholeSection(
  database: Pick<typeof import("@/db").db, "select" | "update" | "delete">,
  resumeId: string,
  section: string
) {
  if (section === "experience") {
    const rows = await database.select().from(experiences).where(eq(experiences.resumeId, resumeId));
    for (const row of rows) {
      if (!isInternshipEntry(row)) await database.delete(experiences).where(eq(experiences.id, row.id));
    }
  } else if (section === "internships") {
    const rows = await database.select().from(experiences).where(eq(experiences.resumeId, resumeId));
    for (const row of rows) {
      if (isInternshipEntry(row)) await database.delete(experiences).where(eq(experiences.id, row.id));
    }
  } else if (section === "projects") {
    await database.delete(projects).where(eq(projects.resumeId, resumeId));
  }
  await applySectionOrderChange(database, resumeId, { removeSection: section });
}
