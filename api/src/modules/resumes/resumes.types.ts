import { z } from "zod";
import * as schemas from "./resumes.schema";

export type CreateResumeInput = z.infer<typeof schemas.createResumeSchema>;
export type UpdateResumeInput = z.infer<typeof schemas.updateResumeSchema>;
export type PersonalInfoInput = z.infer<typeof schemas.personalSchema>;
export type ExperienceInput = z.infer<typeof schemas.experienceSchema>;
export type EducationInput = z.infer<typeof schemas.educationSchema>;
export type SkillInput = z.infer<typeof schemas.skillSchema>;
export type ProjectInput = z.infer<typeof schemas.projectSchema>;
export type CertificationInput = z.infer<typeof schemas.certificationSchema>;
export type AchievementInput = z.infer<typeof schemas.achievementSchema>;
export type SummaryInput = z.infer<typeof schemas.summarySchema>;
export type SectionSettingsInput = z.infer<typeof schemas.sectionSettingsSchema>;

export interface ResumeOverviewResponse {
  id: string;
  name: string;
  targetRole?: string | null;
  completionPercentage?: number;
  template?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

