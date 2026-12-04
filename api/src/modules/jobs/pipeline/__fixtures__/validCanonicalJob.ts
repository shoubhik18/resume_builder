// Test utility: a complete, plausible canonical job. Tests break one field.

import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

export function validCanonicalJob(): CanonicalJob {
  return {
    job: {
      title: "Senior Software Engineer",
      summary: "Build and operate large-scale distributed systems for billions of users.",
      description: "Build and operate large-scale distributed systems for billions of users.",
      employmentType: "Full-time",
      workMode: "On-site",
      jobLevel: "Senior",
    },
    company: { name: "Google", description: "" },
    location: {
      city: "Addison",
      state: "TX",
      country: "USA",
      relocation: false,
      visaSponsorship: false,
      additional: [],
    },
    requirements: {
      minimumExperienceYears: 5,
      requiredExperience: ["5 years of experience in software development."],
      preferredExperience: [],
      certifications: [],
      languages: [],
      domainKnowledge: [],
    },
    skills: {
      languages: [], frontend: [], backend: [], database: [], cloud: [], devops: [], testing: [],
      ai: [], operatingSystems: [], mobile: [], tools: [], softSkills: [], miscellaneous: [],
    },
    responsibilities: {
      primary: ["Write and test product code."],
      secondary: [], leadership: [], communication: [], other: [],
    },
    compensation: { currency: "USD", minimumSalary: 174000, maximumSalary: 252000, bonus: true, equity: true },
    benefits: { benefits: [] },
    metadata: {
      providerId: "Google Careers",
      parserVersion: "1.0.0",
      processedAt: "2026-01-01T00:00:00.000Z",
      warnings: [],
    },
  };
}
