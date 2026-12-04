import type { EmbeddingProvider } from "./embedding.provider.js";
import { geminiEmbeddingProvider } from "./gemini.provider.js";

/**
 * Resume and job embeddings. Vectors are 768 numbers, matching the
 * job_suggestor columns. A different size needs a migration and a re-embed.
 */
export const embeddingProvider: EmbeddingProvider = geminiEmbeddingProvider;
