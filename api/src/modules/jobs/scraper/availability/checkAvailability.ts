/**
 * Platform-agnostic expiry detection. Each connector supplies a
 * JobAvailabilityChecker that knows how its site shows a taken-down posting;
 * this module runs stored jobs through them.
 *
 * A checker must answer "expired" only on a positive signal from the site
 * ("job not found", HTTP 404/410). Rate limits, errors and unrecognized
 * pages are "unknown", and unknown jobs are never deleted.
 */

export type JobAvailability = "open" | "expired" | "unknown";

export interface JobAvailabilityChecker {
  check(job: { jobUrl: string; platformJobId?: string | null }): Promise<JobAvailability>;
}

export interface AvailabilityCandidate {
  id: string;
  platform: string | null;
  jobUrl: string;
  platformJobId?: string | null;
}

export interface AvailabilityResult<T> {
  open: T[];
  expired: T[];
  unknown: T[];
  /** Jobs whose platform has no checker yet. */
  unsupported: T[];
}

export async function checkAvailability<T extends AvailabilityCandidate>(
  jobs: readonly T[],
  checkerFor: (platform: string) => JobAvailabilityChecker | undefined,
  { concurrency = 4 }: { concurrency?: number } = {},
): Promise<AvailabilityResult<T>> {
  const result: AvailabilityResult<T> = { open: [], expired: [], unknown: [], unsupported: [] };
  const verdicts = new Array<JobAvailability | "unsupported">(jobs.length);

  let next = 0;

  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      const job = jobs[index]!;
      const checker = job.platform ? checkerFor(job.platform) : undefined;

      if (!checker) {
        verdicts[index] = "unsupported";
        continue;
      }

      try {
        verdicts[index] = await checker.check(job);
      } catch {
        verdicts[index] = "unknown";
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));

  // Report in input order, whatever order the checks finished in.
  jobs.forEach((job, index) => result[verdicts[index]!].push(job));

  return result;
}
