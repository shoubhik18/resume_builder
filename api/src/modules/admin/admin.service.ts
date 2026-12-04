import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, resumes } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import { dashboardService as jobStats } from "@/modules/jobs/admin/services/dashboard.service";
import type {
  AdminOverviewStats,
  AdminSourcesResponse,
  AdminRecentJobsResponse,
  AdminUserItem,
  AdminUserDetail,
} from "./admin.types";
import type {
  CreateAdminUserInput,
  UpdateAdminUserInput,
  UserListQueryParams,
} from "./admin.schema";

export class AdminService {
  async getOverview(): Promise<AdminOverviewStats> {
    return jobStats.getOverview();
  }

  async getSources(): Promise<AdminSourcesResponse> {
    return jobStats.getSources();
  }

  async getRecentJobs(): Promise<AdminRecentJobsResponse> {
    return jobStats.getRecentJobs();
  }

  async getUsers(params: UserListQueryParams): Promise<{ users: AdminUserItem[]; total: number }> {
    const { search, role, limit, offset } = params;

    const conditions = [];

    if (search && search.trim()) {
      const pattern = `%${search.trim().toLowerCase()}%`;
      conditions.push(
        or(
          ilike(users.fullName, pattern),
          ilike(users.email, pattern)
        )
      );
    }

    if (role && role !== "ALL") {
      conditions.push(eq(users.role, role));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Get total count
    const [countResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(whereClause);
    const total = countResult?.count ?? 0;

    // Get users with resume count
    const resumeCountSubquery = db
      .select({
        userId: resumes.userId,
        resumeCount: sql<number>`count(*)::int`.as("resume_count"),
      })
      .from(resumes)
      .groupBy(resumes.userId)
      .as("rc");

    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: sql<string>`coalesce(${users.role}, 'USER')`,
        createdAt: users.createdAt,
        resumeCount: sql<number>`coalesce(${resumeCountSubquery.resumeCount}, 0)::int`,
      })
      .from(users)
      .leftJoin(resumeCountSubquery, eq(users.id, resumeCountSubquery.userId))
      .where(whereClause)
      .orderBy(desc(users.createdAt))
      .limit(limit)
      .offset(offset);

    return {
      users: rows.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        email: r.email,
        role: r.role || "USER",
        createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
        resumeCount: Number(r.resumeCount) || 0,
      })),
      total,
    };
  }

  async getUserById(id: string): Promise<AdminUserDetail | null> {
    const [user] = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: sql<string>`coalesce(${users.role}, 'USER')`,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) return null;

    const userResumes = await db
      .select({
        id: resumes.id,
        name: resumes.name,
        template: sql<string>`coalesce(${resumes.template}, 'classic')`,
        atsScore: resumes.atsScore,
        createdAt: resumes.createdAt,
        updatedAt: resumes.updatedAt,
      })
      .from(resumes)
      .where(eq(resumes.userId, id))
      .orderBy(desc(resumes.updatedAt));

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role || "USER",
      createdAt: user.createdAt ? user.createdAt.toISOString() : new Date().toISOString(),
      resumes: userResumes.map((r) => ({
        id: r.id,
        name: r.name,
        template: r.template,
        atsScore: r.atsScore !== null ? Number(r.atsScore) : null,
        createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
        updatedAt: r.updatedAt ? r.updatedAt.toISOString() : new Date().toISOString(),
      })),
    };
  }

  async createUser(input: CreateAdminUserInput): Promise<AdminUserItem> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing) {
      const error: any = new Error("A user with this email address already exists.");
      error.status = 409;
      error.code = "EMAIL_EXISTS";
      throw error;
    }

    const hashedPassword = await hashPassword(input.password);

    const [newUser] = await db
      .insert(users)
      .values({
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: input.role || "USER",
      })
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      });

    return {
      id: newUser.id,
      fullName: newUser.fullName,
      email: newUser.email,
      role: newUser.role || "USER",
      createdAt: newUser.createdAt ? newUser.createdAt.toISOString() : new Date().toISOString(),
      resumeCount: 0,
    };
  }

  async updateUser(id: string, input: UpdateAdminUserInput): Promise<AdminUserItem> {
    const [existing] = await db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!existing) {
      const error: any = new Error("User not found.");
      error.status = 404;
      error.code = "NOT_FOUND";
      throw error;
    }

    const updates: Record<string, any> = {};

    if (input.fullName && input.fullName.trim()) {
      updates.fullName = input.fullName.trim();
    }

    if (input.email && input.email.trim()) {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (normalizedEmail !== existing.email.toLowerCase()) {
        const [conflict] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, normalizedEmail))
          .limit(1);

        if (conflict) {
          const error: any = new Error("Another user already exists with this email address.");
          error.status = 409;
          error.code = "EMAIL_EXISTS";
          throw error;
        }
        updates.email = normalizedEmail;
      }
    }

    if (input.role) {
      updates.role = input.role;
    }

    if (input.password && input.password.trim()) {
      updates.password = await hashPassword(input.password.trim());
    }

    let updatedUser = existing;
    if (Object.keys(updates).length > 0) {
      const [res] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, id))
        .returning();
      updatedUser = res;
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(resumes)
      .where(eq(resumes.userId, id));

    return {
      id: updatedUser.id,
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      role: updatedUser.role || "USER",
      createdAt: updatedUser.createdAt ? updatedUser.createdAt.toISOString() : new Date().toISOString(),
      resumeCount: countResult?.count ?? 0,
    };
  }

  async deleteUser(id: string, currentAdminId: string): Promise<void> {
    if (id === currentAdminId) {
      const error: any = new Error("You cannot delete your own administrative account.");
      error.status = 400;
      error.code = "CANNOT_DELETE_SELF";
      throw error;
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!existing) {
      const error: any = new Error("User not found.");
      error.status = 404;
      error.code = "NOT_FOUND";
      throw error;
    }

    await db.delete(users).where(eq(users.id, id));
  }
}

export const adminService = new AdminService();
