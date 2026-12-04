import { describe, expect, it } from "vitest";
import { educationYearRange } from "./ai-assistant.tool-executor";

describe("educationYearRange", () => {
  it("reads a graduation range from the proposal explanation", () => {
    expect(educationYearRange({}, "Add graduation years (2018 - 2022) to the B.Tech degree")).toEqual({
      start: "2018-01-01",
      end: "2022-01-01",
    });
  });

  it("keeps an open end date when the range says present", () => {
    expect(educationYearRange({ details: "2019 to present" }, "")).toEqual({
      start: "2019-01-01",
      end: null,
    });
  });
});
