import type { Job, RawJob } from "../../db/schema.js";
import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "../embeddings/jobEmbedding.types.js";

import { UnsupportedPlatformError } from "../errors/jobErrors.js";

import { normalizeJob } from "../normalizers/normalizeJob.js";

import { jobEmbeddingRepository } from "../embeddings/jobEmbedding.repository.js";
import { jobEmbeddingService } from "../embeddings/jobEmbedding.service.js";

import { jobRepository } from "../repositories/job.repository.js";
import { jobCanonicalProviderRegistry } from "../providers/jobCanonicalProviderRegistry.js";

import { jobValidatorService } from "./jobValidator.service.js";

class JobService {
  /**
   * map → normalize → validate → embed, with no writes. Throws ParseError /
   * UnsupportedPlatformError when the posting cannot become a valid job.
   */
  async prepare(
    rawJob: RawJob,
  ): Promise<{ canonicalJob: CanonicalJob; embeddings: EmbeddedJobChunk[] }> {
    if (!rawJob.platform) {
      throw new UnsupportedPlatformError("(none)");
    }

    const provider = jobCanonicalProviderRegistry.get(rawJob.platform);
    const canonicalJob = jobValidatorService.validate(
      normalizeJob(await provider.map(rawJob)),
    );
    const embeddings = await jobEmbeddingService.generateEmbeddings(canonicalJob);

    return { canonicalJob, embeddings };
  }

  async process(rawJob: RawJob): Promise<Job> {
    console.log("\n========================================");
    console.log("🚀 Starting Job Processing Pipeline");
    console.log("========================================");

    console.log("\n📄 Step 1: Raw Job");
    console.log({
      id: rawJob.id,
      title: rawJob.jobTitle,
      company: rawJob.companyName,
      url: rawJob.jobUrl,
    });

    console.log("\n🔍 Step 2: Checking Existing Canonical Job...");

    console.log("\n🔄 Step 3: Mapping Raw Job → Canonical Job...");

    if (!rawJob.platform) {
      throw new Error(`RawJob ${rawJob.id} does not have a platform`);
    }

    const provider = jobCanonicalProviderRegistry.get(rawJob.platform);

    const canonicalJob = await provider.map(rawJob);

    console.log("✅ Canonical mapping completed");

    console.dir(canonicalJob, {
      depth: null,
    });

    console.log("\n🧹 Step 4: Normalizing...");
    const normalizedJob = normalizeJob(canonicalJob);
    console.log("✅ Normalization completed");
    console.dir(normalizedJob, { depth: null });

    console.log("\n✔️ Step 5: Validating...");
    const validatedJob = jobValidatorService.validate(normalizedJob);
    console.log("✅ Validation completed");

    // Embeddings are generated BEFORE anything is written. The slow external
    // calls stay outside the transaction, and a failure here leaves no trace,
    // so a retry starts clean.
    console.log("\n📝 Step 6: Generating Embeddings...");
    const embeddings =
      await jobEmbeddingService.generateEmbeddings(validatedJob);

    console.log(`✅ Generated ${embeddings.length} embedding chunk(s)`);

    embeddings.forEach((chunk, index) => {
      console.log(`\nChunk ${index}`);
      console.log("-------------------------");
      console.log("Type:", chunk.chunkType);
      console.log("Content:");
      console.log(chunk.content);
      console.log("Embedding Dimension:", chunk.embedding.length);
    });

    console.log("\n💾 Step 7: Saving Canonical Job + Embeddings (one transaction)...");

    const savedJob = await jobRepository.createWithEmbeddings(
      rawJob.id,
      validatedJob,
      embeddings,
    );

    console.log("✅ Canonical Job and embeddings saved");

    console.log("\n🎉 Job Processing Completed Successfully");
    console.log("========================================\n");

    return savedJob;
  }

  /**
   * Repair path for a job row saved without embeddings (left behind by the
   * old non-atomic pipeline): embeds the stored canonical data.
   */
  async embedExistingJob(job: Job, rawJob: RawJob): Promise<void> {
    const stored = job.canonicalData as CanonicalJob;

    // Legacy rows predate metadata.providerId: backfill it from the raw
    // job's platform. A row with neither still fails validation (ParseError).
    const canonicalJob = jobValidatorService.validate({
      ...stored,
      metadata: {
        ...stored.metadata,
        providerId: stored.metadata?.providerId ?? rawJob.platform ?? "",
      },
    });

    const embeddings =
      await jobEmbeddingService.generateEmbeddings(canonicalJob);

    await jobEmbeddingRepository.replaceEmbeddings(job.id, embeddings);

    console.log(`✅ Repaired job ${job.id}: saved ${embeddings.length} embedding chunk(s)`);
  }
}

export const jobService = new JobService();
