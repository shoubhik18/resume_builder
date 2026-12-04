import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import { extractStructuredPdf } from "./pdf-structure-extractor";

describe("PdfStructureExtractor", () => {
  const testDir = fs.existsSync(path.resolve(__dirname, "../../test-resumes"))
    ? path.resolve(__dirname, "../../test-resumes")
    : path.resolve(process.cwd(), "backend/test-resumes");

  it("should extract structured lines and bullet points from Aman_Resume.pdf", async () => {
    const filePath = path.join(testDir, "Aman_Resume.pdf");
    if (!fs.existsSync(filePath)) return;

    const buffer = fs.readFileSync(filePath);
    const result = await extractStructuredPdf(buffer);

    expect(result.pageCount).toBeGreaterThanOrEqual(1);
    expect(result.extractorUsed).toBe("pdfjs_structured");
    expect(result.headings.length).toBeGreaterThan(0);
    expect(result.bulletPoints.length).toBeGreaterThan(0);

    // Bullet points should start with standard bullet marker
    expect(result.bulletPoints.every((b) => b.startsWith("• "))).toBe(true);

    // Verify wrapped bullet was joined properly
    const joinedBullet = result.bulletPoints.find((b) => b.includes("microservices architecture, owning backend design"));
    expect(joinedBullet).toBeDefined();
    // It should contain the wrapped line continuation "across 4 services."
    expect(joinedBullet).toContain("across 4 services.");
  });

  it("should cleanly format Kathiravan_Resume.pdf without word tab artifacts", async () => {
    const filePath = path.join(testDir, "Kathiravan_Resume.pdf");
    if (!fs.existsSync(filePath)) return;

    const buffer = fs.readFileSync(filePath);
    const result = await extractStructuredPdf(buffer);

    expect(result.pageCount).toBeGreaterThanOrEqual(1);
    expect(result.formattedText).not.toContain("\t");
    expect(result.formattedText).toContain("KATHIRAVAN ARUMUGAM");
  });

  it("should extract structured content across all test resumes without crashing", async () => {
    const files = [
      "Ashutosh_Resume.pdf",
      "BhargavTeja_Resume.pdf",
      "CDeepthi_Resume.pdf",
      "aseem-devops.pdf",
      "Nagnath_Resume.pdf",
      "Rajkumar_Malyala_Resume.pdf",
    ];

    for (const f of files) {
      const p = path.join(testDir, f);
      if (!fs.existsSync(p)) continue;
      const buf = fs.readFileSync(p);
      const res = await extractStructuredPdf(buf);
      expect(res.pageCount).toBeGreaterThanOrEqual(1);
      expect(res.formattedText.length).toBeGreaterThan(100);
      expect(res.extractorUsed).toBe("pdfjs_structured");
    }
  });
});
