import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password";

describe("password utilities", () => {
  it("hashes password with salt rounds and verifies correctly", async () => {
    const raw = "SuperSecret123!";
    const hashed = await hashPassword(raw);

    expect(hashed).toBeDefined();
    expect(hashed).not.toBe(raw);
    expect(hashed.startsWith("$2")).toBe(true);

    const matches = await verifyPassword(raw, hashed);
    expect(matches).toBe(true);
  }, 15000);

  it("rejects incorrect password during verification", async () => {
    const raw = "CorrectPassword456!";
    const hashed = await hashPassword(raw);

    const matches = await verifyPassword("WrongPassword!", hashed);
    expect(matches).toBe(false);
  }, 15000);
});
