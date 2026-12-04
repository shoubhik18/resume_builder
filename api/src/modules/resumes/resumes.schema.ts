import { z } from "zod";

export const optionalText = (max: number, minimum = 1) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(max).nullable().optional()
  );

export const optionalUrl = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      if (!trimmed) return null;
      if (!/^https?:\/\//i.test(trimmed)) {
        return `https://${trimmed}`;
      }
      return trimmed;
    },
    z.string().trim().max(max).nullable().optional()
  );

export const experienceLevelSchema = z.enum(["fresher", "entry", "experienced", "senior"]);

export const createResumeSchema = z.object({
  name: z.string().min(1).max(255),
  targetRole: z.string().max(255).optional(),
  template: z.string().max(100).optional(),
  experienceLevel: experienceLevelSchema,
});

export const updateResumeSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  targetRole: z.string().max(255).nullable().optional(),
  template: z.string().max(100).optional(),
  accentColor: z.string().max(20).optional(),
  headingFont: z.string().max(50).optional(),
  bodyFont: z.string().max(50).optional(),
  photoUrl: z.string().max(2048).nullable().optional(),
  customSections: z.array(z.any()).optional(),
  languages: z.array(z.object({
    id: z.string().optional(),
    language: z.string().max(100),
    proficiency: z.string().max(50).optional(),
  })).optional(),
  unmatchedText: z.array(z.any()).optional(),
  detectedOrder: z.array(z.string()).optional(),
});

export const renameResumeSchema = z.object({ name: z.string().trim().min(1).max(255) });

export const personalSchema = z.object({
  fullName: optionalText(255),
  professionalTitle: optionalText(255),
  email: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(255).nullable().optional()
  ),
  phone: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(50).nullable().optional()
  ),
  location: optionalText(255),
  linkedin: optionalUrl(500),
  github: optionalUrl(500),
  portfolio: optionalUrl(500),
});

export const experienceSchema = z.object({
  jobTitle: z.string().min(1).max(255),
  company: z.string().min(1).max(255),
  location: z.string().max(255).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  currentlyWorking: z.boolean().optional(),
  description: z.string().optional(),
  bulletPoints: z.array(z.string()).optional(),
  bullets: z.array(z.string()).optional(),
  displayOrder: z.number().int().optional(),
  employmentType: z.string().max(50).optional(),
});

export const educationSchema = z.object({
  degree: z.string().min(1).max(255),
  fieldOfStudy: z.string().max(255).optional(),
  institution: z.string().min(1).max(255),
  location: z.string().max(255).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  gpa: z.string().max(50).optional(),
  relevantCoursework: z.string().optional(),
  honors: z.string().optional(),
  displayOrder: z.number().int().optional(),
});

export const skillSchema = z.object({
  name: z.string().min(1).max(255),
  category: z.string().max(100).optional(),
  displayOrder: z.number().int().optional(),
});

export const projectSchema = z.object({
  name: z.string().min(1).max(255),
  organization: z.string().max(255).optional(),
  description: z.string().optional(),
  technologies: z.string().optional(),
  bulletPoints: z.array(z.string()).optional(),
  bullets: z.array(z.string()).optional(),
  projectUrl: z.string().url().max(500).optional(),
  githubUrl: z.string().url().max(500).optional(),
  projectDate: z.string().optional(),
  displayOrder: z.number().int().optional(),
});

export const certificationSchema = z.object({
  name: z.string().min(1).max(255),
  issuer: z.string().max(255).optional(),
  issueDate: z.string().optional(),
  expirationDate: z.string().optional(),
  credentialId: z.string().max(255).optional(),
  credentialUrl: z.string().url().max(500).optional(),
  displayOrder: z.number().int().optional(),
});

export const achievementSchema = z.object({
  type: z.enum([
    "award",
    "competition",
    "publication",
    "leadership",
    "other",
    "volunteer",
    "internship",
    "interest",
    "extracurricular",
    "reference",
    "course",
    "custom",
  ]),
  title: z.string().min(1).max(255),
  organization: z.string().max(255).optional(),
  achievementDate: z.string().optional(),
  description: z.string().optional(),
  displayOrder: z.number().int().optional(),
});

export const summarySchema = z
  .object({
    professionalSummary: z.string().max(5000).nullable().optional(),
    summary: z.string().max(5000).nullable().optional(),
  })
  .transform((val) => ({
    professionalSummary: val.professionalSummary ?? val.summary ?? null,
  }));

export const sectionSettingsSchema = z.object({
  languagesEnabled: z.boolean().optional(),
  volunteerExperienceEnabled: z.boolean().optional(),
  internshipsEnabled: z.boolean().optional(),
  publicationsEnabled: z.boolean().optional(),
  interestsEnabled: z.boolean().optional(),
  extracurricularActivitiesEnabled: z.boolean().optional(),
  referencesEnabled: z.boolean().optional(),
});

export const aiSuggestionRequestSchema = z.object({
  content: z.string().min(1).max(10000),
  instruction: z.string().min(1).max(1000),
});

export const chatRequestSchema = z
  .object({
    conversationId: z.string().uuid().optional(),
    question: z.string().trim().min(1).max(4000).optional(),
    prompt: z.string().trim().min(1).max(4000).optional(),
  })
  .refine((data) => Boolean(data.question || data.prompt), {
    message: "Either question or prompt is required.",
  });

export const acceptProposalSchema = z.object({
  proposal: z.any(),
  force: z.boolean().optional(),
});

export const jobDescriptionSchema = z.object({
  title: z.string().max(255).optional(),
  content: z.string().min(50, "Job description must be at least 50 characters.").max(20000),
});

export const applyActionSchema = z.object({
  actionType: z.string(),
  section: z.string().optional(),
  payload: z.record(z.string(), z.any()),
  jdId: z.string().uuid().optional(),
});

export const versionSchema = z.object({
  label: z.string().min(1).max(255),
});

export const reorderSchema = z.object({
  displayOrder: z.number().int().min(0),
});


