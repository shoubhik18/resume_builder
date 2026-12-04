import { describe, expect, it } from "vitest";
import { CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { scoringSnapshotFromDb } from "@/services/resume/canonical-sync";
import { canonicalForScoring } from "@/services/ats/scoring-view";

describe("canonical sync from builder tables", () => {
  it("merges professional summary, bullets, and projects from the database snapshot", () => {
    const stored = CanonicalResumeSchema.parse({
      professional_summary: { raw_text: "Old summary from upload." },
      professional_experience: [{ company: "Acme", job_title: "Dev", responsibilities: ["Old bullet"] }],
    });
    const snap = {
      resume: { professionalSummary: "Full Stack Developer with React and Node.", customSections: null },
      personal: null,
      experiences: [
        {
          jobTitle: "Dev",
          company: "Acme",
          startDate: new Date("2024-01-01"),
          endDate: null,
          currentlyWorking: true,
          bulletPoints: ["Built REST APIs with measurable impact"],
          employmentType: "Full-time",
        },
      ],
      education: [],
      skills: [],
      projects: [{ name: "CRM", bulletPoints: ["Shipped contacts module"], technologies: "Next.js", description: null }],
      certifications: [],
      achievements: [],
    } as const;
    const merged = canonicalForScoring(stored, scoringSnapshotFromDb(snap as any));
    expect(merged.professional_summary?.raw_text).toBe("Full Stack Developer with React and Node.");
    expect(merged.professional_experience[0].responsibilities).toEqual(["Built REST APIs with measurable impact"]);
    expect(merged.projects[0].original_description).toContain("Shipped contacts module");
  });
});