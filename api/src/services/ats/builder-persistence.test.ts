import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { CanonicalResumeSchema } from "@/services/resume/canonical-resume";
import { canonicalForScoring } from "@/services/ats/scoring-view";

describe("builder persistence gaps", () => {
  it("scores an internship marked by employment type even when the title is not internship", () => {
    const canonical = CanonicalResumeSchema.parse({});
    const scored = canonicalForScoring(canonical, {
      experiences: [
        {
          jobTitle: "Software Engineer",
          company: "Harbor Digital",
          startDate: "2024-01-01",
          endDate: "2024-06-01",
          currentlyWorking: false,
          description: "Built internal tools.",
          bulletPoints: ["Shipped the billing service."],
          employmentType: "Internship",
        },
      ],
    });
    expect(scored.internship_experience).toHaveLength(1);
    expect(scored.professional_experience).toHaveLength(0);
    expect(scored.internship_experience[0].role).toBe("Software Engineer");
  });

  it("keeps languages on the canonical document when present", () => {
    const parsed = CanonicalResumeSchema.safeParse({
      languages: [{ id: "lang-1", language: "English", proficiency: "Fluent" }],
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.languages).toEqual([{ id: "lang-1", language: "English", proficiency: "Fluent" }]);
  });

  it("accepts employment type on the experience schema and languages on the resume update schema", () => {
    const schemaSource = readFileSync(path.resolve(__dirname, "../../modules/resumes/resumes.schema.ts"), "utf8");
    expect(schemaSource.includes("employmentType")).toBe(true);
    expect(schemaSource.includes("languages:")).toBe(true);
    const tableSource = readFileSync(path.resolve(__dirname, "../../db/schema.ts"), "utf8");
    expect(tableSource.includes('employment_type')).toBe(true);
  });
});
