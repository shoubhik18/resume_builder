import type { Metadata } from "../schemas/canonicalJob.schema.js";

import {
  cleanStringArray,
  normalizeString,
} from "./utils/index.js";

export function normalizeMetadata(
  metadata: Metadata,
): Metadata {
  return {
    providerId: normalizeString(metadata.providerId),

    parserVersion: normalizeString(
      metadata.parserVersion,
    ),

    processedAt: normalizeString(
      metadata.processedAt,
    ),

    warnings: cleanStringArray(metadata.warnings),
  };
}