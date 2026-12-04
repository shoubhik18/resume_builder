import { z } from "zod";

const LineIds = z.array(z.number().int().min(0)).default([]);
const Items = z.array(z.object({ lineIds: LineIds })).default([]);
const Str = z.string().nullable().default(null);

export const ParseSchema = z.object({
  contact: z.object({
    fullName: Str,
    location: Str,
    contactLineIds: LineIds,
  }),
  summaryLineIds: LineIds,

  experience: z.array(z.object({
    title: Str,
    company: Str,
    location: Str,
    type: z.enum(["full_time", "part_time", "internship", "contract", "freelance", "other"]).default("other"),
    headerLineIds: LineIds,
    bulletLineIds: LineIds,
  })).default([]),

  projects: z.array(z.object({
    name: Str,
    organization: Str,
    headerLineIds: LineIds,
    techLineIds: LineIds,
    bulletLineIds: LineIds,
  })).default([]),

  education: z.array(z.object({
    institution: Str,
    degree: Str,
    fieldOfStudy: Str,
    headerLineIds: LineIds,
    bulletLineIds: LineIds,
  })).default([]),

  skills: z.array(z.object({ category: Str, lineIds: LineIds })).default([]),
  certifications: Items,
  achievements: Items,
  languages: Items,
  customSections: z.array(z.object({
    title: z.string(),
    style: z.enum(["bullets", "text"]).default("bullets"),
    lineIds: LineIds,
  })).default([]),

  sectionHeadingLineIds: LineIds,
  ignoredLineIds: LineIds,
});

export type LLMParse = z.infer<typeof ParseSchema>;
