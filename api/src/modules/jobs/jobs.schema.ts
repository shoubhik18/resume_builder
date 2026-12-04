import { z } from "zod";

export const jobListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const jobParamsSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export const recommendationParamsSchema = z.object({
  resumeId: z.uuid(),
});

export type JobListQuery = z.infer<typeof jobListQuerySchema>;
export type JobParams = z.infer<typeof jobParamsSchema>;
