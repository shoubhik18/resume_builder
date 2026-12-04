import { describe, expect, it } from "vitest";

import { mergeSection } from "./merge-section";

describe("mergeSection", () => {
  it("keeps JSON when table is empty", () => {
    expect(mergeSection({ items: [1], updatedAt: 0 }, { items: [], updatedAt: 100 })).toEqual([1]);
  });

  it("keeps table when JSON is empty", () => {
    expect(mergeSection({ items: [], updatedAt: 0 }, { items: [2], updatedAt: 1 })).toEqual([2]);
  });

  it("picks newer side when both have items", () => {
    expect(mergeSection({ items: ["a"], updatedAt: 5 }, { items: ["b"], updatedAt: 10 })).toEqual(["b"]);
    expect(mergeSection({ items: ["a"], updatedAt: 20 }, { items: ["b"], updatedAt: 10 })).toEqual(["a"]);
  });
});