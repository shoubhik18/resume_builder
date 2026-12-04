import { env } from "@/config/env";

import { EMBEDDING_DIMENSIONS } from "../db/schema.js";
import { assertDimensions, type EmbeddingKind, type EmbeddingProvider } from "./embedding.provider.js";

export const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";

const BATCH_SIZE = 64;

type EmbedResponse = { embeddings?: Array<{ values?: number[] }> };

/**
 * Gemini embeddings at the same 768 dimensions the job_suggestor columns store.
 * Document and query texts use Gemini's retrieval task types.
 */
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  readonly dimensions = EMBEDDING_DIMENSIONS;

  constructor(
    readonly model: string = GEMINI_EMBEDDING_MODEL,
    private readonly apiKey: string = env.geminiApiKey,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async embed(texts: string[], kind: EmbeddingKind): Promise<number[][]> {
    if (texts.length === 0) return [];
    if (!this.apiKey) {
      throw new Error("GEMINI_EMBEDDING_NOT_CONFIGURED");
    }

    const taskType = kind === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY";
    const vectors: number[][] = [];

    for (let offset = 0; offset < texts.length; offset += BATCH_SIZE) {
      const slice = texts.slice(offset, offset + BATCH_SIZE);
      const response = await this.fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:batchEmbedContents`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": this.apiKey,
          },
          body: JSON.stringify({
            requests: slice.map((text) => ({
              model: `models/${this.model}`,
              content: { parts: [{ text }] },
              taskType,
              outputDimensionality: this.dimensions,
            })),
          }),
          signal: AbortSignal.timeout(20_000),
        },
      );

      const body = await response.text();
      if (!response.ok) {
        throw new Error(`Gemini embeddings failed (${response.status}): ${body.slice(0, 180)}`);
      }

      let parsed: EmbedResponse;
      try {
        parsed = JSON.parse(body) as EmbedResponse;
      } catch {
        throw new Error("Gemini embeddings returned a response that was not JSON.");
      }

      const batch = parsed.embeddings ?? [];
      if (batch.length !== slice.length) {
        throw new Error(`Gemini returned ${batch.length} embeddings for ${slice.length} inputs.`);
      }
      for (const item of batch) {
        if (!Array.isArray(item.values)) {
          throw new Error("Gemini embedding response was missing values.");
        }
        vectors.push(item.values);
      }
    }

    assertDimensions(this.model, this.dimensions, vectors);
    return vectors;
  }
}

export const geminiEmbeddingProvider = new GeminiEmbeddingProvider();
