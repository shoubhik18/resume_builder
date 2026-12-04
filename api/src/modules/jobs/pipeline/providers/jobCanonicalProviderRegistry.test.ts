import { describe, expect, it } from "vitest";

import { PLATFORMS } from "../../shared/platforms.js";
import { googleMapper } from "../../scraper/providers/google/google.mapper.js";

import { jobCanonicalProviderRegistry } from "./jobCanonicalProviderRegistry.js";

describe("jobCanonicalProviderRegistry", () => {
  // The scraper writes rawJob.platform; the registry must resolve exactly that
  // value. A typo on either side would strand every scraped job.
  it("resolves the platform the Google scraper writes onto raw jobs", () => {
    const rawJob = googleMapper.toRawJob(
      { platformJobId: "123", detailUrl: "https://example.test/jobs/123" },
      {
        jobUrl: "https://example.test/jobs/123",
        title: "Senior Software Engineer",
        companyName: "Google",
        rawText: "Senior Software Engineer",
      },
    );

    const provider = jobCanonicalProviderRegistry.get(rawJob.platform ?? "");

    expect(provider.providerId).toBe(rawJob.platform);
  });

  it("keys the Google provider by the shared platform constant", () => {
    expect(jobCanonicalProviderRegistry.get(PLATFORMS.GOOGLE_CAREERS).providerId).toBe(
      PLATFORMS.GOOGLE_CAREERS,
    );
  });
});
