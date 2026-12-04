import { describe, expect, it } from "vitest";
import { assemble } from "./assemble";
import { readEducationIdentity } from "./education-fields";
import { ParseSchema } from "./schema";
import type { ExtractedDocument } from "./types";

describe("readEducationIdentity", () => {
  it("reads a university, degree, and field from one dated line", () => {
    expect(readEducationIdentity("GITAM University, B.tech in Computer Science\tAugust 2022 – April 2026")).toEqual({
      institution: "GITAM University",
      degree: "B.tech",
      fieldOfStudy: "Computer Science",
    });
  });

  it("reads a college and the intermediate stream", () => {
    expect(readEducationIdentity("Narayana College, Intermediate (MPC)\tJul 2020 – May 2022")).toEqual({
      institution: "Narayana College",
      degree: "Intermediate",
      fieldOfStudy: "MPC",
    });
  });

  it("keeps a school name when the line has no degree", () => {
    expect(readEducationIdentity("Narayana Group of Schools\tApr 2019 – Jun 2020")).toEqual({
      institution: "Narayana Group of Schools",
      degree: null,
      fieldOfStudy: null,
    });
  });

  it("fills school and degree from the header when the model leaves them empty", () => {
    const text = "GITAM University, B.tech in Computer Science\tAugust 2022 – April 2026";
    const doc: ExtractedDocument = {
      lines: [{
        id: 0, text, bullet: false, bold: false, caps: false, sizeRel: 0,
        indentLevel: 0, x: 0, textX: 0, size: 11, page: 1, y: 0, lineHeight: 11,
      }],
      links: [],
      pageCount: 1,
      source: "pdf",
    };
    const parsed = ParseSchema.parse({
      contact: { fullName: null, location: null, contactLineIds: [] },
      education: [{ institution: null, degree: null, fieldOfStudy: null, headerLineIds: [0], bulletLineIds: [] }],
    });
    const result = assemble(parsed, doc, { parser: "v2-groq", attempts: 1, parserVersion: "v2.0.0" });
    expect(result.education[0]).toMatchObject(readEducationIdentity(text));
    expect(result.education[0].dates?.text).toBe("August 2022 – April 2026");
  });
});
