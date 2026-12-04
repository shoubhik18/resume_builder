import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  GOOGLE_FIXTURES,
  loadRawJobFixture,
} from "../../__fixtures__/loadRawJobFixture.js";

import { googleCanonicalProvider } from "./googleCanonicalProvider.js";

const map = (name: string) =>
  googleCanonicalProvider.map(loadRawJobFixture("google", name));

beforeAll(() => {
  // The extractor stamps new Date() into metadata.processedAt.
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
});

afterAll(() => {
  vi.useRealTimers();
});

/* ============================================================================
 * Characterization: pins CURRENT output so later refactors show every change.
 * A snapshot diff is expected when a step deliberately fixes a field; review
 * it and update with `npx vitest -u`, never blindly.
 * ==========================================================================*/

describe("googleCanonicalProvider characterization", () => {
  for (const name of GOOGLE_FIXTURES) {
    it(`maps ${name} the same way as before`, async () => {
      const canonical = await map(name);

      await expect(JSON.stringify(canonical, null, 2)).toMatchFileSnapshot(
        `./__snapshots__/google/${name}.canonical.json`,
      );
    });
  }
});

describe("googleCanonicalProvider provenance", () => {
  it("records which provider and parser version produced the job", async () => {
    const { metadata } = await map("senior-swe-with-salary");

    expect(metadata.providerId).toBe("Google Careers");
    // 2.0.0: the line-based extractor (Step 10) changed extraction output.
    expect(metadata.parserVersion).toBe("2.0.0");
  });

  it("forwards extractor warnings into metadata.warnings", async () => {
    const raw = loadRawJobFixture("google", "senior-swe-with-salary");
    const withoutPreferred = {
      ...raw,
      rawText: raw.rawText.replace("Preferred qualifications:", "Nice to have:"),
    };

    const { metadata } = await googleCanonicalProvider.map(withoutPreferred);

    expect(metadata.warnings).toContain("MISSING_SECTION:preferredQualifications");
  });
});

describe("googleCanonicalProvider locations", () => {
  // Header "Beijing, China\n; Shanghai, China".
  it("keeps the first location as primary and the rest as additional", async () => {
    const { location } = await map("youtube-industry-multi-location");

    expect(location).toMatchObject({ city: "Beijing", country: "China" });
    expect(location.additional).toEqual([{ city: "Shanghai", country: "China" }]);
  });

  // "...from the following: Kirkland, WA, USA; Addison, TX, USA; ... Thornton, CO, USA."
  it("carries every preferred location of a 7-location posting", async () => {
    const { location } = await map("land-dev-long");

    expect(location.additional?.map((l) => l.city)).toEqual([
      "Addison",
      "New York",
      "Reston",
      "San Francisco",
      "Sunnyvale",
      "Thornton",
    ]);
  });
});

/* ============================================================================
 * Known-wrong behavior. Each expectation is hand-derived from the fixture text.
 * `it.fails` passes while the bug exists; the named step flips it to `it`.
 * ==========================================================================*/

describe("googleCanonicalProvider known defects", () => {
  // Fixture: "Ireland: €76000 - €77500 (EUR) + 35% bonus target + equity"
  it("reads a EUR pay range", async () => {
    const { compensation } = await map("account-exec-eur-dublin");

    expect(compensation.currency).toBe("EUR");
    expect(compensation.minimumSalary).toBe(76000);
    expect(compensation.maximumSalary).toBe(77500);
  });

  // Fixture: "Poland: zł364000 - zł373000 (PLN) + 15% bonus target + equity"
  it("reads a PLN pay range", async () => {
    const { compensation } = await map("senior-swe-pln-warsaw");

    expect(compensation.currency).toBe("PLN");
    expect(compensation.minimumSalary).toBe(364000);
    expect(compensation.maximumSalary).toBe(373000);
  });

  // Fixture: "US: $174000 - $252000 (USD) + 15% bonus target + equity + benefits"
  it("records the stated bonus and equity", async () => {
    const { compensation } = await map("senior-swe-with-salary");

    expect(compensation.bonus).toBe(true);
    expect(compensation.equity).toBe(true);
  });

  // Fixture: no pay line at all. Must not invent a currency or period.
  it("leaves compensation unknown when there is no pay line", async () => {
    const { compensation } = await map("financial-accountant-no-pay");

    expect(compensation.currency).toBeUndefined();
    expect(compensation.minimumSalary).toBeUndefined();
    expect(compensation.maximumSalary).toBeUndefined();
    expect(compensation.salaryPeriod ?? undefined).toBeUndefined();
  });

  // Fixture minimum qualifications start with "Experience with performing
  // component-level repairs..." and name no degree at all.
  it("does not use a non-degree line as minimumEducation", async () => {
    const { requirements } = await map("dc-technician-night");

    expect(requirements.minimumEducation ?? "").toBe("");
  });

  // Fixture: "place\nSeoul, South Korea" — two parts, city + country.
  it("puts the country of a two-part location in country", async () => {
    const { location } = await map("financial-accountant-no-pay");

    expect(location.city).toBe("Seoul");
    expect(location.state ?? "").toBe("");
    expect(location.country).toBe("South Korea");
  });

  it("puts Ireland in country for Dublin, Ireland", async () => {
    const { location } = await map("account-exec-eur-dublin");

    expect(location.city).toBe("Dublin");
    expect(location.country).toBe("Ireland");
  });

  // The 500-char summary must not end in the middle of a word. Fixed in Step 8.
  it("cuts the summary at a word boundary", async () => {
    const raw = loadRawJobFixture("google", "senior-swe-with-salary").rawText;
    const { job } = await map("senior-swe-with-salary");

    const stem = job.summary.replace(/\.\.\.$/, "");
    const next = raw.charAt(raw.indexOf(stem) + stem.length);

    expect(stem.length).toBeGreaterThan(0);
    expect(next).toMatch(/[\s.,;]/);
  });

  // Fixture header: "corporate_fare\nYouTube" while the scraped column says
  // "Google". The posting's own company line is the more specific source.
  it("takes the company from the posting header", async () => {
    const { company } = await map("youtube-industry-multi-location");

    expect(company.name).toBe("YouTube");
  });

  // Fixture: "Kirkland, WA, USA" is correct as the primary location today.
  it("keeps the first listed location as the primary location", async () => {
    const { location } = await map("land-dev-long");

    expect(location.city).toBe("Kirkland");
    expect(location.state).toBe("WA");
    expect(location.country).toBe("USA");
  });
});
