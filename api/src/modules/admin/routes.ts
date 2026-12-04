import { Router } from "express";
import { requireAdmin } from "@/middlewares/auth";
import { adminController } from "./admin.controller";

const router = Router();

// Apply requireAdmin to ALL /api/admin/* routes
router.use(requireAdmin);

router.get("/overview", (req, res, next) => adminController.getOverview(req, res, next));
router.get("/sources", (req, res, next) => adminController.getSources(req, res, next));
router.get("/recent-jobs", (req, res, next) => adminController.getRecentJobs(req, res, next));

// Users Management
router.get("/users", (req, res, next) => adminController.getUsers(req, res, next));
router.get("/users/:id", (req, res, next) => adminController.getUserById(req, res, next));
router.post("/users", (req, res, next) => adminController.createUser(req, res, next));
router.put("/users/:id", (req, res, next) => adminController.updateUser(req, res, next));
router.delete("/users/:id", (req, res, next) => adminController.deleteUser(req, res, next));

export default router;
