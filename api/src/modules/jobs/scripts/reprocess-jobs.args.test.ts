import { describe, expect, it } from "vitest";

import { parseReprocessArgs } from "./reprocess-jobs.args.js";

describe("parseReprocessArgs", () => {
  it("selects by parser version and is a dry run by default", () => {
    expect(parseReprocessArgs(["--parser-version", "1.0.0"])).toEqual({
      filter: { parserVersion: "1.0.0" },
      limit: undefined,
      apply: false,
    });
  });

  it("selects one job by raw job id, with --flag=value syntax", () => {
    expect(parseReprocessArgs(["--raw-job-id=abc123", "--apply"])).toEqual({
      filter: { rawJobId: "abc123" },
      limit: undefined,
      apply: true,
    });
  });

  it("reads a limit", () => {
    expect(parseReprocessArgs(["--parser-version=1.0.0", "--limit", "50"]).limit).toBe(50);
  });

  it.each([
    [[], "--parser-version or --raw-job-id"],
    [["--parser-version", "1.0.0", "--raw-job-id", "x"], "not both"],
    [["--parser-version"], "--parser-version needs a value"],
    [["--parser-version", "1.0.0", "--limit", "0"], "--limit"],
    [["--parser-version", "1.0.0", "--limit", "ten"], "--limit"],
    [["--parser-version", "1.0.0", "--aply"], "Unknown option --aply"],
  ])("rejects %j", (argv, message) => {
    expect(() => parseReprocessArgs(argv)).toThrow(message);
  });
});
