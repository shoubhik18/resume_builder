import { describe, expect, it } from "vitest";
import { mapBackendCanonicalToFrontend, reviewPayload } from "./api.service";

describe("mapBackendCanonicalToFrontend", () => {
  it("keeps descriptions, database skills, and internships without a confidence number", () => {
    const mapped = mapBackendCanonicalToFrontend({
      parser_metadata: { parser: "rule_fallback", extraction_status: "complete", warnings: [] },
      needsReview: true,
      professional_summary: { raw_text: "Software developer with 4 years of product experience." },
      skills: { categorized: { frontend: ["React"], backend: ["Java"], database: ["PostgreSQL"], databases: ["MongoDB"] } },
      professional_experience: [
        { company: "Northwind Labs Pvt Ltd", job_title: "Software Developer & Team Lead", dates: "October 2023 - January 2025", responsibilities: ["Built the customer portal."] },
        { company: "Harbor Digital Pvt Ltd", job_title: "Product Developer", dates: "January 2025 - January 2026", responsibilities: ["Owned the billing service."] },
        { company: "Brightpath Technologies Pvt Ltd", job_title: "Full Stack Developer", dates: "January 2026 - Present", current_status: true, responsibilities: ["Delivered the hiring dashboard."] },
      ],
      internship_experience: [
        { company: "Fieldstone Pvt Ltd", role: "Web / IT Intern", dates: "June 2022 - August 2022", responsibilities: ["Supported the marketing site."] },
        { company: "Lakeside Systems", role: "Project Engineer / Intern", dates: "January 2022 - May 2022", responsibilities: ["Assisted with internal tools."] },
      ],
      projects: [
        {
          name: "CRM System",
          original_description: "Tracks customer orders.",
          implementation_details: "Developed the account module.",
          technologies: ["React", "PostgreSQL"],
          github_url: "",
        },
      ],
    });

    expect(mapped.experience).toHaveLength(5);
    expect(mapped.experience.filter((job) => job.employmentType === "Internship")).toHaveLength(2);
    expect(mapped.experience[0].company).toBe("Brightpath Technologies Pvt Ltd");
    expect(mapped.experience[0].isCurrent).toBe(true);
    expect(mapped.experience[0].endDate).toBe("Present");
    expect(mapped.experience.map((job) => job.company)).toEqual([
      "Brightpath Technologies Pvt Ltd",
      "Harbor Digital Pvt Ltd",
      "Northwind Labs Pvt Ltd",
      "Fieldstone Pvt Ltd",
      "Lakeside Systems",
    ]);
    expect(mapped.projects[0].description).toBe("Tracks customer orders.");
    expect(mapped.projects[0].responsibilities).toContain("Developed the account module.");
    expect(mapped.projects[0].technologies).toContain("PostgreSQL");
    expect(mapped.skills.database).toEqual(expect.arrayContaining(["PostgreSQL", "MongoDB"]));
    expect(mapped.skills.backend).toContain("Java");
    expect("confidence" in mapped.metadata).toBe(false);
    expect(mapped.metadata.extractionStatus).toBe("complete");
    expect(mapped.metadata.needsReview).toBe(true);
    expect(mapped.metadata.parserVersion).toBe("rule_fallback");
    expect(mapped.summary).toContain("4 years");
  });

  it("sends certifications and resume achievements in the review payload", () => {
    const mapped = mapBackendCanonicalToFrontend({
      professional_summary: { raw_text: "Software developer with 4 years of product experience." },
      certifications: [{ name: "AWS", issuer: "Amazon", date: "Jun 2024", credential_id: "AWS-1", credential_url: "https://example.com/aws", related_skills: ["Cloud"] }],
      achievements: [{ title: "Hackathon", description: "Won the campus round.", date: "2023", organization: "Northwind" }],
    });
    expect(mapped.certifications[0]).toMatchObject({
      name: "AWS",
      issuingOrganization: "Amazon",
      issueDate: "Jun 2024",
      credentialId: "AWS-1",
      credentialUrl: "https://example.com/aws",
      skills: ["Cloud"],
    });
    expect(mapped.achievements[0]).toMatchObject({
      title: "Hackathon",
      description: "Won the campus round.",
      date: "2023",
      organization: "Northwind",
    });
    const payload = reviewPayload(mapped);
    expect(payload.certifications).toEqual(mapped.certifications);
    expect(payload.achievements).toEqual(mapped.achievements);
  });

  it("merges job achievements into responsibilities and keeps languages in the review payload", () => {
    const mapped = mapBackendCanonicalToFrontend({
      professional_summary: { raw_text: "Software developer with 4 years of product experience." },
      professional_experience: [
        {
          company: "Harbor Digital",
          job_title: "Engineer",
          dates: "January 2025 - January 2026",
          responsibilities: ["Owned the billing service."],
          achievements: ["Cut invoice latency by 30%."],
        },
      ],
      languages: [{ id: "lang-1", language: "English", proficiency: "Fluent" }],
    });
    expect(mapped.languages[0]).toMatchObject({ language: "English", proficiency: "Fluent" });
    const payload = reviewPayload(mapped);
    expect(payload.experience[0].responsibilities).toEqual([
      "Owned the billing service.",
      "Cut invoice latency by 30%.",
    ]);
    expect(payload.languages).toEqual(mapped.languages);
  });

  it("maps custom_sections to customSections and includes them in reviewPayload", () => {
    const mapped = mapBackendCanonicalToFrontend({
      professional_summary: { raw_text: "Student." },
      custom_sections: [
        { id: "custom-1", title: "Courses", section_type: "bullets", items: ["Algorithms", "OS"], content: null },
      ],
    });
    expect(mapped.customSections).toHaveLength(1);
    expect(mapped.customSections?.[0].title).toBe("Courses");
    expect(mapped.customSections?.[0].items).toEqual(["Algorithms", "OS"]);
    const payload = reviewPayload(mapped);
    expect(payload.customSections?.[0]).toMatchObject({
      title: "Courses",
      items: ["Algorithms", "OS"],
    });
  });
});
