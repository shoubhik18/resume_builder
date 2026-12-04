import { describe, expect, it, vi } from "vitest";

import { classifyGoogleJobPage, createGoogleAvailabilityChecker } from "./google.availability.js";

// Trimmed from real responses (Nov 2026): the markers sit ~1 MB into the page.
const LIVE = `<html><head><script>/* ~1 MB of inline script */</script>
<title>Legal Trainee (Fixed-Term Contract) (English, Italian) — Google Careers</title></head>
<body><h3>Minimum qualifications:</h3></body></html>`;

const TAKEN_DOWN = `<html><head><script>/* ... */</script>
<title>Jobs search — Google Careers</title></head>
<body><c-wiz>Job not found.  This job may have been taken down.</c-wiz>
<h3>Minimum qualifications:</h3></body></html>`;

describe("classifyGoogleJobPage", () => {
  it("is open when the page is titled with the job", () => {
    expect(classifyGoogleJobPage(200, LIVE)).toBe("open");
  });

  it("is expired when Google says the job was not found", () => {
    expect(classifyGoogleJobPage(200, TAKEN_DOWN)).toBe("expired");
  });

  it.each([404, 410])("is expired on HTTP %i", (status) => {
    expect(classifyGoogleJobPage(status, "")).toBe("expired");
  });

  // Never delete on doubt.
  it.each([
    ["rate limited", 429, ""],
    ["server error", 503, ""],
    ["a bot check page", 200, "<title>Sorry...</title><body>unusual traffic</body>"],
    ["the search page without the not-found notice", 200, "<title>Jobs search — Google Careers</title>"],
    ["the not-found notice under a job title", 200, LIVE.replace("<body>", "<body>Job not found.")],
    ["an empty page", 200, ""],
  ])("is unknown for %s", (_label, status, html) => {
    expect(classifyGoogleJobPage(status, html)).toBe("unknown");
  });
});

describe("googleAvailabilityChecker", () => {
  const job = { jobUrl: "https://www.google.com/about/careers/applications/jobs/results/1-x" };

  it("fetches the job URL and classifies the response", async () => {
    const fetchImpl = vi.fn(async () => new Response(TAKEN_DOWN, { status: 200 }));

    await expect(createGoogleAvailabilityChecker(fetchImpl).check(job)).resolves.toBe("expired");
    expect(fetchImpl).toHaveBeenCalledWith(job.jobUrl, expect.anything());
  });

  it("is unknown when the request fails", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });

    await expect(createGoogleAvailabilityChecker(fetchImpl).check(job)).resolves.toBe("unknown");
  });
});
