import { describe, expect, it } from "vitest";

import { scoreResume } from "./ats-scorer";

describe("scoreResume", () => {
  it("returns a low score and actionable issues for an empty resume", () => {
    const result = scoreResume({ personal: null, summary: null, experiences: [], education: [], skills: [], projects: [], certifications: [], achievements: [] });
    expect(result.overallScore).toBeLessThan(30);
    expect(result.issues.map((issue) => issue.code)).toContain("missing_email");
    expect(result.issues.map((issue) => issue.code)).toContain("missing_experience");
  });

  it("rewards populated contact and resume sections", () => {
    const result = scoreResume({
      personal: {
        fullName: "Alex Doe",
        email: "alex.doe@gmail.com",
        phone: "+1 415 555 2671",
        linkedin: "https://linkedin.com/in/alex",
      },
      summary: "Experienced engineer focused on reliable systems.",
      experiences: [
        { description: "Built and maintained production services with clear ownership and testing." },
      ],
      education: [{}],
      skills: [{ name: "TypeScript" }, { name: "PostgreSQL" }],
      projects: [{ description: "A useful project with a clear technical outcome." }],
      certifications: [{}],
      achievements: [{}],
    });
    expect(result.overallScore).toBeGreaterThanOrEqual(45);
    expect(result.contactScore).toBe(100);
    expect(result.sectionCompletenessScore).toBeGreaterThan(60);
  });

  it("calculates categorical breakdown across scoring dimensions", () => {
    const result = scoreResume({
      personal: {
        fullName: "Taylor Smith",
        email: "taylor@example.com",
        phone: "555-0199",
      },
      summary: "Software engineer with 5 years experience.",
      experiences: [{ description: "Engineered scalable REST APIs with extensive test coverage." }],
      education: [{}],
      skills: [{ name: "React" }, { name: "Node.js" }],
      projects: [],
      certifications: [],
      achievements: [],
    });

    expect(result.contactScore).toBeDefined();
    expect(result.sectionCompletenessScore).toBeDefined();
    expect(result.experienceQualityScore).toBeDefined();
    expect(result.skillsScore).toBeDefined();
    expect(result.keywordScore).toBeDefined();
    expect(result.formattingScore).toBeDefined();
    expect(result.readabilityScore).toBeDefined();

    expect(result.overallScore).toBeGreaterThanOrEqual(0);
    expect(result.overallScore).toBeLessThanOrEqual(100);
  });

  it("identifies missing email and linkedin as issues", () => {
    const result = scoreResume({
      personal: {
        fullName: "Solo Developer",
        email: null,
        phone: null,
        linkedin: null,
      },
      summary: null,
      experiences: [],
      education: [],
      skills: [],
      projects: [],
      certifications: [],
      achievements: [],
    });

    const issueCodes = result.issues.map((i) => i.code);
    expect(issueCodes).toContain("missing_email");
    expect(issueCodes).toContain("missing_linkedin");
    expect(issueCodes).toContain("missing_summary");
  });

  it("evaluates whether resume hits highest score and produces whatToAdd suggestions when below highest score", () => {
    const result = scoreResume({
      personal: { fullName: "Jane Doe", email: "jane@example.com", phone: "555-1234", linkedin: null },
      summary: null,
      experiences: [{ description: "Worked on website maintenance and bug fixes." }],
      education: [{}],
      skills: [{ name: "JavaScript" }],
      projects: [],
      certifications: [],
      achievements: [],
    });

    expect(result.isHighestScore).toBe(false);
    expect(result.whatToAdd.scoreGap).toBeGreaterThan(0);
    expect(result.whatToAdd.verdict).toContain("does not hit the highest ATS score yet");
    expect(result.whatToAdd.itemsToAdd.length).toBeGreaterThan(0);

    const categories = result.whatToAdd.itemsToAdd.map((item) => item.section);
    expect(categories).toContain("summary");
    expect(categories).toContain("experience");
    expect(categories).toContain("skills");
  });

  it("does not award inflated scores to low-effort or gibberish input", () => {
    const result = scoreResume({
      personal: {
        fullName: "asdf",
        email: "not-an-email",
        phone: "123",
        linkedin: "none",
      },
      summary: "asdf ghjk zxcv",
      experiences: [],
      education: [{ degree: "a", institution: "b" }],
      skills: [{ name: "randomjunk" }],
      projects: [{ name: "test", description: "asdf qwerty" }],
      certifications: [],
      achievements: [],
    });

    // Score must be truthfully low (< 35) and not inflated to 65-70%
    expect(result.overallScore).toBeLessThan(35);
    expect(result.isHighestScore).toBe(false);
  });
});