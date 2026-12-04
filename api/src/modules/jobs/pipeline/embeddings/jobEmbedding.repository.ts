import { count, eq } from "drizzle-orm";

import { db } from "../../db/client.js";
import { jobEmbeddings } from "../../db/schema.js";

import type { EmbeddedJobChunk } from "./jobEmbedding.types.js";

/** Maps embedded chunks to job_embeddings rows for one job. */
export function toJobEmbeddingRows(
  jobId: string,
  chunks: readonly EmbeddedJobChunk[],
) {
  return chunks.map((chunk) => ({
    jobId,
    chunkType: chunk.chunkType,
    chunkIndex: chunk.chunkIndex,
    chunkContent: chunk.content,
    embedding: chunk.embedding,
    metadata: null,
  }));
}

class JobEmbeddingRepository {
  async countByJobId(jobId: string): Promise<number> {
    const [row] = await db
      .select({ value: count() })
      .from(jobEmbeddings)
      .where(eq(jobEmbeddings.jobId, jobId));

    return row?.value ?? 0;
  }

  async replaceEmbeddings(
    jobId: string,
    chunks: EmbeddedJobChunk[],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      await tx.delete(jobEmbeddings).where(eq(jobEmbeddings.jobId, jobId));

      const rows = toJobEmbeddingRows(jobId, chunks);

      if (rows.length > 0) {
        await tx.insert(jobEmbeddings).values(rows);
      }

      console.log(`Saved ${chunks.length} embeddings for job ${jobId}`);
    });
  }
}

export const jobEmbeddingRepository = new JobEmbeddingRepository();
