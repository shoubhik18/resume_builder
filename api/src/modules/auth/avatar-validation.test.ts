import { describe, it, expect } from "vitest";
import { isValidImageMagicBytes } from "./auth.service";

describe("Avatar Magic Bytes Validation", () => {
  it("accepts valid JPEG magic bytes (FF D8 FF)", () => {
    const jpegBuffer = Buffer.alloc(32);
    jpegBuffer[0] = 0xff;
    jpegBuffer[1] = 0xd8;
    jpegBuffer[2] = 0xff;
    jpegBuffer[3] = 0xe0;

    expect(isValidImageMagicBytes(jpegBuffer)).toBe(true);
  });

  it("accepts valid PNG magic bytes (89 50 4E 47)", () => {
    const pngBuffer = Buffer.alloc(32);
    pngBuffer[0] = 0x89;
    pngBuffer[1] = 0x50; // P
    pngBuffer[2] = 0x4e; // N
    pngBuffer[3] = 0x47; // G

    expect(isValidImageMagicBytes(pngBuffer)).toBe(true);
  });

  it("accepts valid WebP magic bytes (RIFF....WEBP)", () => {
    const webpBuffer = Buffer.alloc(32);
    webpBuffer.write("RIFF", 0, "ascii");
    webpBuffer.writeUInt32LE(24, 4); // file size
    webpBuffer.write("WEBP", 8, "ascii");

    expect(isValidImageMagicBytes(webpBuffer)).toBe(true);
  });

  it("accepts valid GIF magic bytes (GIF87a / GIF89a)", () => {
    const gifBuffer = Buffer.alloc(32);
    gifBuffer.write("GIF89a", 0, "ascii");

    expect(isValidImageMagicBytes(gifBuffer)).toBe(true);
  });

  it("rejects text file masquerading with an image extension", () => {
    const textBuffer = Buffer.from("This is plain text pretending to be an avatar.png");

    expect(isValidImageMagicBytes(textBuffer)).toBe(false);
  });

  it("rejects short or empty buffers", () => {
    expect(isValidImageMagicBytes(Buffer.alloc(0))).toBe(false);
    expect(isValidImageMagicBytes(Buffer.alloc(4))).toBe(false);
    expect(isValidImageMagicBytes(null as any)).toBe(false);
  });
});
