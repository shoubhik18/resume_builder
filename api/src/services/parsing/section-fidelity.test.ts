import { describe, expect, it } from "vitest";

import type { CanonicalResume } from "@/services/resume/canonical-resume";

import {
  appendSectionFidelityWarnings,
  extractCustomSectionsFromRawText,
  reconcileMisplacedCoursework,
} from "./grok-resume-parser";

describe("section fidelity", () => {
  it("extracts a Courses block into custom_sections", () => {
    const text = `ALICE EXAMPLE
alice@example.com

EDUCATION
B.Tech Computer Science, State University, 2020-2024

COURSES
• Data Structures and Algorithms
• Operating Systems
• Database Management Systems

EXPERIENCE
Software Intern, Acme Corp`;

    const sections = extractCustomSectionsFromRawText(text);
    const courses = sections.find((s) => /courses/i.test(s.title));
    expect(courses).toBeTruthy();
    expect(courses!.items).toEqual(
      expect.arrayContaining(["Data Structures and Algorithms", "Operating Systems", "Database Management Systems"])
    );
  });

  it("keeps education-only content when Courses is absent", () => {
    const text = `BOB BUILDER
bob@example.com

EDUCATION
B.Tech ECE, 2018-2022, CGPA 8.5`;

    const sections = extractCustomSectionsFromRawText(text);
    expect(sections.find((s) => /courses/i.test(s.title))).toBeFalsy();
  });

  it("reconciles coursework wrongly placed on education when COURSES heading exists", () => {
    const canonical = {
      education: [
        {
          degree: "B.Tech",
          institution: "University",
          relevant_coursework: ["Machine Learning", "Cloud Computing"],
        },
      ],
      custom_sections: [],
      parser_metadata: { warnings: [] },
    } as unknown as CanonicalResume;

    const raw = "EDUCATION\nB.Tech\nCOURSES\n• Machine Learning";

    reconcileMisplacedCoursework(canonical, raw);

    expect(canonical.education![0].relevant_coursework).toEqual([]);
    const courses = canonical.custom_sections!.find((s) => /courses/i.test(s.title));
    expect(courses?.items).toEqual(expect.arrayContaining(["Machine Learning", "Cloud Computing"]));
  });

  it("warns when Courses heading is not mapped to custom_sections", () => {
    const canonical = {
      education: [{ degree: "B.Tech", institution: "U" }],
      custom_sections: [],
      parser_metadata: { warnings: [] },
    } as unknown as CanonicalResume;

    const raw = "COURSES\n• Compiler Design";

    appendSectionFidelityWarnings(canonical, raw);

    expect(canonical.parser_metadata!.warnings!.some((w) => /Courses/i.test(w))).toBe(true);
  });
});