import { z } from "zod";

export const adminQuerySchema = z.object({
  limit: z.coerce.number().optional().default(10),
  page: z.coerce.number().optional().default(1),
});

export const userListQuerySchema = z.object({
  search: z.string().optional().default(""),
  role: z.enum(["ALL", "USER", "ADMIN"]).optional().default("ALL"),
  limit: z.coerce.number().optional().default(50),
  offset: z.coerce.number().optional().default(0),
});

export const createAdminUserSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(255),
  email: z.string().trim().email("Please provide a valid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["USER", "ADMIN"]).default("USER"),
});

export const updateAdminUserSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters").max(255).optional(),
  email: z.string().trim().email("Please provide a valid email address").max(255).optional(),
  password: z.string().min(6, "Password must be at least 6 characters").optional().or(z.literal("")),
  role: z.enum(["USER", "ADMIN"]).optional(),
});

export type AdminQueryParams = z.infer<typeof adminQuerySchema>;
export type UserListQueryParams = z.infer<typeof userListQuerySchema>;
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;
