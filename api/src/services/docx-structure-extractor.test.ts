import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { extractStructuredDocx, isValidDocxHeader } from "./docx-structure-extractor";

describe("DOCX Structure Extractor", () => {
  it("validates docx header signature", () => {
    const validHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]);
    expect(isValidDocxHeader(validHeader)).toBe(true);

    const invalidHeader = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    expect(isValidDocxHeader(invalidHeader)).toBe(false);
  });

  it("extracts structured text and bullet points from docx test file", async () => {
    const testDocPath = path.resolve(process.cwd(), "node_modules/mammoth/test/test-data/simple-list.docx");
    if (!fs.existsSync(testDocPath)) {
      return;
    }
    const buffer = fs.readFileSync(testDocPath);
    expect(isValidDocxHeader(buffer)).toBe(true);

    const result = await extractStructuredDocx(buffer);
    expect(result.extractorUsed).toBe("mammoth_structured");
    expect(result.formattedText).toContain("Apple");
    expect(result.formattedText).toContain("Banana");
    expect(result.bulletPoints).toContain("Apple");
    expect(result.bulletPoints).toContain("Banana");
    expect(result.pageCount).toBeGreaterThanOrEqual(1);
  });

  it("extracts hyperlinks from docx test file", async () => {
    const testDocPath = path.resolve(process.cwd(), "node_modules/mammoth/test/test-data/footnote-hyperlink.docx");
    if (!fs.existsSync(testDocPath)) {
      return;
    }
    const buffer = fs.readFileSync(testDocPath);
    const result = await extractStructuredDocx(buffer);
    expect(result.embeddedLinks.some((l) => l.includes("example.com"))).toBe(true);
  });
});

