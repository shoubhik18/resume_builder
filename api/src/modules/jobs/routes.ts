import { Router } from "express";

import { requireAuth } from "@/middlewares/auth";

import { z } from "zod";
import { jobsController } from "./jobs.controller";
import { searchJobs } from "./live-job-search.service";
import { jobsErrorHandler } from "./utils/errorHandler.js";

const router = Router();

// Scraped job data is only for signed-in users.
router.use(requireAuth);

router.get("/", jobsController.listJobs);
router.get("/recommendations/:resumeId", jobsController.getRecommendations);

const liveSearchQuery = z.object({
  role: z.string().trim().min(1, "role is required").max(120),
  location: z.string().trim().min(1, "location is required").max(120),
  next_page_token: z.string().trim().max(2048).optional(),
});

router.get("/live-search", async (req, res, next) => {
  try {
    const parsed = liveSearchQuery.safeParse({
      role: typeof req.query.role === "string" ? req.query.role : "",
      location: typeof req.query.location === "string" ? req.query.location : "",
      next_page_token: typeof req.query.next_page_token === "string" ? req.query.next_page_token : undefined,
    });
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Both role and location are required.",
      });
      return;
    }
    const result = await searchJobs(parsed.data.role, parsed.data.location, parsed.data.next_page_token);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", jobsController.getJob);

router.use(jobsErrorHandler);

export default router;
