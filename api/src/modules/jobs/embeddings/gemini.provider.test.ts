import { describe, expect, it, vi } from "vitest";

import { EMBEDDING_DIMENSIONS } from "../db/schema.js";
import { EmbeddingDimensionError } from "./embedding.provider.js";
import { GeminiEmbeddingProvider } from "./gemini.provider.js";

function vector(size = EMBEDDING_DIMENSIONS): number[] {
  return Array.from({ length: size }, () => 0.01);
}

function fakeFetch(batches: number[][][]) {
  const remaining = [...batches];
  return vi.fn(async (_url: string, init?: RequestInit) => {
    const values = remaining.shift() ?? [];
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ embeddings: values.map((item) => ({ values: item })) }),
      body: init?.body,
    };
  });
}

function requestBody(fetchImpl: ReturnType<typeof fakeFetch>, call: number) {
  const init = fetchImpl.mock.calls[call]?.[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body));
}

describe("GeminiEmbeddingProvider", () => {
  it("sends retrieval task types and asks for 768 dimensions", async () => {
    const fetchImpl = fakeFetch([[vector(), vector()], [vector()]]);
    const provider = new GeminiEmbeddingProvider("gemini-embedding-001", "test-key", fetchImpl as unknown as typeof fetch);

    const documents = await provider.embed(["a", "b"], "document");
    await provider.embed(["c"], "query");

    expect(documents).toHaveLength(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const first = requestBody(fetchImpl, 0);
    expect(first.requests[0].taskType).toBe("RETRIEVAL_DOCUMENT");
    expect(first.requests[0].outputDimensionality).toBe(EMBEDDING_DIMENSIONS);
    expect(first.requests.map((item: { content: { parts: { text: string }[] } }) => item.content.parts[0].text)).toEqual(["a", "b"]);

    const second = requestBody(fetchImpl, 1);
    expect(second.requests[0].taskType).toBe("RETRIEVAL_QUERY");
    expect(second.requests[0].content.parts[0].text).toBe("c");
  });

  it("rejects vectors whose size differs from the database column", async () => {
    const fetchImpl = fakeFetch([[vector(1024)]]);
    const provider = new GeminiEmbeddingProvider("gemini-embedding-001", "test-key", fetchImpl as unknown as typeof fetch);
    await expect(provider.embed(["a"], "document")).rejects.toBeInstanceOf(EmbeddingDimensionError);
  });

  it("rejects a response with a different number of vectors", async () => {
    const fetchImpl = fakeFetch([[vector()]]);
    const provider = new GeminiEmbeddingProvider("gemini-embedding-001", "test-key", fetchImpl as unknown as typeof fetch);
    await expect(provider.embed(["a", "b"], "document")).rejects.toThrow("2 inputs");
  });

  it("does not call Gemini for an empty list", async () => {
    const fetchImpl = fakeFetch([]);
    const provider = new GeminiEmbeddingProvider("gemini-embedding-001", "test-key", fetchImpl as unknown as typeof fetch);
    expect(await provider.embed([], "query")).toEqual([]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses to call Gemini when the API key is missing", async () => {
    const fetchImpl = fakeFetch([]);
    const provider = new GeminiEmbeddingProvider("gemini-embedding-001", "", fetchImpl as unknown as typeof fetch);
    await expect(provider.embed(["a"], "query")).rejects.toThrow("GEMINI_EMBEDDING_NOT_CONFIGURED");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
