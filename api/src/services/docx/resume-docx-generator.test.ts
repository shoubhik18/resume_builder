import { describe, expect, it } from "vitest";
import { generateResumeDocxBuffer } from "./resume-docx-generator";

const minimalSnapshot = {
  resume: { name: "Test User", professionalSummary: "Summary line.", targetRole: "Engineer" },
  personal: {
    fullName: "Test User",
    professionalTitle: "Engineer",
    email: "test@example.com",
    phone: null,
    location: null,
    linkedin: null,
    github: null,
    portfolio: null,
  },
  experiences: [
    {
      id: "e1",
      jobTitle: "Developer",
      company: "Acme",
      location: null,
      startDate: new Date("2022-01-01"),
      endDate: null,
      currentlyWorking: true,
      description: null,
      bulletPoints: ["Shipped feature A", "Fixed bugs"],
    },
  ],
  education: [],
  skills: [{ id: "s1", name: "TypeScript", category: "Languages" }],
  projects: [],
  certifications: [],
  achievements: [],
} as any;

describe("generateResumeDocxBuffer", () => {
  it("returns a non-empty DOCX buffer (PK zip)", async () => {
    const buf = await generateResumeDocxBuffer(minimalSnapshot);
    expect(buf.length).toBeGreaterThan(100);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});