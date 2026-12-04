import { describe, it, expect } from "vitest";

import { parseJsonFromLlmContent } from "./linkedin-llm-chat";

describe("parseJsonFromLlmContent", () => {
  it("parses JSON wrapped in markdown fences", () => {
    const raw = '```json\n{"criteriaScores":{}}\n```';
    const parsed = parseJsonFromLlmContent<{ criteriaScores: Record<string, unknown> }>(raw);
    expect(parsed?.criteriaScores).toEqual({});
  });

  it("returns null on invalid JSON", () => {
    expect(parseJsonFromLlmContent("not json")).toBeNull();
  });
});