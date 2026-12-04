import type { CanonicalJob } from "./canonicalJob.schema.js";

export interface CanonicalJobProvenance {
  providerId: string;
  parserVersion: string;
  processedAt: string;
}

/**
 * A schema-valid canonical job that asserts nothing: no defaults that a
 * source did not state (no "Full-time", no "USD", no "Technology").
 * Provider mappers start here and set only what their source provides.
 */
export function createEmptyCanonicalJob(provenance: CanonicalJobProvenance): CanonicalJob {
  return {
    job: {
      title: "",
      summary: "",
      description: "",
      employmentType: "Other",
      workMode: "Unknown",
      jobLevel: "Other",
    },
    company: {
      name: "",
      description: "",
    },
    location: {
      relocation: false,
      visaSponsorship: false,
      additional: [],
    },
    requirements: {
      requiredExperience: [],
      preferredExperience: [],
      certifications: [],
      languages: [],
      domainKnowledge: [],
    },
    skills: {
      languages: [],
      frontend: [],
      backend: [],
      database: [],
      cloud: [],
      devops: [],
      testing: [],
      ai: [],
      operatingSystems: [],
      mobile: [],
      tools: [],
      softSkills: [],
      miscellaneous: [],
    },
    responsibilities: {
      primary: [],
      secondary: [],
      leadership: [],
      communication: [],
      other: [],
    },
    compensation: {
      bonus: false,
      equity: false,
    },
    benefits: {
      benefits: [],
    },
    metadata: {
      ...provenance,
      warnings: [],
    },
  };
}
