import { z } from 'zod';

export const SectionWeightsSchema = z
  .object({
    headline: z.number().min(0).max(100),
    about: z.number().min(0).max(100),
    experience: z.number().min(0).max(100),
    skills: z.number().min(0).max(100),
    projects: z.number().min(0).max(100),
    education: z.number().min(0).max(100),
    certifications: z.number().min(0).max(100),
    additional: z.number().min(0).max(100),
  })
  .refine(
    (weights) => {
      const sum =
        weights.headline +
        weights.about +
        weights.experience +
        weights.skills +
        weights.projects +
        weights.education +
        weights.certifications +
        weights.additional;
      return Math.abs(sum - 100) < 0.01;
    },
    { message: 'All section weights must total exactly 100%.' }
  );

export type SectionWeights = z.infer<typeof SectionWeightsSchema>;

export const DEFAULT_SCORING_WEIGHTS: SectionWeights = {
  headline: 12,
  about: 12,
  experience: 25,
  skills: 15,
  projects: 15,
  education: 7,
  certifications: 6,
  additional: 8,
};
