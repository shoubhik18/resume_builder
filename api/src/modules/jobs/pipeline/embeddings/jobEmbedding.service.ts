import { embeddingProvider } from "../../embeddings/provider.js";

import { buildJobChunks } from "./jobChunker.js";

import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";
import type { EmbeddedJobChunk } from "./jobEmbedding.types.js";

export class JobEmbeddingService {
  /** Embeds all chunks of a job in one provider call. Jobs are the indexed documents. */
  async generateEmbeddings(job: CanonicalJob): Promise<EmbeddedJobChunk[]> {
    const chunks = buildJobChunks(job);

    const vectors = await embeddingProvider.embed(
      chunks.map((chunk) => chunk.content),
      "document",
    );

    return chunks.map((chunk, index) => {
      const embedding = vectors[index];
      if (!embedding) {
        throw new Error(`Missing embedding for job chunk ${index}.`);
      }
      return { ...chunk, embedding };
    });
  }
}

export const jobEmbeddingService = new JobEmbeddingService();
