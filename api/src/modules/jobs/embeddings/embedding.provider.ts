/**
 * What the text is used for. Retrieval models embed the two sides of a search
 * differently: jobs are the indexed "documents", resume chunks are the
 * "queries" run against them.
 */
export type EmbeddingKind = "document" | "query";

/**
 * The embedding model behind resume and job embeddings. Gemini returns
 * 768-number vectors. A different size needs a migration and a re-embed.
 */
export interface EmbeddingProvider {
  /** Provider id, e.g. "gemini". */
  readonly name: string;
  /** Model id, stored next to resume embeddings to detect model changes. */
  readonly model: string;
  /** Size of every vector this provider returns. */
  readonly dimensions: number;

  /** Embeds every text in one call; result order matches input order. */
  embed(texts: string[], kind: EmbeddingKind): Promise<number[][]>;
}

/** A provider returned vectors of a size the database cannot store. */
export class EmbeddingDimensionError extends Error {
  constructor(model: string, expected: number, received: number) {
    super(
      `Embedding model ${model} returned ${received}-dimension vectors; the database stores ${expected}. ` +
        "Use a model with that size, or add a migration that changes the vector columns and re-embed.",
    );
    this.name = "EmbeddingDimensionError";
  }
}

export function assertDimensions(model: string, expected: number, vectors: number[][]): void {
  for (const vector of vectors) {
    if (vector.length !== expected) {
      throw new EmbeddingDimensionError(model, expected, vector.length);
    }
  }
}
