import { z } from "zod";

/**
 * Zod Schemas and Types for Canonical Resume JSON
 */

const stringEvidenceSchema = z.object({
  value: z.string().nullable().optional(),
  evidence: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
}).default({ value: null, evidence: null, source: null });

export const CanonicalContactSchema = z.object({
  full_name: stringEvidenceSchema.optional(),
  email: stringEvidenceSchema.optional(),
  phone: stringEvidenceSchema.optional(),
  linkedin: stringEvidenceSchema.optional(),
  github: stringEvidenceSchema.optional(),
  portfolio: stringEvidenceSchema.optional(),
  location: stringEvidenceSchema.optional(),
  website: stringEvidenceSchema.optional(),
  leetcode: stringEvidenceSchema.optional(),
  hackerrank: stringEvidenceSchema.optional(),
  codeforces: stringEvidenceSchema.optional(),
  codechef: stringEvidenceSchema.optional(),
  stackoverflow: stringEvidenceSchema.optional(),
}).passthrough().default({});

export const CanonicalProfessionalSummarySchema = z.object({
  raw_text: z.string().nullable().optional(),
  professional_identity: z.string().nullable().optional(),
  technical_skills_mentioned: z.array(z.string()).default([]),
  career_direction: z.string().nullable().optional(),
  target_role: z.string().nullable().optional(),
  specificity: z.enum(["high", "medium", "low", "generic"]).nullable().optional(),
  generic_statements: z.array(z.string()).default([]),
}).default({
  technical_skills_mentioned: [],
  generic_statements: [],
});

export const CanonicalSkillItemSchema = z.object({
  skill: z.string(),
  normalized_skill: z.string(),
  category: z.string(),
  evidence_level: z.enum([
    "listed_only",
    "project_evidence",
    "internship_evidence",
    "professional_experience_evidence",
    "multiple_evidence",
  ]).default("listed_only"),
  sources: z.array(
    z.object({
      section: z.string(),
      evidence: z.string(),
    })
  ).default([]),
});

export const CanonicalSkillsSchema = z.object({
  categorized: z.record(z.string(), z.array(z.string())).default({}),
  normalized: z.array(z.string()).default([]),
  evidence: z.array(CanonicalSkillItemSchema).default([]),
}).default({
  categorized: {},
  normalized: [],
  evidence: [],
});

export const CanonicalEducationRecordSchema = z.object({
  degree: z.string().nullable().optional(),
  specialization: z.string().nullable().optional(),
  field_of_study: z.string().nullable().optional(),
  institution: z.string().nullable().optional(),
  university: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  graduation_year: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  cgpa: z.string().nullable().optional(),
  percentage: z.string().nullable().optional(),
  relevant_coursework: z.array(z.string()).nullable().optional(),
  academic_achievements: z.array(z.string()).nullable().optional(),
  honors: z.array(z.string()).nullable().optional(),
  other_details: z.string().nullable().optional(),
});

export const CanonicalInternshipSchema = z.object({
  company: z.string().default(""),
  role: z.string().default(""),
  dates: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
  technologies: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  contribution: z.string().nullable().optional(),
  projects: z.array(z.string()).default([]),
  achievements: z.array(z.string()).default([]),
  measurable_results: z.array(z.string()).default([]),
  description: z.string().nullable().optional(),
});

export const CanonicalExperienceSchema = z.object({
  company: z.string().default(""),
  job_title: z.string().default(""),
  employment_type: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  dates: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
  current_status: z.boolean().nullable().optional(),
  responsibilities: z.array(z.string()).default([]),
  technologies: z.array(z.string()).default([]),
  projects: z.array(z.string()).default([]),
  achievements: z.array(z.string()).default([]),
  measurable_results: z.array(z.string()).default([]),
  description: z.string().nullable().optional(),
});

export const CanonicalProjectSchema = z.object({
  name: z.string().default(""),
  organization: z.string().nullable().optional(),
  type: z.string().nullable().optional(),
  objective: z.string().nullable().optional(),
  problem_solved: z.string().nullable().optional(),
  candidate_contribution: z.string().nullable().optional(),
  technologies: z.array(z.string()).default([]),
  frameworks: z.array(z.string()).default([]),
  tools: z.array(z.string()).default([]),
  implementation_details: z.string().nullable().optional(),
  architecture: z.string().nullable().optional(),
  technical_depth: z.string().nullable().optional(),
  results: z.string().nullable().optional(),
  measurable_impact: z.string().nullable().optional(),
  duration: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  github_url: z.string().nullable().optional(),
  original_description: z.string().nullable().optional(),
  complexity: z.enum([
    "basic",
    "intermediate",
    "advanced",
    "complex_end_to_end",
    "unknown",
  ]).default("basic"),
});

export const CanonicalCertificationSchema = z.object({
  name: z.string(),
  issuer: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  year: z.string().nullable().optional(),
  credential_id: z.string().nullable().optional(),
  credential_url: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  related_skills: z.array(z.string()).default([]),
});

export const CanonicalAchievementSchema = z.object({
  title: z.string(),
  type: z.string().nullable().optional(),
  organization: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  measurable_result: z.string().nullable().optional(),
  candidate_contribution: z.string().nullable().optional(),
});

export const CanonicalCustomSectionSchema = z.object({
  id: z.string().optional(),
  title: z.string(),
  section_type: z.enum(["skills", "bullets", "text", "key_value"]).default("bullets"),
  items: z.array(z.string()).default([]),
  content: z.string().nullable().optional(),
});

export const CanonicalResumeSchema = z.object({
  parser_metadata: z.object({
    parser: z.string().default("grok"),
    version: z.string().default("1.0"),
    extraction_status: z.enum(["complete", "partial", "empty", "suspiciously_short"]).default("complete"),
    source_text_length: z.number().default(0),
    page_count: z.number().default(1),
    warnings: z.array(z.string()).default([]),
  }).default({
    parser: "grok",
    version: "1.0",
    extraction_status: "complete",
    source_text_length: 0,
    page_count: 1,
    warnings: [],
  }),
  candidate: z.object({
    candidate_type: z.enum(["fresher", "entry_level", "experienced"]).nullable().default(null),
    candidate_type_evidence: z.string().nullable().default(null),
  }).default({ candidate_type: null, candidate_type_evidence: null }),
  contact_information: CanonicalContactSchema,
  professional_summary: CanonicalProfessionalSummarySchema,
  skills: CanonicalSkillsSchema,
  education: z.array(CanonicalEducationRecordSchema).default([]),
  internship_experience: z.array(CanonicalInternshipSchema).default([]),
  professional_experience: z.array(CanonicalExperienceSchema).default([]),
  projects: z.array(CanonicalProjectSchema).default([]),
  certifications: z.array(CanonicalCertificationSchema).default([]),
  achievements: z.array(CanonicalAchievementSchema).default([]),
  languages: z.array(z.object({
    id: z.string().optional(),
    language: z.string(),
    proficiency: z.string().optional(),
  })).optional(),
  custom_sections: z.array(CanonicalCustomSectionSchema).default([]).optional(),
  detected_order: z.array(z.string()).optional(),
  unmatched_text: z.array(z.string()).optional(),
  lossless: z.any().optional(),
  cross_section_evidence: z.array(
    z.object({
      claim: z.string(),
      found_in_sections: z.array(z.string()),
      strength: z.enum(["strong", "medium", "weak"]),
    })
  ).default([]),
  missing_information: z.array(
    z.object({
      field: z.string(),
      status: z.enum(["present", "missing", "not_applicable", "uncertain"]),
      value: z.null().default(null),
    })
  ).default([]),
  needsReview: z.boolean().default(false).optional(),
});

export type CanonicalResume = z.infer<typeof CanonicalResumeSchema>;
export type CanonicalProject = z.infer<typeof CanonicalProjectSchema>;
export type CanonicalEducation = z.infer<typeof CanonicalEducationRecordSchema>;
export type CanonicalInternship = z.infer<typeof CanonicalInternshipSchema>;
export type CanonicalExperience = z.infer<typeof CanonicalExperienceSchema>;
export type CanonicalCustomSection = z.infer<typeof CanonicalCustomSectionSchema>;

