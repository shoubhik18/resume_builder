import { jobRepository } from "../repositories/job.repository.js";
import { jobEmbeddingRepository } from "../embeddings/jobEmbedding.repository.js";
import { JobProcessingError } from "../errors/jobProcessing.error.js";

import { rawJobRepository } from "../../scraper/repositories/rawJob.repository.js";

import { jobService } from "./job.service.js";

export type RawJobProcessOutcome = "completed" | "skipped" | "failed";

/**
 * Processes one raw job end to end. Throws only for retryable failures, so
 * the queue retries exactly those; deterministic failures resolve "failed".
 */
export async function processRawJob(
  rawJobId: string,
): Promise<RawJobProcessOutcome> {
  const rawJob = await rawJobRepository.findById(rawJobId);

  if (!rawJob) {
    throw new Error(`RawJob ${rawJobId} not found.`);
  }

  const existingJob = await jobRepository.findByRawJobId(rawJob.id);

  // Done means the job AND its embeddings exist. Only then is it safe to skip.
  if (
    existingJob &&
    (await jobEmbeddingRepository.countByJobId(existingJob.id)) > 0
  ) {
    console.log("⏭️ Job and embeddings already exist. Skipping processing.");

    await rawJobRepository.markCompleted(rawJob.id);

    return "skipped";
  }

  await rawJobRepository.markProcessing(rawJob.id);

  try {
    if (existingJob) {
      // A job row without embeddings: repair it rather than re-parse.
      await jobService.embedExistingJob(existingJob, rawJob);
    } else {
      await jobService.process(rawJob);
    }

    await rawJobRepository.markCompleted(rawJob.id);

    return "completed";
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown error";

    await rawJobRepository.markFailed(rawJob.id, reason);

    if (JobProcessingError.isRetryable(error)) {
      console.log("🔁 Retryable error. BullMQ will retry.");

      throw error;
    }

    console.log("⛔ Non-retryable error. Marking job as failed.");

    return "failed";
  }
}
