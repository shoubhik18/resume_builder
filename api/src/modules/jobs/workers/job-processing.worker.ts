import { Worker } from "bullmq";

import { queueConnection } from "../queues/index.js";

import { processRawJob } from "../pipeline/services/rawJobProcessor.js";

export const jobProcessingWorker = new Worker(
  "job-processing",
  async (job) => {
    console.log("");
    console.log("========================================");
    console.log(`📨 Processing Queue Job: ${job.id}`);
    console.log("========================================");

    // Throws only for retryable failures, which BullMQ then retries.
    const outcome = await processRawJob(job.data.rawJobId);

    console.log(`✅ Queue Job ${job.id} finished: ${outcome}`);
  },
  {
    connection: queueConnection,
  },
);

jobProcessingWorker.on(
  "completed",
  (job) => {
    console.log(`🎉 Completed: ${job.id}`);
  },
);

jobProcessingWorker.on(
  "failed",
  (job, error) => {
    console.error(
      `❌ Failed: ${job?.id}`,
    );

    console.error(error);
  },
);

console.log(
  "🚀 Job Processing Worker Started",
);
