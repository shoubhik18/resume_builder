import { describe, it, expect } from "vitest";
import { validatePdfUpload, validateResumeUpload } from "./resumes.service";

describe("PDF Upload Validation", () => {
  it("accepts a valid PDF with %PDF- header signature at byte 0 and application/pdf MIME", () => {
    const validPdfBuffer = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj");
    const result = validatePdfUpload({
      buffer: validPdfBuffer,
      originalname: "resume.pdf",
      mimetype: "application/pdf",
      size: validPdfBuffer.length,
    });

    expect(result.valid).toBe(true);
  });

  it("rejects a text file renamed to .pdf (fails byte 0 signature check)", () => {
    const fakeBuffer = Buffer.from("This is just plain text content masquerading as a PDF file.");
    const result = validatePdfUpload({
      buffer: fakeBuffer,
      originalname: "malicious.pdf",
      mimetype: "application/pdf",
      size: fakeBuffer.length,
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.status).toBe(400);
      expect(result.error).toBe("INVALID_FILE");
      expect(result.message).toMatch(/PDF|DOCX|valid/i);
    }
  });

  it("rejects a file where %PDF- signature appears at offset 500 rather than byte 0", () => {
    const paddedBuffer = Buffer.concat([
      Buffer.alloc(500, 0x20), // 500 space characters before the signature
      Buffer.from("%PDF-1.4\ntrailer\n<<>>"),
    ]);
    const result = validatePdfUpload({
      buffer: paddedBuffer,
      originalname: "offset_signature.pdf",
      mimetype: "application/pdf",
      size: paddedBuffer.length,
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.status).toBe(400);
      expect(result.error).toBe("INVALID_FILE");
      expect(result.message).toMatch(/PDF|DOCX|valid/i);
    }
  });

  it("rejects an oversize file exceeding the 10MB limit", () => {
    // 10MB + 1 byte
    const oversizeBuffer = Buffer.alloc(10 * 1024 * 1024 + 1);
    oversizeBuffer.write("%PDF-1.5");
    const result = validatePdfUpload({
      buffer: oversizeBuffer,
      originalname: "huge.pdf",
      mimetype: "application/pdf",
      size: oversizeBuffer.length,
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.status).toBe(400);
      expect(result.error).toBe("FILE_TOO_LARGE");
      expect(result.message).toContain("10MB");
    }
  });

  it("permits application/octet-stream ONLY when %PDF- signature passes AND extension is .pdf", () => {
    const validPdfBuffer = Buffer.from("%PDF-1.6\ncontents");

    // Case A: octet-stream with .pdf extension -> allowed
    const validOctet = validatePdfUpload({
      buffer: validPdfBuffer,
      originalname: "my_cv.pdf",
      mimetype: "application/octet-stream",
      size: validPdfBuffer.length,
    });
    expect(validOctet.valid).toBe(true);

    // Case B: octet-stream with .bin extension -> rejected
    const invalidOctet = validatePdfUpload({
      buffer: validPdfBuffer,
      originalname: "my_cv.bin",
      mimetype: "application/octet-stream",
      size: validPdfBuffer.length,
    });
    expect(invalidOctet.valid).toBe(false);
    if (!invalidOctet.valid) {
      expect(invalidOctet.status).toBe(400);
      expect(invalidOctet.error).toBe("INVALID_FILE");
    }
  });

  it("accepts .pdf when %PDF- header is valid even if browser sends an unexpected MIME", () => {
    const validPdfBuffer = Buffer.from("%PDF-1.4\ncontents");
    const result = validatePdfUpload({
      buffer: validPdfBuffer,
      originalname: "file.pdf",
      mimetype: "image/png",
      size: validPdfBuffer.length,
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.kind).toBe("pdf");
    }
  });

  it("accepts a valid DOCX package (PK zip header)", () => {
    const docxHeader = Buffer.alloc(32, 0);
    docxHeader[0] = 0x50;
    docxHeader[1] = 0x4b;
    docxHeader[2] = 0x03;
    docxHeader[3] = 0x04;
    const result = validateResumeUpload({
      buffer: docxHeader,
      originalname: "resume.docx",
      mimetype: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      size: docxHeader.length,
    });
    expect(result.valid).toBe(true);
    if (result.valid) expect(result.kind).toBe("docx");
  });
});
