import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ count: 0, mode: "throw" as "throw" | "answer" }));

vi.mock("./llm-client", () => ({
  availableProviders: () => ["gemini"],
  stripFences: (s: string) => s,
  callJson: vi.fn(async () => {
    calls.count += 1;
    if (calls.mode === "throw") throw new Error("429 quota exceeded");
    return JSON.stringify({
      contact: { fullName: "Ada Example", location: null, contactLineIds: [0, 1] },
      experience: [{ title: "Engineer", company: "Northwind", location: null, type: "full_time", headerLineIds: [2], bulletLineIds: [3, 4] }],
      projects: [{ name: "HRMS", organization: null, headerLineIds: [5], techLineIds: [6], bulletLineIds: [7] }],
      education: [{ institution: "Example University", degree: "B.Tech", fieldOfStudy: null, headerLineIds: [8], bulletLineIds: [] }],
    });
  }),
}));

import { parseResumeV2 } from "./parse-resume-v2";

const fixture = fs.readFileSync(path.resolve("fixtures/resumes/synthetic-engineer.docx"));

describe("parseResumeV2 with the local engine first", () => {
  beforeEach(() => {
    calls.count = 0;
    calls.mode = "throw";
  });

  it("keeps the full local result when AI fails", async () => {
    const result = await parseResumeV2(fixture, "docx", { aiReview: true, confidenceThreshold: 0.99 });
    expect(calls.count).toBeGreaterThan(0);
    expect(result?.meta.parser).toBe("v2-local");
    expect(result?.meta.aiReason).toMatch(/kept the local result/);
    expect(result?.experience[0]).toMatchObject({ title: "Engineer", company: "Northwind" });
    expect(result?.experience[0].bullets).toEqual([
      "Built a dashboard that reduced page load time by 40%",
      "Led a team of four engineers",
    ]);
    expect(result?.projects[0]).toMatchObject({ name: "HRMS", technologies: ["React", "Node.js"] });
    expect(result?.unmatchedText).toEqual([]);
  });

  it("does not call AI when the local confidence is high enough", async () => {
    const result = await parseResumeV2(fixture, "docx", { aiReview: true, confidenceThreshold: 0.5 });
    expect(calls.count).toBe(0);
    expect(result?.meta.parser).toBe("v2-local");
    expect(result?.meta.localConfidence).toBeGreaterThanOrEqual(0.5);
  });

  it("does not call AI when AI review is turned off", async () => {
    const result = await parseResumeV2(fixture, "docx", { aiReview: false, confidenceThreshold: 0.99 });
    expect(calls.count).toBe(0);
    expect(result?.meta.parser).toBe("v2-local");
  });

  it("uses a valid AI answer when the local confidence is low", async () => {
    calls.mode = "answer";
    const result = await parseResumeV2(fixture, "docx", { aiReview: true, confidenceThreshold: 0.99 });
    expect(result?.meta.parser).toBe("v2-local+gemini");
    expect(result?.experience[0].bullets).toHaveLength(2);
  });
});
