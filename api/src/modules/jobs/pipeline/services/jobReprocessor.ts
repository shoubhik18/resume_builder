import { ZodError } from "zod";

import { ParseError, UnsupportedPlatformError } from "../errors/jobErrors.js";
import { jobRepository } from "../repositories/job.repository.js";

import { rawJobRepository } from "../../scraper/repositories/rawJob.repository.js";

import { jobService } from "./job.service.js";

export type ReprocessResult =
  | { outcome: "reprocessed" }
  | { outcome: "rejected"; reason: string };

/**
 * Re-parses an existing job from its raw job with the current parser and
 * overwrites it in place (same job id), together with its embeddings.
 *
 * - The posting no longer parses (ParseError etc.): the job is left exactly
 *   as it was and "rejected" is returned, for a human to review.
 * - Anything else (embedding API down, DB error): throws, job untouched, so
 *   a batch run stops instead of failing every remaining job.
 */
export async function reprocessJob(jobId: string): Promise<ReprocessResult> {
  const job = await jobRepository.findById(jobId);

  if (!job) {
    throw new Error(`Job ${jobId} not found`);
  }

  if (!job.rawJob) {
    return { outcome: "rejected", reason: `Job ${jobId} has no raw job` };
  }

  let prepared: Awaited<ReturnType<typeof jobService.prepare>>;

  try {
    prepared = await jobService.prepare(job.rawJob);
  } catch (error) {
    if (
      error instanceof ParseError ||
      error instanceof UnsupportedPlatformError ||
      error instanceof ZodError
    ) {
      return { outcome: "rejected", reason: error.message };
    }

    throw error;
  }

  await jobRepository.replaceCanonicalWithEmbeddings(
    job.id,
    prepared.canonicalJob,
    prepared.embeddings,
  );

  // Also releases a raw job left stuck in PROCESSING.
  await rawJobRepository.markCompleted(job.rawJob.id);

  return { outcome: "reprocessed" };
}
