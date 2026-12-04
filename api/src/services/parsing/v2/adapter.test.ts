import { describe, expect, it } from "vitest";
import { assemble } from "./assemble";
import { v2ToCanonical } from "./adapter";
import { ParseSchema } from "./schema";
import type { ExtractedDocument } from "./types";

const lines = [
  "Ada Lovelace",
  "ada@example.com",
  "Engineer\tAnalytical Engines\tJan 2020 - Dec 2022",
  "Built a calculator that kept front-end accuracy",
  "Intern\tBabbage Lab\tJun 2019 - Aug 2019",
  "Wrote notes on the engine",
  "HRMS",
  "Tech Stack: React (Redux, RTK), Node.js",
  "Technologies: Northwind Traders",
  "Shipped the attendance view",
  "B.Tech Computer Science, JNTU 2018 - 2022",
  "Languages: TypeScript, Python",
].map((text, id) => ({
  id, text, bullet: id === 3 || id === 5 || id === 9, bold: false, caps: false, sizeRel: 0 as const,
  indentLevel: 0, x: 0, textX: 0, size: 11, page: 1, y: id, lineHeight: 11,
}));

const doc: ExtractedDocument = { lines, links: [], pageCount: 1, source: "docx" };

describe("v2ToCanonical", () => {
  it("keeps job bullets verbatim, leaves description empty, and does not invent a profile URL", () => {
    const parsed = ParseSchema.parse({
      contact: { fullName: "Ada Lovelace", location: null, contactLineIds: [0, 1] },
      experience: [
        { title: "Engineer", company: "Analytical Engines", location: null, type: "full_time", headerLineIds: [2], bulletLineIds: [3] },
        { title: "Intern", company: "Babbage Lab", location: null, type: "full_time", headerLineIds: [4], bulletLineIds: [5] },
      ],
      projects: [{
        name: "HRMS",
        organization: null,
        headerLineIds: [6],
        techLineIds: [7, 8],
        bulletLineIds: [9],
      }],
      education: [{ institution: "JNTU", degree: "B.Tech Computer Science", fieldOfStudy: null, headerLineIds: [10], bulletLineIds: [] }],
      skills: [{ category: null, lineIds: [11] }],
      sectionHeadingLineIds: [],
      ignoredLineIds: [],
    });
    const assembled = assemble(parsed, doc, { parser: "v2-gemini", attempts: 1, parserVersion: "v2.0.0" });
    const canonical = v2ToCanonical(assembled);

    expect(canonical.parser_metadata.parser).toBe("v2-gemini");
    expect(canonical.professional_experience).toHaveLength(1);
    expect(canonical.professional_experience[0].description).toBe("");
    expect(canonical.professional_experience[0].responsibilities).toEqual([
      "Built a calculator that kept front-end accuracy",
    ]);
    expect(canonical.professional_experience[0].dates).toBe("Jan 2020 - Dec 2022");
    expect(canonical.internship_experience[0].company).toBe("Babbage Lab");
    expect(canonical.internship_experience[0].description).toBe("");
    expect(canonical.projects[0].technologies).toEqual(["React (Redux, RTK)", "Node.js", "Northwind Traders"]);
    expect((canonical.projects[0] as { bullet_points?: string[] }).bullet_points).toEqual(["Shipped the attendance view"]);
    expect(canonical.education[0].start_date).toBe("2018");
    expect(canonical.education[0].end_date).toBe("2022");
    expect(canonical.contact_information.email?.value).toBe("ada@example.com");
    expect(canonical.contact_information.linkedin?.value ?? null).toBeNull();
    expect(canonical.skills.normalized).toEqual(expect.arrayContaining(["TypeScript", "Python"]));
  });
});
