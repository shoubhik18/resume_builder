import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const screens = [
  "../gethired-web/src/app/builder/_components/ResumeBuilder.tsx",
  "../gethired-web/src/app/dashboard/_components/HomeDashboard.tsx",
  "../gethired-web/src/app/resumes/_components/ResumesList.tsx",
  "../gethired-web/src/app/recommendations/_components/JobRecommendations.tsx",
  "../gethired-web/src/components/jobs/JobDetailModal.tsx",
];

const banned = [
  "analyzeResume",
  "analyzeSectionATS",
  "resume-demo-1",
  "SAMPLE_JOBS",
  "SAMPLE_JOB_DETAILS",
  "SAMPLE_BUILDER_RESUME",
];

describe("frontend ATS display", () => {
  it("does not calculate a browser ATS score or render sample content on product screens", () => {
    for (const screen of screens) {
      const source = readFileSync(path.resolve(__dirname, "../../../", screen), "utf8");
      for (const token of banned) {
        expect(source.includes(token), `${screen} contains ${token}`).toBe(false);
      }
    }
  });
});
