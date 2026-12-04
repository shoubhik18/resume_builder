/**
 * Deterministic job-processing failures. Retrying cannot fix them: the same
 * input produces the same failure, so they must never be retried.
 */

export interface ParseIssue {
  code: string;
  field: string;
  message: string;
}

/** The raw job could not be turned into a trustworthy canonical job. */
export class ParseError extends Error {
  override readonly name = "ParseError";

  constructor(
    message: string,
    readonly issues: readonly ParseIssue[] = [],
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

/** No canonical provider is registered for the raw job's platform. */
export class UnsupportedPlatformError extends Error {
  override readonly name = "UnsupportedPlatformError";

  constructor(readonly platform: string) {
    super(`No canonical provider found for platform: ${platform}`);
  }
}
