import { Router } from "express";

import { requireAuth } from "@/middlewares/auth";
import { aiRateLimit } from "@/middlewares/rate-limit";
import {
  scrapeProfileHandler,
  getAllProfilesHandler,
  getProfileByIdHandler,
  deleteProfileHandler,
  getScrapeJobsHandler,
  generateScoreReportHandler,
  generateProfileOptimizationHandler,
  getProfileReportsHandler,
  getReportByUuidHandler,
  getResumeOptimizationHandler,
  postResumeOptimizationHandler,
  postResumeAboutRegenerateHandler,
} from "./linkedin.controller";
import { validateScrapeProfile } from "./linkedin.validator";

const router = Router();

router.use(requireAuth);

router.get("/resumes/:resumeId/optimization", getResumeOptimizationHandler);
router.post("/resumes/:resumeId/optimization", aiRateLimit, postResumeOptimizationHandler);
router.post(
  "/resumes/:resumeId/optimization/about/regenerate",
  aiRateLimit,
  postResumeAboutRegenerateHandler
);

router.post("/scrape", aiRateLimit, validateScrapeProfile, scrapeProfileHandler);

router.get("/profiles", getAllProfilesHandler);
router.get("/profiles/jobs", getScrapeJobsHandler);
router.get("/profiles/:id", getProfileByIdHandler);
router.delete("/profiles/:id", deleteProfileHandler);

router.post("/score", aiRateLimit, generateScoreReportHandler);
router.post("/profiles/:id/score", aiRateLimit, generateScoreReportHandler);
router.post("/:id/score", aiRateLimit, generateScoreReportHandler);

router.post("/profiles/:id/optimize", aiRateLimit, generateProfileOptimizationHandler);
router.post("/:id/optimize", aiRateLimit, generateProfileOptimizationHandler);

router.get("/profiles/:id/score-reports", getProfileReportsHandler);
router.get("/:id/reports", getProfileReportsHandler);
router.get("/reports/:reportId", getReportByUuidHandler);

export default router;