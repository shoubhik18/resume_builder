import type { Responsibilities } from "../schemas/canonicalJob.schema.js";

import { cleanStringArray } from "./utils/index.js";

// Responsibilities are prose in posting order; never sort them.
export function normalizeResponsibilities(
  responsibilities: Responsibilities,
): Responsibilities {
  return {
    primary: cleanStringArray(responsibilities.primary),

    secondary: cleanStringArray(responsibilities.secondary),

    leadership: cleanStringArray(responsibilities.leadership),

    communication: cleanStringArray(responsibilities.communication),

    other: cleanStringArray(responsibilities.other),
  };
}