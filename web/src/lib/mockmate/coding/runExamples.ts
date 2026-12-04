import type { RunResult } from "./codingApi";

/**
 * Runs a solution against a problem's visible examples, so the student sees every case pass or fail
 * from one click instead of loading each example into the input by hand.
 *
 * Load on the run service is kept down on purpose:
 * - only the examples the student can already see are run (2 or 3 per problem), never hidden tests;
 * - one at a time, never in parallel;
 * - the first case that errors (a compile error, a crash, a failed request) stops the rest, which
 *   would almost always fail the same way. They are reported as skipped.
 */

export type CaseStatus = "passed" | "failed" | "error" | "skipped";

export interface CaseResult {
  /** 0-based position in the examples. */
  index: number;
  input: string;
  expected: string;
  /** Program output, or the error text for an "error" case; "" for a skipped one. */
  output: string;
  status: CaseStatus;
  /** Seconds, when the run service reported it. */
  time: number | null;
}

export interface ExampleCase {
  input: string;
  output: string;
}

/**
 * Whether the program printed the expected answer. Line endings, spaces at line ends and blank lines
 * before or after are ignored; everything else must match exactly.
 */
export function outputsMatch(actual: string, expected: string): boolean {
  const normalize = (value: string) =>
    value
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map(line => line.trimEnd())
      .join("\n")
      .trim();
  return normalize(actual) === normalize(expected);
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs the cases in order and reports each one as it finishes. */
export async function runExamples(
  examples: readonly ExampleCase[],
  run: (input: string) => Promise<RunResult>,
  onCase?: (result: CaseResult) => void,
): Promise<CaseResult[]> {
  const results: CaseResult[] = [];
  let stopped = false;

  for (const [index, example] of examples.entries()) {
    const base = { index, input: example.input, expected: example.output };
    let result: CaseResult;
    if (stopped) {
      result = { ...base, output: "", status: "skipped", time: null };
    } else {
      try {
        const data = await run(example.input);
        const time = typeof data.execution_time === "number" ? data.execution_time : null;
        if (data.error) {
          const output = `${data.error}${data.output ? `\n${data.output}` : ""}`;
          result = { ...base, output, status: "error", time };
          stopped = true;
        } else {
          const output = String(data.output ?? "");
          result = { ...base, output, status: outputsMatch(output, example.output) ? "passed" : "failed", time };
        }
      } catch (error) {
        result = { ...base, output: message(error), status: "error", time: null };
        stopped = true;
      }
    }
    results.push(result);
    onCase?.(result);
  }

  return results;
}
