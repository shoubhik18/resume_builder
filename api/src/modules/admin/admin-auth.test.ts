import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
import http from "http";
import { app } from "@/app";
import { signAccessToken } from "@/lib/auth/jwt";
import * as authServiceModule from "@/services/auth";

describe("Phase 0 Security Integration Tests: Admin Route Guard & Role Enforcement", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://localhost:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it("returns 401 UNAUTHORIZED on /api/admin/overview when unauthenticated", async () => {
    const res = await fetch(`${baseUrl}/api/admin/overview`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("returns 401 UNAUTHORIZED on /api/admin/users when unauthenticated", async () => {
    const res = await fetch(`${baseUrl}/api/admin/users`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("returns 403 FORBIDDEN when user email is foo.admin@bar.com but DB role is USER", async () => {
    const fakeToken = signAccessToken({ sub: "user-1", jti: "jti-1" });

    // Mock getCurrentUserFromToken to simulate DB user with 'admin' in email but role 'USER'
    vi.spyOn(authServiceModule, "getCurrentUserFromToken").mockResolvedValueOnce({
      id: "user-1",
      fullName: "Foo Admin",
      email: "foo.admin@bar.com",
      imageUrl: null,
      role: "USER",
      createdAt: new Date(),
    });

    const res = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: {
        Authorization: `Bearer ${fakeToken}`,
      },
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("FORBIDDEN");
    expect(body.message).toContain("Administrative privileges are required");
  });

  it("allows access (200 OK) when user has genuine ADMIN role in DB", async () => {
    const fakeToken = signAccessToken({ sub: "admin-1", jti: "jti-admin" });

    vi.spyOn(authServiceModule, "getCurrentUserFromToken").mockResolvedValueOnce({
      id: "admin-1",
      fullName: "Real Admin",
      email: "realadmin@example.com",
      imageUrl: null,
      role: "ADMIN",
      createdAt: new Date(),
    });

    const res = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: {
        Authorization: `Bearer ${fakeToken}`,
      },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("totalJobs");
  });

  it("blocks /api/auth/google/demo with 404 NOT_FOUND when NODE_ENV === 'production'", async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      const res = await fetch(`${baseUrl}/api/auth/google/demo`, {
        method: "POST",
      });
      expect(res.status).toBe(404);
      if (res.headers.get("content-type")?.includes("application/json")) {
        const body = await res.json();
        expect(body.error).toBe("NOT_FOUND");
      }
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it("returns 401 UNAUTHORIZED on GET /api/auth/users/:userId/avatar without auth", async () => {
    const res = await fetch(`${baseUrl}/api/auth/users/user-123/avatar`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("returns 403 FORBIDDEN on GET /api/auth/users/:userId/avatar when accessing another user's avatar", async () => {
    const fakeToken = signAccessToken({ sub: "user-1", jti: "jti-1" });

    vi.spyOn(authServiceModule, "getCurrentUserFromToken").mockResolvedValueOnce({
      id: "user-1",
      fullName: "Regular User",
      email: "user1@example.com",
      imageUrl: null,
      role: "USER",
      createdAt: new Date(),
    });

    const res = await fetch(`${baseUrl}/api/auth/users/other-user-999/avatar`, {
      headers: {
        Authorization: `Bearer ${fakeToken}`,
      },
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("FORBIDDEN");
  });
});
