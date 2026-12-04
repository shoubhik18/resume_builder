import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";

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
import { planTable } from "@/db/schema-sync";
import { runDeterministicAssistantFallback } from "./ai-assistant.agent";
import { applyResumeEditTool, createEditProposalTool, getAtsScoreTool } from "./ai-assistant.tool-executor";

const { state } = vi.hoisted(() => ({ state: { db: null as unknown as ReturnType<typeof drizzle> } }));

vi.mock("@/db", () => ({
  db: new Proxy(
    {},
    {
      get(_target, prop) {
        const value = (state.db as unknown as Record<PropertyKey, unknown>)[prop];
        return typeof value === "function" ? value.bind(state.db) : value;
      },
    }
  ),
}));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const RESUME_ID = "22222222-2222-4222-8222-222222222222";

const tables = [
  resumes,
  personalInformation,
  experiences,
  education,
  skills,
  projects,
  certifications,
  achievements,
  resumeVersions,
  aiResumeProposals,
];

beforeAll(async () => {
  const client = new PGlite();
  state.db = drizzle(client);
  for (const table of tables) {
    await client.exec(planTable(table).createSql);
  }
  await state.db.insert(resumes).values({
    id: RESUME_ID,
    userId: USER_ID,
    name: "Sanjana",
    professionalSummary: "",
    atsScore: 69.5,
    atsAnalysis: { issues: [], sections: { skills: 100 } },
  });
  await state.db.insert(skills).values({ resumeId: RESUME_ID, name: "Python", category: "languages", displayOrder: 0 });
});

describe("AI assistant proposals", () => {
  it("stores a skills edit as pending and leaves skill rows unchanged", async () => {
    const proposal = await createEditProposalTool({
      resumeId: RESUME_ID,
      userId: USER_ID,
      section: "skills",
      operation: "add",
      proposedData: { skills: ["Go"], category: "languages" },
      explanation: "Add Go alongside the existing skills.",
    });
    expect(proposal.status).toBe("pending");
    const rows = await state.db.select().from(skills).where(eq(skills.resumeId, RESUME_ID));
    expect(rows.map((row) => row.name)).toEqual(["Python"]);
    const stored = await state.db.select().from(aiResumeProposals);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.status).toBe("pending");
  });

  it("accept writes a resume version, then the skill is readable", async () => {
    const [pending] = await state.db.select().from(aiResumeProposals).where(eq(aiResumeProposals.status, "pending"));
    const result = await applyResumeEditTool({
      proposalId: pending.id,
      userId: USER_ID,
      resumeId: RESUME_ID,
      approvedByUser: true,
    });
    expect(result.version.label).toBe("Before AI edit");
    const versions = await state.db.select().from(resumeVersions).where(eq(resumeVersions.resumeId, RESUME_ID));
    expect(versions).toHaveLength(1);
    const rows = await state.db.select().from(skills).where(eq(skills.resumeId, RESUME_ID));
    expect(rows.map((row) => row.name).sort()).toEqual(["Go", "Python"]);
  });

  it("accepts a project rewrite onto the existing project", async () => {
    const [project] = await state.db.insert(projects).values({
      resumeId: RESUME_ID,
      name: "Customer Relationship Management (CRM) System",
      description: "Tech Stack: Next.js + Node.js + AG Grid + PostgreSQL",
      technologies: "Nagarjuna Steels",
      bulletPoints: ["Tech Stack: Next.js + Node.js + AG Grid + PostgreSQL", "Technologies: Nagarjuna Steels"],
      displayOrder: 0,
    }).returning();
    const proposal = await createEditProposalTool({
      resumeId: RESUME_ID,
      userId: USER_ID,
      section: "projects",
      operation: "replace",
      targetId: project.id,
      proposedData: {
        description: "Developed the user module and the order APIs.",
        bullets: ["Developed the user module and the order APIs."],
        technologies: ["Next.js", "Node.js", "AG Grid", "PostgreSQL"],
      },
      explanation: "Remove the tech stack line from the CRM project and keep the stack in technologies.",
    });
    await applyResumeEditTool({
      proposalId: proposal.proposalId,
      userId: USER_ID,
      resumeId: RESUME_ID,
      approvedByUser: true,
    });
    const rows = await state.db.select().from(projects).where(eq(projects.resumeId, RESUME_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.description).toBe("Developed the user module and the order APIs.");
    expect(rows[0]?.bulletPoints).toEqual(["Developed the user module and the order APIs."]);
    expect(rows[0]?.technologies).toContain("PostgreSQL");
    expect(rows[0]?.technologies).not.toContain("Nagarjuna");
  });

  it("returns the stored official ATS score", async () => {
    const score = await getAtsScoreTool(RESUME_ID, USER_ID);
    expect(score.score).toBe(69.5);
    expect(score.source).toBe("resumes.atsScore");
    expect(score.official).toBe(true);
  });

  it("accepts a section reorder and appends a bullet without dropping the original", async () => {
    const [job] = await state.db.insert(experiences).values({
      resumeId: RESUME_ID,
      jobTitle: "Software Engineer",
      company: "Acme",
      employmentType: "Full-time",
      bulletPoints: ["Kept this bullet"],
      displayOrder: 0,
    }).returning();
    const order = await createEditProposalTool({
      resumeId: RESUME_ID,
      userId: USER_ID,
      section: "sectionOrder",
      operation: "update",
      proposedData: { sectionOrder: ["personal", "projects", "experience", "skills"] },
      explanation: "Move projects above work experience.",
    });
    await applyResumeEditTool({
      proposalId: order.proposalId,
      userId: USER_ID,
      resumeId: RESUME_ID,
      approvedByUser: true,
    });
    const [resume] = await state.db.select().from(resumes).where(eq(resumes.id, RESUME_ID));
    expect(resume?.detectedOrder).toEqual(["personal", "projects", "experience", "skills"]);
    const bullet = await createEditProposalTool({
      resumeId: RESUME_ID,
      userId: USER_ID,
      section: "experience",
      operation: "update",
      targetId: job.id,
      proposedData: { addBullets: ["Added this bullet"] },
      explanation: "Append one bullet.",
    });
    await applyResumeEditTool({
      proposalId: bullet.proposalId,
      userId: USER_ID,
      resumeId: RESUME_ID,
      approvedByUser: true,
    });
    const [saved] = await state.db.select().from(experiences).where(eq(experiences.id, job.id));
    expect(saved?.bulletPoints).toEqual(["Kept this bullet", "Added this bullet"]);
  });
});
