import { beforeEach, describe, expect, it, vi } from "vitest";

const limit = vi.fn();
const orderBy = vi.fn(() => ({ limit }));
const where = vi.fn(() => ({ orderBy }));
const from = vi.fn(() => ({ where }));
const select = vi.fn(() => ({ from }));

vi.mock("@/db", () => ({ db: { select } }));

describe("getAllProfiles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    limit.mockResolvedValue([]);
  });

  it("does not query without userId", async () => {
    const { getAllProfiles } = await import("./profile.service.js");
    await expect(getAllProfiles("")).rejects.toThrow(/userId is required/);
    expect(select).not.toHaveBeenCalled();
  });

  it("scopes list to the authenticated user", async () => {
    const { getAllProfiles } = await import("./profile.service.js");
    await getAllProfiles("user-abc");
    expect(select).toHaveBeenCalled();
    expect(from).toHaveBeenCalled();
    expect(where).toHaveBeenCalled();
    expect(limit).toHaveBeenCalledWith(50);
  });
});