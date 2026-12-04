import { describe, expect, it } from "vitest";
import { A4_HEIGHT_PX, pageCountFromHeight } from "./page-layout";

describe("pageCountFromHeight", () => {
  it("returns 1 for empty or short content", () => {
    expect(pageCountFromHeight(0)).toBe(1);
    expect(pageCountFromHeight(100)).toBe(1);
    expect(pageCountFromHeight(A4_HEIGHT_PX)).toBe(1);
  });

  it("returns 2+ when content exceeds one A4 page", () => {
    expect(pageCountFromHeight(A4_HEIGHT_PX + 1)).toBe(2);
    expect(pageCountFromHeight(A4_HEIGHT_PX * 2)).toBe(2);
    expect(pageCountFromHeight(A4_HEIGHT_PX * 2 + 10)).toBe(3);
  });
});
