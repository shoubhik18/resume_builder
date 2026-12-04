import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const routesPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "routes.ts");

describe("LinkedIn routes security wiring", () => {
  it("requires auth and rate limits AI endpoints", () => {
    const source = readFileSync(routesPath, "utf8");
    expect(source).toContain("requireAuth");
    expect(source).toContain("aiRateLimit");
    expect(source).toContain("/resumes/:resumeId/optimization");
    expect(source).toMatch(/router\.post\("\/scrape",\s*aiRateLimit/);
  });
});