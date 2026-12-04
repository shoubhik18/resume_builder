import type { Compensation } from "../schemas/canonicalJob.schema.js";

import { normalizeString } from "./utils/index.js";

export function normalizeCompensation(
  compensation: Compensation,
): Compensation {
  // Unknown stays unknown: a blank currency is "not stated", not "".
  const currency = normalizeString(compensation.currency);

  return {
    currency: currency || undefined,

    minimumSalary:
      compensation.minimumSalary ?? undefined,

    maximumSalary:
      compensation.maximumSalary ?? undefined,

    salaryPeriod:
      compensation.salaryPeriod,

    bonus: Boolean(
      compensation.bonus,
    ),

    equity: Boolean(
      compensation.equity,
    ),
  };
}