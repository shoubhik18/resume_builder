import { describe, expect, it } from "vitest";

import {
  coalescePublicationSections,
  extractCustomSectionsFromRawText,
  isIncompleteExtraction,
} from "./grok-resume-parser";
import type { CanonicalResume } from "@/services/resume/canonical-resume";

describe("publications custom sections", () => {
  it("keeps a PDF-wrapped publications citation as one text paragraph", () => {
    const text = `DIGARINTI SREE VARSHINI
varshini@example.com

Additional Skills: OOPS, Debugging

PUBLICATIONS
D. Sree Varshini et al., “ADAS Based Adaptive Lane Detection Algorithm for Curved and Discontinuous Road Markings
Using MATLAB
” in 2025 International Conference on Machine Learning and Autonomous Systems (ICMLAS)
Prawet
Thailand
March 10–12
2025
IEEE. DOI: 10.1109/ICMLAS64557.2025.10968992

EDUCATION
B.Tech ECE`;

    const sections = extractCustomSectionsFromRawText(text);
    const pubs = sections.find((s) => /publication/i.test(s.title));
    expect(pubs).toBeTruthy();
    expect(pubs!.section_type).toBe("text");
    expect(pubs!.items).toEqual([]);
    expect(pubs!.content || "").toContain("ADAS Based Adaptive Lane Detection");
    expect(pubs!.content || "").toContain("IEEE");
    expect(pubs!.content || "").not.toMatch(/^Using MATLAB$/m);
    // Must be a single joined paragraph, not many short fragments
    expect((pubs!.content || "").split(/\n/).length).toBe(1);
  });

  it("coalesces fragmented publication bullets into content", () => {
    const coalesced = coalescePublicationSections([
      {
        id: "1",
        title: "Publications",
        section_type: "bullets",
        items: [
          "D. Sree Varshini et al., “ADAS Based Adaptive Lane Detection",
          "Using MATLAB",
          "” in 2025 International Conference",
          "IEEE. DOI: 10.1109/example",
        ],
        content: null,
      },
    ]);
    expect(coalesced[0].section_type).toBe("text");
    expect(coalesced[0].items).toEqual([]);
    expect(coalesced[0].content || "").toContain("Using MATLAB");
    expect(coalesced[0].content || "").toContain("IEEE");
  });

  it("flags incomplete extraction when education heading exists but edu array empty", () => {
    const canonical = {
      education: [],
      projects: [{ name: "X", responsibilities: ["Built it"] }],
      professional_experience: [{ company: "A", job_title: "Dev" }],
      internship_experience: [],
      contact_information: { full_name: { value: "Test" } },
    } as unknown as CanonicalResume;
    expect(
      isIncompleteExtraction(
        canonical,
        "EDUCATION\nB.Tech\nPROJECTS\nFoo\nEXPERIENCE\nBar"
      )
    ).toBe(true);
  });

  it("flags incomplete extraction when most projects lack narrative", () => {
    const canonical = {
      education: [{ degree: "B.Tech", institution: "X" }],
      projects: [
        { name: "SEObotAI", technologies: ["React"], responsibilities: [] },
        { name: "HRMS", technologies: ["Next"], responsibilities: [] },
        { name: "Lane", responsibilities: ["Designed algorithm"] },
      ],
      professional_experience: [{ company: "A", job_title: "Dev", responsibilities: ["Did work"] }],
      internship_experience: [],
      contact_information: { full_name: { value: "Test" } },
    } as unknown as CanonicalResume;
    expect(isIncompleteExtraction(canonical, "PROJECTS\nSEObotAI\n• Built\nEDUCATION\nB.Tech")).toBe(true);
  });
});
