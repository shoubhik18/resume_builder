import type { Benefits } from "../schemas/canonicalJob.schema.js";

import { cleanStringArray } from "./utils/index.js";

// Benefits are listed in the posting's order; never sort them.
export function normalizeBenefits(
  benefits: Benefits,
): Benefits {
  return {
    benefits: cleanStringArray(benefits.benefits),
  };
}