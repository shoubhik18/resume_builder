import { Router } from "express";

import { authRouter } from "@/modules/auth";
import { resumesRouter } from "@/modules/resumes";
import { jobsRouter } from "@/modules/jobs";
import { adminRouter } from "@/modules/admin";
import linkedinRouter from "@/modules/linkedin/routes";

const router = Router();

router.use("/auth", authRouter);
router.use("/resumes", resumesRouter);
router.use("/jobs", jobsRouter);
router.use("/admin", adminRouter);
router.use("/linkedin", linkedinRouter);

export default router;
