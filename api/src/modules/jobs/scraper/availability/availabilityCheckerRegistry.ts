import { PLATFORMS } from "../../shared/platforms.js";
import { googleAvailabilityChecker } from "../providers/google/google.availability.js";

import type { JobAvailabilityChecker } from "./checkAvailability.js";

/** One checker per platform, keyed by the exact raw_jobs.platform value. */
const CHECKERS = new Map<string, JobAvailabilityChecker>([
  [PLATFORMS.GOOGLE_CAREERS, googleAvailabilityChecker],
]);

export function getAvailabilityChecker(platform: string): JobAvailabilityChecker | undefined {
  return CHECKERS.get(platform);
}
