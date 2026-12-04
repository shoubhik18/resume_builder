import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const productFiles = [
  "src/modules/resumes/routes.ts",
  "src/agents/orchestrator.ts",
  "src/agents/parser-pass2-agent.ts",
  "src/agents/resume-assistant-agent.ts",
  "src/agents/ats-agent.ts",
  "src/services/resume/resume-proposal-committer.ts",
  "src/services/resume/persist-uploaded-resume.ts",
];

describe("legacy product scorer guard", () => {
  it("does not export the retired product scorers from the ATS package entry", () => {
    const barrel = readFileSync(path.resolve(__dirname, "index.ts"), "utf8");
    expect(barrel.includes("scoreResume")).toBe(false);
    expect(barrel.includes("scoreCanonicalResume")).toBe(false);
  });

  it("keeps product resume paths on the confirmed four-level scorer", () => {
    for (const file of productFiles) {
      const source = readFileSync(path.resolve(__dirname, "../../..", file), "utf8");
      expect(source.includes("scoreCanonicalResume")).toBe(false);
      expect(source.includes("scoreResume(")).toBe(false);
    }
  });
});
