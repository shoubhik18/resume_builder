import { describe, expect, it } from "vitest";

import { formatResume } from "../embeddings/formatter/resumeFormatter.js";
import { educationLevel, employmentType, fromResumeSnapshot, type ResumeSnapshot } from "./fromResumeSnapshot.js";

const date = (iso: string) => new Date(`${iso}T00:00:00Z`);

function snapshot(overrides: Partial<Record<keyof ResumeSnapshot, unknown>> = {}): ResumeSnapshot {
  return {
    resume: {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Backend resume",
      targetRole: "Backend Engineer",
      professionalSummary: "Builds APIs and data pipelines.",
      updatedAt: date("2026-01-02"),
      deletedAt: null,
    },
    personal: {
      fullName: "Asha Rao",
      professionalTitle: "Software Engineer",
      email: "asha@example.com",
      phone: "+91 90000 00000",
    },
    experiences: [
      {
        jobTitle: "Intern",
        company: "Older Co",
        location: null,
        startDate: date("2021-01-01"),
        endDate: date("2021-06-01"),
        currentlyWorking: false,
        description: null,
        bulletPoints: ["Wrote tests"],
        employmentType: "internship",
        displayOrder: 2,
      },
      {
        jobTitle: "Software Engineer",
        company: "Acme",
        location: "Bengaluru, India",
        startDate: date("2022-04-01"),
        endDate: date("2024-01-01"),
        currentlyWorking: true,
        description: "Payments platform",
        bulletPoints: ["Built REST APIs in Node.js", "Cut p95 latency by 40%"],
        employmentType: "Full Time",
        displayOrder: 1,
      },
      { jobTitle: "", company: "", displayOrder: 3, bulletPoints: null },
    ],
    education: [
      {
        degree: "B.Tech in Computer Science",
        fieldOfStudy: "Computer Science",
        institution: "State University",
        location: null,
        startDate: date("2017-08-01"),
        endDate: date("2021-05-01"),
        gpa: "8.7",
        relevantCoursework: "Databases, Operating Systems",
        honors: null,
        displayOrder: 0,
      },
    ],
    skills: [
      { name: "TypeScript", category: "languages", displayOrder: 0 },
      { name: "PostgreSQL", category: "Databases & Storage", displayOrder: 1 },
      { name: "typescript", category: "languages", displayOrder: 2 },
      { name: "Teamwork", category: "softSkills", displayOrder: 3 },
    ],
    projects: [
      {
        name: "Job board",
        description: "Search for jobs",
        technologies: "React, Express,  Postgres",
        bulletPoints: ["Designed the schema"],
        projectUrl: null,
        githubUrl: "https://github.com/example/job-board",
        projectDate: date("2023-03-01"),
        displayOrder: 0,
      },
    ],
    certifications: [
      {
        name: "AWS Certified Developer",
        issuer: "Amazon",
        issueDate: date("2023-07-01"),
        expirationDate: null,
        credentialId: null,
        credentialUrl: null,
        displayOrder: 0,
      },
    ],
    achievements: [
      { title: "Hackathon winner", organization: "Acme", achievementDate: null, description: "First place", displayOrder: 0 },
      { title: "", description: "no title", displayOrder: 1 },
    ],
    ...overrides,
  } as unknown as ResumeSnapshot;
}

describe("fromResumeSnapshot", () => {
  it("maps experiences in display order with dates, current status and bullet points", () => {
    const resume = fromResumeSnapshot(snapshot());

    expect(resume.experience.map((e) => e.company)).toEqual(["Acme", "Older Co"]);
    expect(resume.experience[0]).toMatchObject({
      jobTitle: "Software Engineer",
      employmentType: "Full-time",
      location: { city: "Bengaluru, India" },
      startDate: "2022-04",
      endDate: undefined,
      isCurrent: true,
      description: "Payments platform",
      responsibilities: ["Built REST APIs in Node.js", "Cut p95 latency by 40%"],
    });
    expect(resume.experience[1]).toMatchObject({ employmentType: "Internship", endDate: "2021-06", isCurrent: false });
  });

  it("puts skills in the 13 buckets by category and drops duplicates", () => {
    const { skills } = fromResumeSnapshot(snapshot());

    expect(skills.languages).toEqual(["TypeScript"]);
    expect(skills.database).toEqual(["PostgreSQL"]);
    expect(skills.softSkills).toEqual(["Teamwork"]);
  });

  it("maps education, projects, certifications and achievements, skipping empty rows", () => {
    const resume = fromResumeSnapshot(snapshot());

    expect(resume.education[0]).toMatchObject({
      degree: "B.Tech in Computer Science",
      educationLevel: "Bachelor",
      grade: { value: "8.7", type: "CGPA" },
      coursework: ["Databases", "Operating Systems"],
      startDate: "2017-08",
      endDate: "2021-05",
    });
    expect(resume.projects[0]).toMatchObject({
      title: "Job board",
      technologies: ["React", "Express", "Postgres"],
      responsibilities: ["Designed the schema"],
      startDate: "2023-03",
    });
    expect(resume.certifications[0]).toMatchObject({ name: "AWS Certified Developer", issuingOrganization: "Amazon" });
    expect(resume.achievements.map((a) => a.title)).toEqual(["Hackathon winner"]);
  });

  it("adds the target role to the summary and leaves contact details out", () => {
    const resume = fromResumeSnapshot(snapshot());

    expect(resume.summary).toBe("Target role: Backend Engineer\nBuilds APIs and data pipelines.");
    expect(resume.personal).toEqual({
      fullName: "Asha Rao",
      firstName: "Asha",
      lastName: "Rao",
      jobTitle: "Software Engineer",
    });
    expect(JSON.stringify(resume)).not.toContain("asha@example.com");
  });

  it("produces the per-section chunks the embedder expects", () => {
    const chunks = formatResume(fromResumeSnapshot(snapshot()));
    const types = chunks.map((chunk) => chunk.chunkType);

    expect(types).toEqual([
      "SUMMARY",
      "SKILLS",
      "EXPERIENCE",
      "EXPERIENCE",
      "PROJECT",
      "EDUCATION",
      "CERTIFICATION",
      "ACHIEVEMENT",
    ]);
    expect(chunks.map((chunk) => chunk.chunkIndex)).toEqual(chunks.map((_, index) => index));
    expect(chunks[2]?.chunkContent).toContain("Job Title: Software Engineer");
    expect(chunks[2]?.chunkContent).toContain("End Date: Present");
  });

  it("returns no chunks for an empty resume", () => {
    const empty = snapshot({
      resume: { id: "x", name: "Empty", targetRole: null, professionalSummary: null, updatedAt: null, deletedAt: null },
      personal: null,
      experiences: [],
      education: [],
      skills: [],
      projects: [],
      certifications: [],
      achievements: [],
    });

    expect(formatResume(fromResumeSnapshot(empty))).toEqual([]);
  });
});

describe("value mapping", () => {
  it.each([
    ["Full-time", "Full-time"],
    ["part time", "Part-time"],
    ["Contractor", "Contract"],
    ["self employed", "Self-employed"],
    ["", "Full-time"],
    ["seasonal", "Other"],
  ])("employment type %j -> %s", (input, expected) => {
    expect(employmentType(input)).toBe(expected);
  });

  it.each([
    ["B.E. Mechanical", "Bachelor"],
    ["Bachelor of Science", "Bachelor"],
    ["M.Tech", "Master"],
    ["MBA", "Master"],
    ["PhD in Physics", "Doctorate"],
    ["Diploma in Electronics", "Diploma"],
    ["Higher Secondary (12th)", "High School"],
    ["Bootcamp", "Other"],
  ])("education level %j -> %s", (input, expected) => {
    expect(educationLevel(input)).toBe(expected);
  });
});
