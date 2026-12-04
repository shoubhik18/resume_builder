import type { CanonicalResume } from "../resumes/schemas/canonicalResume.schema.js";

import { formatResume } from "./formatter/resumeFormatter.js";
import { embeddingProvider } from "./provider.js";

import type { ResumeChunk } from "./types.js";

export class EmbeddingService {
  /** Model id of the active provider; stored with resume embeddings. */
  get model(): string {
    return embeddingProvider.model;
  }

  public format(resume: CanonicalResume): ResumeChunk[] {
    return formatResume(resume);
  }

  /** Resume chunks are the queries matched against job documents. */
  public async generateEmbeddings(chunks: ResumeChunk[]): Promise<number[][]> {
    return embeddingProvider.embed(
      chunks.map((chunk) => chunk.chunkContent),
      "query",
    );
  }
}

export const embeddingService = new EmbeddingService();
