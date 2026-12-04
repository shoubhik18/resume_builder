import { Request, Response, NextFunction } from "express";
import { adminService } from "./admin.service";
import {
  createAdminUserSchema,
  updateAdminUserSchema,
  userListQuerySchema,
} from "./admin.schema";

export class AdminController {
  async getOverview(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await adminService.getOverview();
      res.json(stats);
    } catch (err) {
      next(err);
    }
  }

  async getSources(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const sources = await adminService.getSources();
      res.json(sources);
    } catch (err) {
      next(err);
    }
  }

  async getRecentJobs(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const recentJobs = await adminService.getRecentJobs();
      res.json(recentJobs);
    } catch (err) {
      next(err);
    }
  }

  async getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = userListQuerySchema.parse(req.query);
      const result = await adminService.getUsers(query);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  async getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      const user = await adminService.getUserById(id);
      if (!user) {
        res.status(404).json({ error: "NOT_FOUND", message: "User not found." });
        return;
      }
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }

  async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = createAdminUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message || "Invalid user data.",
          issues: parsed.error.issues,
        });
        return;
      }
      const user = await adminService.createUser(parsed.data);
      res.status(201).json({ message: "User created successfully.", user });
    } catch (err: any) {
      if (err?.status) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      next(err);
    }
  }

  async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      const parsed = updateAdminUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message || "Invalid update data.",
          issues: parsed.error.issues,
        });
        return;
      }
      const user = await adminService.updateUser(id, parsed.data);
      res.json({ message: "User updated successfully.", user });
    } catch (err: any) {
      if (err?.status) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      next(err);
    }
  }

  async deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      const currentAdminId = res.locals.user?.id || "";
      await adminService.deleteUser(id, currentAdminId);
      res.json({ message: "User deleted successfully." });
    } catch (err: any) {
      if (err?.status) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      next(err);
    }
  }
}

export const adminController = new AdminController();
