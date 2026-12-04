import { describe, expect, it } from "vitest";
import PDFDocument from "pdfkit";
import { PDFParse } from "pdf-parse";
import { validateResumeDocument } from "@/services/resume/resume-validator";
import { isSelectableTextAbsent } from "./selectable-text";

function pdfBuffer(write?: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    write?.(doc);
    doc.end();
  });
}

async function extract(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  await parser.destroy().catch(() => undefined);
  return (result.text || "").trim();
}

describe("selectable text detection", () => {
  it("rejects only absent or effectively empty text", () => {
    expect(isSelectableTextAbsent("")).toBe(true);
    expect(isSelectableTextAbsent("   \n\t")).toBe(true);
    expect(isSelectableTextAbsent("... ---")).toBe(true);
    expect(isSelectableTextAbsent("-- 1 of 1 --")).toBe(true);
    expect(isSelectableTextAbsent("Jane Doe\nSoftware Engineer\nBuilt APIs")).toBe(false);
  });

  it("keeps resume-content validation separate from the scanned-text check", () => {
    const invoice = [
      "Tax invoice number INV-100",
      "Bill to Northwind Traders",
      "Amount due 400.00",
      "Payment terms net 30",
      "Unit price 20 and line total 400",
    ].join("\n");
    expect(isSelectableTextAbsent(invoice)).toBe(false);
    const validation = validateResumeDocument(invoice);
    expect(validation.isResume).toBe(false);
    expect(validation.detectedDocType).not.toBe("empty");
  });

  it("extracts a text-layer PDF and treats a blank PDF as having no selectable text", async () => {
    const textPdf = await pdfBuffer((doc) => {
      doc.fontSize(12).text("Jane Candidate");
      doc.text("Software Engineer with experience building APIs and tests.");
      doc.text("Education: B.Tech Computer Science, 2020");
    });
    const text = await extract(textPdf);
    expect(text).toContain("Jane Candidate");
    expect(isSelectableTextAbsent(text)).toBe(false);

    const blankPdf = await pdfBuffer();
    const blankText = await extract(blankPdf);
    expect(isSelectableTextAbsent(blankText)).toBe(true);
  });
});
