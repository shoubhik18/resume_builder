import { describe, expect, it } from "vitest";
import { normalizeExperienceContent } from "./experience-content";

describe("normalizeExperienceContent", () => {
  it("drops description when bullets duplicate joined text", () => {
    const bullets = ["Built APIs", "Led team"];
    const description = "Built APIs\nLed team";
    const result = normalizeExperienceContent(description, bullets);
    expect(result.description).toBe("");
    expect(result.bullets).toEqual(bullets);
  });

  it("never keeps wall of text when bullets exist", () => {
    const bullets = ["Item one", "Item two"];
    const description =
      "Item one Item two extra paragraph that parser put in description field with same content as bullets";
    const result = normalizeExperienceContent(description, bullets);
    expect(result.description).toBe("");
    expect(result.bullets.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps a hyphen or asterisk inside a bullet as one line", () => {
    const result = normalizeExperienceContent("", [
      "Improved front-end performance and cut A * B latency",
    ]);
    expect(result.bullets).toEqual(["Improved front-end performance and cut A * B latency"]);
  });

  it("promotes bullet-like description to bullets only", () => {
    const result = normalizeExperienceContent("• First\n• Second", []);
    expect(result.description).toBe("");
    expect(result.bullets).toEqual(["First", "Second"]);
  });
});