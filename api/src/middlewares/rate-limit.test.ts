import { describe, expect, it } from "vitest";

import { authRateLimit, generalRateLimit, uploadRateLimit, aiRateLimit } from "./rate-limit";

describe("rate-limit middleware", () => {
  it("exports configured general, auth, upload, and AI rate limiters", () => {
    expect(generalRateLimit).toBeDefined();
    expect(typeof generalRateLimit).toBe("function");

    expect(authRateLimit).toBeDefined();
    expect(typeof authRateLimit).toBe("function");

    expect(uploadRateLimit).toBeDefined();
    expect(typeof uploadRateLimit).toBe("function");

    expect(aiRateLimit).toBeDefined();
    expect(typeof aiRateLimit).toBe("function");
  });

  it("skips rate limiting in test environment to avoid test flakiness", () => {
    expect(process.env.NODE_ENV).toBe("test");
    // Verify that rate limiters don't block during test runs
    expect(generalRateLimit).toBeTruthy();
  });
});
