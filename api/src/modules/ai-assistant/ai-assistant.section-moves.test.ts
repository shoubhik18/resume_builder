import { beforeEach, describe, expect, it, vi } from "vitest";
import { bindProposalCreator, isInternshipEntry, manageResumeSectionTool, mergeBulletList, moveResumeContentTool, reorderSections } from "./ai-assistant.section-moves";
import { completeChatTurn, isNewLocalDay, promptHistory } from "./chat-context";
import { validateIndiaRequestedLocation } from "@/modules/jobs/live-job-search.service";

const fixture = {
  sectionOrder: ["personal", "summary", "experience", "projects", "skills"],
  experience: [
    { id: "job-1", jobTitle: "Software Intern", company: "Acme", employmentType: "Full-time", bullets: ["Shipped the API", "Wrote tests"] },
    { id: "job-2", jobTitle: "Intern", company: "Campus", employmentType: "Internship", bullets: ["Shadowed the team"] },
  ],
  projects: [{ id: "proj-1", title: "Portal", description: "", bullets: [] }],
  customSections: [],
};

vi.mock("./assistant-resume", () => ({
  loadBuilderResume: vi.fn(async () => fixture),
}));

describe("resume section moves", () => {
  const proposals: Array<Record<string, unknown>> = [];

  beforeEach(() => {
    proposals.length = 0;
    bindProposalCreator(async (input) => {
      proposals.push(input as unknown as Record<string, unknown>);
      return { proposalId: `p-${proposals.length}`, explanation: input.explanation } as never;
    });
  });

  it("swaps sections and refuses swapping a section with itself", () => {
    const swapped = reorderSections(fixture.sectionOrder, "projects", { destination: "experience", relativePosition: "swap" });
    expect(swapped.ok).toBe(true);
    expect(swapped.nextOrder.indexOf("projects")).toBeLessThan(swapped.nextOrder.indexOf("experience"));
    const same = reorderSections(fixture.sectionOrder, "projects", { destination: "Projects", relativePosition: "swap" });
    expect(same.error).toBe("SAME_SECTION");
  });

  it("moves a section up and reports the top edge", () => {
    const up = reorderSections(fixture.sectionOrder, "projects", { relativePosition: "up" });
    expect(up.nextOrder).toEqual(["personal", "summary", "projects", "experience", "skills"]);
    const edge = reorderSections(["personal", "summary"], "summary", { relativePosition: "up" });
    expect(edge.error).toBe("ALREADY_AT_EDGE");
  });

  it("keeps an explicit order and unknown sections", () => {
    const next = reorderSections(fixture.sectionOrder, "sectionOrder", { newSectionOrder: ["skills", "projects", "not-a-section"] });
    expect(next.ok).toBe(true);
    expect(next.nextOrder[0]).toBe("skills");
    expect(next.nextOrder).toContain("experience");
  });

  it("stages a bullet move as a removal plus an append", async () => {
    const result = await moveResumeContentTool({
      resumeId: "resume",
      userId: "user",
      sourceSection: "experience",
      sourceTargetId: "job-1",
      destinationSection: "experience",
      destinationTargetId: "job-2",
      bulletText: "Shipped the API",
    });
    expect(result.moved).toBe(true);
    expect(proposals[0]?.proposedData).toEqual({ removeBullets: ["Shipped the API"] });
    expect(proposals[1]?.proposedData).toEqual({ addBullets: ["Shipped the API"] });
  });

  it("keeps an explicit full-time role in work experience even when the title says intern", async () => {
    expect(isInternshipEntry({ employmentType: "Full-time", jobTitle: "Software Intern" })).toBe(false);
    const moved = await moveResumeContentTool({
      resumeId: "resume",
      userId: "user",
      sourceSection: "experience",
      sourceTargetId: "job-1",
      destinationSection: "internships",
    });
    expect(moved.moved).toBe(true);
    expect(proposals[0]?.proposedData).toMatchObject({ employmentType: "Internship" });
  });

  it("stages add, hide, show, and remove for a whole section", async () => {
    const hidden = await manageResumeSectionTool({ resumeId: "resume", userId: "user", action: "hide", sectionName: "projects" });
    const shown = await manageResumeSectionTool({ resumeId: "resume", userId: "user", action: "show", sectionName: "projects" });
    const removed = await manageResumeSectionTool({ resumeId: "resume", userId: "user", action: "remove", sectionName: "projects" });
    const added = await manageResumeSectionTool({ resumeId: "resume", userId: "user", action: "add", sectionName: "publications", items: ["Paper"] });
    const blocked = await manageResumeSectionTool({ resumeId: "resume", userId: "user", action: "remove", sectionName: "personal" });
    expect(hidden.proposals).toHaveLength(1);
    expect(shown.proposals).toHaveLength(1);
    expect(removed.proposals).toHaveLength(1);
    expect(added.success).toBe(true);
    expect(blocked.error).toBe("UNSUPPORTED_SECTION_ACTION");
  });

  it("appends a bullet without replacing the saved list", () => {
    expect(mergeBulletList(["Kept this"], { addBullets: ["New bullet"] })).toEqual(["Kept this", "New bullet"]);
    expect(mergeBulletList(["Kept this", "Drop this"], { removeBullets: ["Drop this"] })).toEqual(["Kept this"]);
  });
});

describe("chat turn hygiene", () => {
  it("sends a greeting alone and drops an unfinished earlier question on a new day", () => {
    const yesterday = new Date("2026-12-01T18:00:00");
    const rows = [
      { role: "user", content: "showw", createdAt: yesterday },
      { role: "user", content: "software engineer", createdAt: yesterday },
      { role: "assistant", content: "Here are roles", createdAt: yesterday },
    ];
    expect(promptHistory(rows, "hey")).toEqual([]);
    expect(promptHistory(rows, "what about those roles").map((row) => row.content)).toEqual(["software engineer", "Here are roles"]);
    expect(isNewLocalDay(yesterday, new Date("2026-12-02T09:00:00"))).toBe(true);
  });

  it("does not save a user message when the turn fails", async () => {
    const saved: string[] = [];
    await expect(completeChatTurn(async () => {
      throw new Error("timeout");
    }, async () => {
      saved.push("user");
    })).rejects.toThrow("timeout");
    expect(saved).toEqual([]);
  });
});

describe("India job locations", () => {
  it("rejects a non-India city and keeps an India office", () => {
    expect(validateIndiaRequestedLocation("London").valid).toBe(false);
    expect(validateIndiaRequestedLocation("London").message).toMatch(/India/);
    expect(validateIndiaRequestedLocation("Hyderabad").valid).toBe(true);
    expect(validateIndiaRequestedLocation("Google India, Bengaluru").valid).toBe(true);
  });
});
