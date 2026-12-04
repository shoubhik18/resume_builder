import http from "http";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { app } from "@/app";
import { signAccessToken } from "@/lib/auth/jwt";
import * as authServiceModule from "@/services/auth";

import { ApiError } from "./utils/apiError.js";

const service = vi.hoisted(() => ({
  listJobs: vi.fn(),
  getJob: vi.fn(),
  recommendForResume: vi.fn(),
}));

vi.mock("@/modules/jobs/jobs.service", () => ({ jobsService: service }));

const RESUME_ID = "22222222-2222-4222-8222-222222222222";
const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  fullName: "Test User",
  email: "user@example.com",
  imageUrl: null,
  role: "USER",
  createdAt: new Date(),
};

describe("/api/jobs", () => {
  let server: http.Server;
  let baseUrl: string;
  const token = signAccessToken({ sub: USER.id, jti: "jti-jobs" });
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") baseUrl = `http://localhost:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.values(service).forEach((fn) => fn.mockReset());
    vi.spyOn(authServiceModule, "getCurrentUserFromToken").mockImplementation(async (value?: string) =>
      value === token ? USER : null,
    );
  });

  it.each(["/api/jobs", "/api/jobs/job_1", `/api/jobs/recommendations/${RESUME_ID}`])(
    "returns 401 for %s without a token",
    async (path) => {
      const res = await fetch(`${baseUrl}${path}`);
      expect(res.status).toBe(401);
      expect((await res.json()).error).toBe("UNAUTHORIZED");
    },
  );

  it("lists jobs with pagination", async () => {
    service.listJobs.mockResolvedValue({ jobs: [{ id: "job_1", title: "Backend Engineer" }], total: 1, limit: 5, offset: 0 });

    const res = await fetch(`${baseUrl}/api/jobs?limit=5`, auth);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobs: [{ id: "job_1", title: "Backend Engineer" }], total: 1, limit: 5, offset: 0 });
    expect(service.listJobs).toHaveBeenCalledWith({ limit: 5, offset: 0 });
  });

  it("rejects an invalid page size as a validation error", async () => {
    const res = await fetch(`${baseUrl}/api/jobs?limit=0`, auth);

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("VALIDATION_ERROR");
    expect(service.listJobs).not.toHaveBeenCalled();
  });

  it("returns a job, or 404 in GetHired's error shape", async () => {
    service.getJob.mockResolvedValueOnce({ id: "job_1", job: { title: "Backend Engineer" } });
    const found = await fetch(`${baseUrl}/api/jobs/job_1`, auth);
    expect(found.status).toBe(200);
    expect((await found.json()).id).toBe("job_1");

    service.getJob.mockRejectedValueOnce(new ApiError(404, "Job not found"));
    const missing = await fetch(`${baseUrl}/api/jobs/nope`, auth);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "NOT_FOUND", message: "Job not found" });
  });

  it("returns recommendations for the signed-in user's resume", async () => {
    service.recommendForResume.mockResolvedValue({ status: "ok", body: { jobs: [{ id: "job_1", matchScore: 70 }], total: 1 } });

    const res = await fetch(`${baseUrl}/api/jobs/recommendations/${RESUME_ID}`, auth);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobs: [{ id: "job_1", matchScore: 70 }], total: 1 });
    expect(service.recommendForResume).toHaveBeenCalledWith(RESUME_ID, USER.id);
  });

  it("answers 409 EXPERIENCE_LEVEL_REQUIRED like the job-matches view", async () => {
    service.recommendForResume.mockResolvedValue({ status: "confirmation_required" });

    const res = await fetch(`${baseUrl}/api/jobs/recommendations/${RESUME_ID}`, auth);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "EXPERIENCE_LEVEL_REQUIRED", scoreStatus: "awaiting_confirmation", score: null });
  });

  it("answers 503 when embeddings are unavailable and 400 for a bad resume id", async () => {
    service.recommendForResume.mockRejectedValue(
      new ApiError(503, "Job recommendations are unavailable right now.", [], "RECOMMENDATIONS_UNAVAILABLE"),
    );
    const unavailable = await fetch(`${baseUrl}/api/jobs/recommendations/${RESUME_ID}`, auth);
    expect(unavailable.status).toBe(503);
    expect((await unavailable.json()).error).toBe("RECOMMENDATIONS_UNAVAILABLE");

    const invalid = await fetch(`${baseUrl}/api/jobs/recommendations/not-a-uuid`, auth);
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error).toBe("INVALID_RESUME_ID");
  });
});
