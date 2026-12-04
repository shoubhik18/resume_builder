import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "http";

import { app } from "@/app";
import { resumesService } from "@/modules/resumes/resumes.service";
import { isValidImageMagicBytes } from "@/modules/auth/auth.service";

describe("Phase 2: Production Ops & Probes", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://localhost:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it("GET /health returns 200 with status ok and uptime", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; uptime: number };
    expect(body.status).toBe("ok");
    expect(typeof body.uptime).toBe("number");
  });

  it("GET /ready returns 200 when database probe succeeds", async () => {
    const res = await fetch(`${baseUrl}/ready`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; database: string };
    expect(body.status).toBe("ready");
    expect(body.database).toBe("connected");
  });

  it("enforces strict %PDF- magic bytes strictly at offset 0", () => {
    const validPdf = Buffer.from("%PDF-1.4 sample content");
    expect(resumesService.isValidPdfHeader(validPdf)).toBe(true);

    const prefixFake = Buffer.from("PADDING_%PDF-1.4 sample");
    expect(resumesService.isValidPdfHeader(prefixFake)).toBe(false);

    const empty = Buffer.alloc(0);
    expect(resumesService.isValidPdfHeader(empty)).toBe(false);
  });

  it("enforces image magic bytes for avatar uploads", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(isValidImageMagicBytes(jpeg)).toBe(true);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(isValidImageMagicBytes(png)).toBe(true);

    const gif = Buffer.from("GIF89a\x01\x00\x01\x00\x80\x00\x00", "binary");
    expect(isValidImageMagicBytes(gif)).toBe(true);

    const fakeJpg = Buffer.from("NOT_AN_IMAGE_FILE_BUFFER_12345");
    expect(isValidImageMagicBytes(fakeJpg)).toBe(false);
  });
});
