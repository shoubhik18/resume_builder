import { describe, expect, it } from "vitest";
import { acceptRewrites, atsRewriteRequestSchema, suggestAtsRewrites } from "./ats-rewrites";

const experience = atsRewriteRequestSchema.parse({
  section: "experience",
  issues: ["Start each responsibility bullet with action verbs."],
  skills: ["React", "Node.js", "PostgreSQL"],
  items: [
    { id: "exp-1", label: "Product Developer at KDigital (Jan 2025 - Jan 2026)", lines: ["Worked on the e-commerce app", "Handled client demos for 3 clients"] },
    { id: "exp-2", label: "Full Stack Developer at Digital Edify", lines: ["Responsible for UI components in React"] },
  ],
});

describe("ATS rewrites", () => {
  it("returns changed bullets for known items with the original kept for comparison", async () => {
    const result = await suggestAtsRewrites(experience, {
      gemini: async () => ({
        rewrites: [
          { id: "exp-1", lines: ["• Built the e-commerce app end to end", "Delivered client demos for 3 clients", "Owned releases"], rationale: "Adds action verbs." },
          { id: "unknown", lines: ["Built something"], rationale: "" },
        ],
      }),
    });
    expect(result.rewrites).toEqual([
      {
        id: "exp-1",
        original: ["Worked on the e-commerce app", "Handled client demos for 3 clients"],
        suggested: ["Built the e-commerce app end to end", "Delivered client demos for 3 clients", "Owned releases"],
        rationale: "Adds action verbs.",
      },
    ]);
  });

  it("drops a rewrite that invents a metric", async () => {
    const result = await suggestAtsRewrites(experience, {
      gemini: async () => ({ rewrites: [{ id: "exp-2", lines: ["Built React UI components that cut load time by 40%"], rationale: "" }] }),
    });
    expect(result.rewrites).toEqual([]);
    expect(result.skipped[0]).toMatchObject({ id: "exp-2" });
    expect(result.skipped[0].reason).toMatch(/40/);
  });

  it("drops a rewrite that is the same text", async () => {
    const result = await suggestAtsRewrites(experience, {
      gemini: async () => ({ rewrites: [{ id: "exp-2", lines: ["- Responsible for UI components in React"], rationale: "" }] }),
    });
    expect(result.rewrites).toEqual([]);
    expect(result.skipped).toEqual([{ id: "exp-2", reason: "unchanged" }]);
  });

  it("caps project bullets at four and joins a summary into one paragraph", async () => {
    const projects = atsRewriteRequestSchema.parse({ section: "projects", items: [{ id: "p1", lines: ["Made a CRM"] }] });
    const p = await suggestAtsRewrites(projects, {
      gemini: async () => ({ rewrites: [{ id: "p1", lines: ["Built a CRM", "Designed contacts", "Implemented auth", "Integrated grids", "Deployed it"] }] }),
    });
    expect(p.rewrites[0].suggested).toHaveLength(4);

    const summary = atsRewriteRequestSchema.parse({ section: "summary", context: "4 years at AIdeas", items: [{ id: "summary", lines: ["I am a developer."] }] });
    const s = await suggestAtsRewrites(summary, {
      gemini: async () => ({ rewrites: [{ id: "summary", lines: ["Full Stack Developer with 4 years of experience.", "Skilled in React and Node.js."] }] }),
    });
    expect(s.rewrites[0].suggested).toEqual(["Full Stack Developer with 4 years of experience. Skilled in React and Node.js."]);
  });

  it("falls back to Groq when Gemini fails", async () => {
    const result = await suggestAtsRewrites(experience, {
      gemini: async () => { throw new Error("quota"); },
      groq: async () => ({ rewrites: [{ id: "exp-2", lines: ["Built reusable UI components in React"] }] }),
    });
    expect(result.rewrites.map((r) => r.id)).toEqual(["exp-2"]);
  });

  it("accepts a bare array from the model", () => {
    const result = acceptRewrites(experience, [
      { id: "exp-2", lines: ["Built reusable UI components in React"], rationale: "" },
    ]);
    expect(result.rewrites.map((r) => r.id)).toEqual(["exp-2"]);
  });

  it("skips the AI call when every item is empty", async () => {
    const empty = atsRewriteRequestSchema.parse({ section: "projects", items: [{ id: "p1", lines: ["", "  "] }] });
    const result = await suggestAtsRewrites(empty, { gemini: async () => { throw new Error("should not be called"); } });
    expect(result).toEqual({ rewrites: [], skipped: [] });
  });
});
