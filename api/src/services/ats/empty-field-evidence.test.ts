import { describe, expect, it } from "vitest";
import { scoreCanonicalResume } from "./canonical-ats-scorer";
import { CanonicalResume } from "@/services/resume/canonical-resume";

function resume(overrides: Partial<CanonicalResume>): CanonicalResume {
  return {
    parser_metadata: {
      parser: "rules",
      version: "1",
      extraction_status: "complete",
      source_text_length: 20,
      page_count: 1,
      warnings: [],
    },
    candidate: { candidate_type: "experienced", candidate_type_evidence: null },
    contact_information: {
      full_name: { value: "Ada Lovelace" },
      email: { value: "ada@example.com" },
      phone: { value: "+1 555-0100" },
    },
    professional_summary: { raw_text: null, target_role: null },
    skills: { categorized: {}, normalized: [], evidence: [] },
    education: [],
    internship_experience: [],
    professional_experience: [],
    projects: [],
    certifications: [],
    achievements: [],
    cross_section_evidence: [],
    missing_information: [],
    ...overrides,
  } as CanonicalResume;
}

describe("empty required fields in ATS evidence", () => {
  it("does not present blank employers, schools, or credentials as real content", () => {
    const blank = scoreCanonicalResume(
      resume({
        professional_experience: [
          { company: "", job_title: "", responsibilities: ["Built an API"], measurable_results: [], technologies: [], projects: [], achievements: [] },
        ],
        education: [{ degree: "", institution: "", field_of_study: null }],
        certifications: [{ name: "", issuer: null, related_skills: [] }],
        achievements: [{ title: "" }],
        internship_experience: [{ company: "   ", role: "", technologies: [], skills: [], responsibilities: [], projects: [], achievements: [], measurable_results: [] }],
      })
    );
    const named = scoreCanonicalResume(
      resume({
        professional_experience: [
          { company: "Analytical Engines", job_title: "Mathematician", responsibilities: ["Built an API"], measurable_results: [], technologies: [], projects: [], achievements: [] },
        ],
        education: [{ degree: "", institution: "", field_of_study: null }],
        certifications: [{ name: "", issuer: null, related_skills: [] }],
        achievements: [{ title: "" }],
        internship_experience: [{ company: "   ", role: "", technologies: [], skills: [], responsibilities: [], projects: [], achievements: [], measurable_results: [] }],
      })
    );

    expect(blank.sectionScores.experience.evidence.join(" ")).not.toMatch(/Company|Role|Software Engineer/);
    expect(blank.sectionScores.experience.evidence).toEqual([]);
    expect(named.sectionScores.experience.evidence).toEqual(["Mathematician at Analytical Engines"]);
    expect(blank.sectionScores.experience.score).toBe(named.sectionScores.experience.score);
    expect(blank.sectionScores.education.evidence.join(" ")).not.toMatch(/Degree|Institution|University/);
    expect(blank.sectionScores.certifications.evidence.join(" ")).not.toMatch(/Self|Certification/);
    expect(blank.sectionScores.internship.evidence).toEqual([]);
    expect(blank.sectionScores.achievements.evidence).toEqual([]);
  });
});
