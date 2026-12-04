import type { Request, Response } from "express";

import { jobListQuerySchema, jobParamsSchema, recommendationParamsSchema } from "./jobs.schema";
import { jobsService } from "./jobs.service";

// Errors propagate to the router's jobsErrorHandler (Express 5 forwards
// rejected promises): ApiError -> its status, ZodError -> 400.
export const jobsController = {
  async listJobs(req: Request, res: Response): Promise<void> {
    const query = jobListQuerySchema.parse(req.query);
    res.json(await jobsService.listJobs(query));
  },

  async getJob(req: Request, res: Response): Promise<void> {
    const { id } = jobParamsSchema.parse(req.params);
    res.json(await jobsService.getJob(id));
  },

  async getRecommendations(req: Request, res: Response): Promise<void> {
    const params = recommendationParamsSchema.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "INVALID_RESUME_ID", message: "Resume id must be a UUID." });
      return;
    }

    const result = await jobsService.recommendForResume(params.data.resumeId, res.locals.user.id);
    if (result.status === "confirmation_required") {
      // Same answer as GET /resumes/:id/job-matches, which the web app already handles.
      res.status(409).json({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
      return;
    }

    res.json(result.body);
  },
};
