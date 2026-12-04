import { describe, expect, it } from "vitest";
import { PDFParse } from "pdf-parse";
import PDFDocument from "pdfkit";
import { analyzeExtractionQuality, convertLegacyToCanonical, normalizeExtractedResume } from "@/services/parsing/grok-resume-parser";
import { parseResumeText } from "@/services/parsing/resume-parser";
import { calculateProfessionalYears } from "@/services/ats/experience-years";
import { canonicalForScoring } from "@/services/ats/scoring-view";
import { mapCanonicalResumeToDatabaseRows } from "@/services/resume/resume-db-mapper";
import { prepareReviewedCanonical } from "@/services/resume/apply-reviewed-resume";

const SYNTHETIC_RESUME = `Casey Morgan
casey.morgan@example.com

Summary
Software developer with 4 years of product experience.

Professional Experience
Software Developer & Team Lead - Northwind Labs Pvt Ltd
October 2023 – January 2025
• Built the customer portal.
• Led a team of four engineers.

Product Developer - Harbor Digital Pvt Ltd
January 2025 – January 2026
• Owned the billing service.
• Designed the public API.
• Shipped the reporting workflow and the
backend + admin panel).
• Mentored two developers.
• Improved page load time.
• Wrote integration tests.

Full Stack Developer - Brightpath Technologies Pvt Ltd
January 2026 – Present
• Delivered the hiring dashboard.

Web / IT Intern - Fieldstone Pvt Ltd
June 2022 – August 2022
• Supported the marketing site.

Project Engineer / Intern - Lakeside Systems
January 2022 – May 2022
• Assisted with internal tools.

Projects
● CRM System — Northwind Steels
Tracks customer orders for a steel distributor.
o Developed the account module.
o Developed the invoice module.
Tech Stack: React, Node.js, PostgreSQL

● E-commerce Platform — Loam and Root
Sells garden supplies online.
o Built the catalog.
o Built checkout.
Tech Stack: Next.js, NestJS

● Recruitment Management System — Hawksense
Coordinates hiring for a recruiting team.
o Built the pipeline board.
Tech Stack: React, Spring Boot

● MLM Platform — Northwind Labs
Runs a referral sales network.
o Built the payout ledger.
Tech Stack: Node.js, PostgreSQL

Skills
Frontend: HTML, CSS, JavaScript, TypeScript, React, Next.js
Backend: Java, Spring Boot, Node.js, NestJS
Databases: PostgreSQL, MongoDB
Other Tools: Git, Docker
Soft Skills: Communication, Leadership
`;

const CLOCK = new Date(2026, 10, 17);

function pdfBuffer(text: string): Promise<Buffer> {
  const printable = text.replaceAll("●", "•");
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.font("Times-Roman");
    doc.fontSize(11).text(printable, { width: 500 });
    doc.end();
  });
}

describe("synthetic resume parsing", () => {
  it("keeps five jobs, four projects, skill groups, and 38 months", () => {
    const parsed = parseResumeText(SYNTHETIC_RESUME);
    expect(parsed.experiences).toHaveLength(5);
    expect(parsed.experiences.map((job) => job.jobTitle)).not.toContain("backend + admin panel).");
    const harbor = parsed.experiences.find((job) => job.company.includes("Harbor Digital"));
    expect(harbor?.description?.split("\n").filter((line) => line.startsWith("•"))).toHaveLength(6);
    expect(harbor?.description).toContain("backend + admin panel).");

    expect(parsed.projects).toHaveLength(4);
    expect(parsed.projects.map((project) => project.name)).toEqual([
      "CRM System",
      "E-commerce Platform",
      "Recruitment Management System",
      "MLM Platform",
    ]);
    for (const project of parsed.projects) {
      expect(project.name.startsWith("o ")).toBe(false);
      expect(project.name.includes("●")).toBe(false);
      expect(project.description).toBeTruthy();
      expect(project.technologies).toBeTruthy();
    }
    expect(parsed.projects[0].description).toContain("Developed the account module");
    expect(parsed.projects[0].technologies).toContain("PostgreSQL");
    expect(parsed.summary).toContain("4 years");

    const skills = parsed.skills;
    expect(skills.filter((skill) => skill.category === "frontend").map((skill) => skill.name)).toEqual(
      expect.arrayContaining(["React", "Next.js"])
    );
    expect(skills.filter((skill) => skill.category === "backend").map((skill) => skill.name)).toContain("Java");
    expect(skills.filter((skill) => skill.category === "frontend").map((skill) => skill.name)).not.toContain("Java");
    expect(skills.filter((skill) => skill.category === "database").map((skill) => skill.name)).toContain("PostgreSQL");
    expect(skills.filter((skill) => skill.category === "tools").map((skill) => skill.name)).toContain("Git");
    expect(skills.filter((skill) => skill.category === "softSkills").map((skill) => skill.name)).toContain("Communication");

    const canonical = convertLegacyToCanonical(SYNTHETIC_RESUME, analyzeExtractionQuality(SYNTHETIC_RESUME, 2));
    const employment = [...canonical.professional_experience, ...canonical.internship_experience];
    expect(employment).toHaveLength(5);
    expect(canonical.projects).toHaveLength(4);
    const years = calculateProfessionalYears(canonical, CLOCK);
    expect(years.uniqueMonths).toBe(38);
    expect(years.missingDates).toBe(false);
    expect(canonical.professional_summary.raw_text).toContain("4 years");
  });

  it("extracts the synthetic PDF without personal source data", async () => {
    const buffer = await pdfBuffer(SYNTHETIC_RESUME);
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    await parser.destroy().catch(() => undefined);
    expect(result.text).toContain("backend + admin panel).");
    expect(result.text).toContain("•");
    expect(result.text).not.toContain("Arial");
    expect(result.text).toContain("o Developed the account module.");
    expect(result.text).not.toContain("Shoubhik");
  });
});

describe("live extraction boundary check", () => {
  it("attaches a wrapped job and a bullet project without inventing fields", () => {
    const normalized = normalizeExtractedResume({
      personal: { fullName: "Casey Morgan" },
      summary: "Software developer with 4 years of product experience.",
      skills: { backend: ["Java"], databases: ["PostgreSQL"], soft: ["Communication"] },
      experience: [
        {
          company: "Harbor Digital Pvt Ltd",
          jobTitle: "Product Developer",
          startDate: "January 2025",
          endDate: "January 2026",
          responsibilities: ["Owned the billing service."],
        },
        { company: "", jobTitle: "backend + admin panel).", startDate: "", endDate: "", responsibilities: [] },
      ],
      projects: [
        { title: "CRM System", description: "Tracks customer orders.", technologies: ["React"], responsibilities: [] },
        { title: "o Developed the account module.", description: "", responsibilities: [] },
      ],
    } as any);

    expect(normalized.structuralReview).toBe(true);
    expect(normalized.resume.experience).toHaveLength(1);
    expect(normalized.resume.experience?.[0].responsibilities?.join("\n")).toContain("backend + admin panel).");
    expect(normalized.resume.projects).toHaveLength(1);
    expect(normalized.resume.projects?.[0].title).toBe("CRM System");
    expect(normalized.resume.skills?.backend).toContain("Java");
    expect(normalized.resume.skills?.database).toContain("PostgreSQL");
    expect(normalized.resume.skills?.softSkills).toContain("Communication");
    expect(normalized.resume.experience?.[0].company).toBe("Harbor Digital Pvt Ltd");
  });

  it("keeps an incomplete employment entry that still has a title and company", () => {
    const normalized = normalizeExtractedResume({
      personal: { fullName: "Casey Morgan" },
      experience: [{ company: "Harbor Digital Pvt Ltd", jobTitle: "Product Developer", startDate: "", endDate: "" }],
      projects: [{ title: "CRM System", description: "Tracks orders.", technologies: ["React"] }],
    } as any);
    expect(normalized.resume.experience).toHaveLength(1);
    expect(normalized.structuralReview).toBe(true);
    expect(normalized.resume.experience?.[0].company).toBe("Harbor Digital Pvt Ltd");
  });
});

describe("reviewed canonical scoring source", () => {
  it("scores the reviewed jobs instead of the earlier split rows", () => {
    const stored = convertLegacyToCanonical(SYNTHETIC_RESUME, analyzeExtractionQuality(SYNTHETIC_RESUME, 2));
    stored.professional_experience.push({
      company: "",
      job_title: "backend + admin panel).",
      dates: null,
      responsibilities: ["Mentored two developers."],
      technologies: [],
      projects: [],
      achievements: [],
      measurable_results: [],
    });
    const review = {
      personal: { fullName: "Casey Morgan", email: "casey.morgan@example.com", jobTitle: "Software Developer" },
      summary: stored.professional_summary.raw_text || "",
      skills: {
        frontend: ["React", "Next.js"],
        backend: ["Java", "Spring Boot"],
        database: ["PostgreSQL"],
        tools: ["Git"],
        softSkills: ["Communication"],
      },
      experience: [
        { company: "Northwind Labs Pvt Ltd", jobTitle: "Software Developer & Team Lead", employmentType: "Full-time", startDate: "October 2023", endDate: "January 2025", responsibilities: ["Built the customer portal."] },
        { company: "Harbor Digital Pvt Ltd", jobTitle: "Product Developer", employmentType: "Full-time", startDate: "January 2025", endDate: "January 2026", responsibilities: ["Owned the billing service.", "Shipped the reporting workflow and the backend + admin panel)."] },
        { company: "Brightpath Technologies Pvt Ltd", jobTitle: "Full Stack Developer", employmentType: "Full-time", startDate: "January 2026", endDate: "Present", isCurrent: true, responsibilities: ["Delivered the hiring dashboard."] },
        { company: "Fieldstone Pvt Ltd", jobTitle: "Web / IT Intern", employmentType: "Internship", startDate: "June 2022", endDate: "August 2022", responsibilities: ["Supported the marketing site."] },
      ],
      projects: [
        { title: "CRM System", description: "Tracks customer orders.", responsibilities: ["Developed the account module."], technologies: ["React", "PostgreSQL"] },
      ],
    };
    const original = structuredClone(stored);
    const prepared = prepareReviewedCanonical(stored, review);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) return;
    expect(stored.professional_experience.some((job) => job.job_title === "backend + admin panel).")).toBe(true);
    expect(prepared.canonical.professional_experience.map((job) => job.job_title)).not.toContain("backend + admin panel).");
    expect(prepared.canonical.skills.categorized.backend).toContain("Java");
    expect(prepared.canonical).not.toBe(original);

    const mapped = mapCanonicalResumeToDatabaseRows(prepared.canonical, "11111111-1111-1111-1111-111111111111");
    const scored = canonicalForScoring(prepared.canonical, {
      experiences: mapped.experiences,
      skills: mapped.skills.map((skill) => ({ name: skill.name, category: skill.category })),
      projects: mapped.projects.map((project) => ({
        name: project.name,
        description: project.description,
        technologies: project.technologies,
        bulletPoints: project.bulletPoints,
      })),
    });
    expect(scored.professional_experience.map((job) => job.job_title)).not.toContain("backend + admin panel).");
    expect(scored.skills.categorized.backend).toContain("Java");
    expect(calculateProfessionalYears(scored, CLOCK).uniqueMonths).toBe(38);
  });

  it("keeps certifications and resume achievements when they are present, omitted, or empty", () => {
    const stored = {
      professional_summary: { raw_text: "Software developer with 4 years of product experience." },
      certifications: [{ name: "AWS", issuer: "Amazon", date: "Jun 2024", credential_id: "AWS-1", credential_url: "https://example.com/aws" }],
      achievements: [{ title: "Hackathon", description: "Won the campus round.", date: "2023", organization: "Northwind" }],
    };
    const replaced = prepareReviewedCanonical(stored, {
      certifications: [{ name: "GCP", issuingOrganization: "Google", issueDate: "Jan 2025", credentialId: "GCP-9", credentialUrl: "https://example.com/gcp" }],
      achievements: [{ title: "Patent", description: "Filed a workflow patent.", date: "2024", organization: "Harbor" }],
    });
    expect(replaced.ok).toBe(true);
    if (!replaced.ok) return;
    expect(replaced.canonical.certifications[0]).toMatchObject({
      name: "GCP",
      issuer: "Google",
      date: "Jan 2025",
      credential_id: "GCP-9",
      credential_url: "https://example.com/gcp",
    });
    expect(replaced.canonical.achievements[0]).toMatchObject({
      title: "Patent",
      description: "Filed a workflow patent.",
      date: "2024",
      organization: "Harbor",
    });

    const omitted = prepareReviewedCanonical(stored, { summary: "Software developer with 4 years of product experience." });
    expect(omitted.ok).toBe(true);
    if (!omitted.ok) return;
    expect(omitted.canonical.certifications[0].name).toBe("AWS");
    expect(omitted.canonical.achievements[0].title).toBe("Hackathon");

    const cleared = prepareReviewedCanonical(stored, { certifications: [], achievements: [] });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.canonical.certifications).toEqual([]);
    expect(cleared.canonical.achievements).toEqual([]);
    expect(stored.certifications).toHaveLength(1);
  });

  it("persists custom sections from review payload", () => {
    const stored = {
      professional_summary: { raw_text: "Student developer." },
      custom_sections: [
        { id: "custom-1", title: "Courses", section_type: "bullets", items: ["Operating Systems"], content: null },
      ],
    };
    const updated = prepareReviewedCanonical(stored, {
      customSections: [
        { id: "custom-1", title: "Courses", section_type: "bullets", items: ["Operating Systems", "Computer Networks"], content: null },
        { id: "custom-2", title: "Publications", section_type: "text", items: [], content: "Paper on edge ML." },
      ],
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.canonical.custom_sections).toHaveLength(2);
    expect(updated.canonical.custom_sections?.[0].items).toEqual(["Operating Systems", "Computer Networks"]);
    expect(updated.canonical.custom_sections?.[1].content).toBe("Paper on edge ML.");
  });

  it("does not change the stored canonical when validation fails", () => {
    const stored = { professional_experience: "bad" };
    const before = structuredClone(stored);
    const result = prepareReviewedCanonical(stored, { summary: "unchanged" });
    expect(result.ok).toBe(false);
    expect(stored).toEqual(before);
  });
});
