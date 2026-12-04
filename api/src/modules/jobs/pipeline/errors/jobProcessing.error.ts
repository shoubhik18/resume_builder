import { ZodError } from "zod";

import { EmbeddingDimensionError } from "../../embeddings/embedding.provider.js";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../../utils/pgError.js";
import { ParseError, UnsupportedPlatformError } from "./jobErrors.js";

export class JobProcessingError {
  static isRetryable(
    error: unknown,
  ): boolean {
    // Typed, deterministic failures first: the same input fails the same way,
    // so a retry can never succeed. Checked before any message heuristic.
    if (
      error instanceof ParseError ||
      error instanceof UnsupportedPlatformError ||
      error instanceof ZodError ||
      error instanceof EmbeddingDimensionError
    ) {
      return false;
    }

    // Postgres duplicate key (directly or wrapped in Drizzle's query error)
    if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
      return false;
    }

    // Below: last-resort message heuristics for untyped third-party errors.

    if (!(error instanceof Error)) {
      return true;
    }

    const message = error.message.toLowerCase();

    // Gemini rate limit
    if (
      message.includes("429") ||
      message.includes("resource_exhausted") ||
      message.includes("quota")
    ) {
      return true;
    }

    // Network
    if (
      message.includes("timeout") ||
      message.includes("network") ||
      message.includes("socket") ||
      message.includes("fetch")
    ) {
      return true;
    }

    // Validation
    if (
      message.includes("validation")
    ) {
      return false;
    }

    // Missing data
    if (
      message.includes("not found")
    ) {
      return false;
    }

    // Default
    return true;
  }
}