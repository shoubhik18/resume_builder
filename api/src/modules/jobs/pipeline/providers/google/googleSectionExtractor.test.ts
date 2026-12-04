import { describe, expect, it } from "vitest";

import { loadRawJobFixture } from "../../__fixtures__/loadRawJobFixture.js";

import { googleSectionExtractor } from "./googleSectionExtractor.js";

const extractFixture = (name: string) =>
  googleSectionExtractor.extract(loadRawJobFixture("google", name).rawText);

/** A minimal Google posting; each test removes or changes one part. */
function posting(parts: {
  header?: string;
  minimum?: string;
  preferred?: string;
  about?: string;
  responsibilities?: string;
  footer?: string;
}): string {
  return [
    parts.header ??
      "Senior Engineer\nshare\nShare Senior Engineer\ncorporate_fare\nGoogle\nplace\nAustin, TX, USA\nbar_chart\nMid\nApply",
    parts.minimum ?? "Minimum qualifications:\nBachelor's degree.\n5 years of experience.",
    parts.preferred ?? "Preferred qualifications:\nMaster's degree.",
    parts.about ?? "About the job\n\nYou will build things.",
    parts.responsibilities ?? "Responsibilities\nWrite code.\nReview code.",
    parts.footer ??
      "Information collected and processed as part of your Google Careers profile is subject to policy.\n" +
        "Google is proud to be an equal opportunity and affirmative action employer.",
  ].join("\n");
}

describe("googleSectionExtractor on real postings", () => {
  it("reads a complete posting with no warnings", () => {
    const sections = extractFixture("senior-swe-with-salary");

    expect(sections.title).toBe("Senior Software Engineer");
    expect(sections.company).toBe("Google");
    expect(sections.locations).toEqual(["Addison, TX, USA"]);
    expect(sections.level).toBe("Mid");
    expect(sections.responsibilities).toHaveLength(5);
    expect(sections.warnings).toEqual([]);
  });

  // Header: "corporate_fare\nYouTube".
  it("reads the company from the posting header", () => {
    expect(extractFixture("youtube-industry-multi-location").company).toBe("YouTube");
  });

  // Header: "Beijing, China\n; Shanghai, China".
  it("reads every location listed in the header", () => {
    expect(extractFixture("youtube-industry-multi-location").locations).toEqual([
      "Beijing, China",
      "Shanghai, China",
    ]);
  });

  // Header shows "+5 more"; the "Note: ... from the following:" line has all 7.
  it("prefers the full preferred-location list over a truncated header", () => {
    expect(extractFixture("land-dev-long").locations).toEqual([
      "Kirkland, WA, USA",
      "Addison, TX, USA",
      "New York, NY, USA",
      "Reston, VA, USA",
      "San Francisco, CA, USA",
      "Sunnyvale, CA, USA",
      "Thornton, CO, USA",
    ]);
  });
});

describe("googleSectionExtractor robustness", () => {
  it("returns an empty section and a warning when a section heading is missing", () => {
    const sections = googleSectionExtractor.extract(posting({ preferred: "" }));

    expect(sections.preferredQualifications).toEqual([]);
    expect(sections.warnings).toContain("MISSING_SECTION:preferredQualifications");
  });

  it("does not let a section swallow the next one when its usual end marker is missing", () => {
    const sections = googleSectionExtractor.extract(posting({ preferred: "" }));

    expect(sections.minimumQualifications).toEqual(["Bachelor's degree.", "5 years of experience."]);
  });

  it("stops at legal boilerplate when the usual footer marker is missing", () => {
    const sections = googleSectionExtractor.extract(
      posting({
        footer:
          "Google is proud to be an equal opportunity and affirmative action employer.\n" +
          "To all recruitment agencies: Google does not accept agency resumes.",
      }),
    );

    expect(sections.responsibilities).toEqual(["Write code.", "Review code."]);
  });

  it("merges a bullet that wrapped onto a second line", () => {
    const sections = googleSectionExtractor.extract(
      posting({
        responsibilities:
          "Responsibilities\nWrite and test product or system\ndevelopment code.\nReview code.",
      }),
    );

    expect(sections.responsibilities).toEqual([
      "Write and test product or system development code.",
      "Review code.",
    ]);
  });

  it("warns about every missing part of an empty page", () => {
    const sections = googleSectionExtractor.extract("");

    expect(sections.title).toBe("");
    expect(sections.warnings).toEqual(
      expect.arrayContaining([
        "MISSING_FIELD:title",
        "MISSING_FIELD:location",
        "MISSING_SECTION:minimumQualifications",
        "MISSING_SECTION:responsibilities",
      ]),
    );
  });
});
