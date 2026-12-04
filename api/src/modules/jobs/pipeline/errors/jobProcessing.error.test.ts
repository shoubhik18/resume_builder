import { describe, expect, it } from "vitest";
import { z } from "zod";

import { jobCanonicalProviderRegistry } from "../providers/jobCanonicalProviderRegistry.js";
import { jobValidatorService } from "../services/jobValidator.service.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

import { EmbeddingDimensionError } from "../../embeddings/embedding.provider.js";
import { ParseError, UnsupportedPlatformError } from "./jobErrors.js";
import { JobProcessingError } from "./jobProcessing.error.js";

function zodError(): z.ZodError {
  const result = z.object({ title: z.string() }).safeParse({ title: 42 });

  if (result.success) throw new Error("fixture: expected a ZodError");

  return result.error;
}

describe("JobProcessingError.isRetryable", () => {
  it.each([
    ["ParseError", new ParseError("title is empty")],
    ["UnsupportedPlatformError", new UnsupportedPlatformError("Amazon Jobs")],
    ["ZodError", zodError()],
    ["Postgres unique violation", Object.assign(new Error("duplicate key"), { code: "23505" })],
    [
      "unique violation wrapped in Drizzle's query error",
      Object.assign(new Error("Failed query: insert into ..."), {
        cause: Object.assign(new Error("duplicate key"), { code: "23505" }),
      }),
    ],
    ["embedding size mismatch", new EmbeddingDimensionError("some-model", 768, 1024)],
  ])("never retries a deterministic failure: %s", (_label, error) => {
    expect(JobProcessingError.isRetryable(error)).toBe(false);
  });

  // A typed parse failure stays non-retryable even if its message happens to
  // contain a word the transient heuristics look for.
  it("checks the type before the message heuristics", () => {
    const error = new ParseError("network section missing from posting");

    expect(JobProcessingError.isRetryable(error)).toBe(false);
  });

  it.each([
    ["HTTP 429", new Error("Request failed with status 429")],
    ["Gemini quota", new Error("RESOURCE_EXHAUSTED: quota exceeded")],
    ["timeout", new Error("ETIMEDOUT: connect timeout")],
    ["socket", new Error("socket hang up")],
    ["unknown error", new Error("something unexpected")],
    ["non-Error throw", "a thrown string"],
  ])("retries a transient or unknown failure: %s", (_label, error) => {
    expect(JobProcessingError.isRetryable(error)).toBe(true);
  });
});

describe("typed errors are thrown at the source", () => {
  it("registry throws UnsupportedPlatformError for an unknown platform", () => {
    expect(() => jobCanonicalProviderRegistry.get("Amazon Jobs")).toThrow(
      UnsupportedPlatformError,
    );
  });

  it("validator throws ParseError, carrying the failing field, for a schema failure", () => {
    const invalid = { job: { title: 42 } } as unknown as CanonicalJob;

    let thrown: unknown;

    try {
      jobValidatorService.validate(invalid);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ParseError);
    expect((thrown as ParseError).issues.map((i) => i.field)).toContain("job.title");
  });

  it("validator rejects a job that does not say which provider produced it", () => {
    const noProvider = {
      metadata: { parserVersion: "1.0.0", processedAt: "2026-01-01T00:00:00.000Z" },
    } as unknown as CanonicalJob;

    let thrown: unknown;

    try {
      jobValidatorService.validate(noProvider);
    } catch (error) {
      thrown = error;
    }

    expect((thrown as ParseError).issues.map((i) => i.field)).toContain(
      "metadata.providerId",
    );
  });
});
