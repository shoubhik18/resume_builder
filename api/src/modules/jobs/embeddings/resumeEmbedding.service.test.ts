import { beforeEach, describe, expect, it, vi } from "vitest";

const RESUME_ID = "11111111-1111-4111-8111-111111111111";

const state = vi.hoisted(() => ({
  snapshot: null as unknown,
  stored: [] as Array<{ contentHash: string; model: string }>,
  deleted: 0,
  model: "gemini-embedding-001",
  active: 0,
  maxActive: 0,
}));

const embeddingApi = vi.hoisted(() => ({
  generateEmbeddings: vi.fn(),
  replaceEmbeddings: vi.fn(),
}));

vi.mock("@/db", () => ({ db: {}, sqlClient: {} }));

vi.mock("@/services/resume/resume-snapshot", () => ({
  getResumeSnapshot: async () => state.snapshot,
}));

vi.mock("../db/client.js", () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => state.stored.slice(0, 1) }) }),
    }),
    delete: () => ({
      where: async () => {
        state.deleted += 1;
        state.stored = [];
      },
    }),
  },
}));

vi.mock("./embedding.service.js", async () => {
  const { formatResume } = await import("./formatter/resumeFormatter.js");
  return {
    embeddingService: {
      get model() {
        return state.model;
      },
      format: formatResume,
      generateEmbeddings: embeddingApi.generateEmbeddings,
    },
  };
});

vi.mock("./embedding.repository.js", () => ({
  embeddingRepository: { replaceEmbeddings: embeddingApi.replaceEmbeddings },
}));

const { ensureResumeEmbeddings, refreshResumeEmbedding } = await import("./resumeEmbedding.service.js");

function snapshotWith(summary: string, deletedAt: Date | null = null) {
  return {
    resume: { id: RESUME_ID, name: "R", targetRole: null, professionalSummary: summary, updatedAt: null, deletedAt },
    personal: null,
    experiences: [],
    education: [],
    skills: [{ name: "TypeScript", category: "languages", displayOrder: 0 }],
    projects: [],
    certifications: [],
    achievements: [],
  };
}

beforeEach(() => {
  state.snapshot = snapshotWith("Backend developer");
  state.stored = [];
  state.deleted = 0;
  state.model = "gemini-embedding-001";
  state.active = 0;
  state.maxActive = 0;
  embeddingApi.generateEmbeddings.mockReset();
  embeddingApi.generateEmbeddings.mockImplementation(async (chunks: unknown[]) => {
    state.active += 1;
    state.maxActive = Math.max(state.maxActive, state.active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    state.active -= 1;
    return chunks.map(() => [0.1, 0.2]);
  });
  embeddingApi.replaceEmbeddings.mockReset();
  embeddingApi.replaceEmbeddings.mockImplementation(
    async (_id: string, _chunks: unknown[], _vectors: unknown[], source: { model: string; contentHash: string }) => {
      state.stored = [source];
    },
  );
});

describe("ensureResumeEmbeddings", () => {
  it("embeds every section and stores the model and content hash", async () => {
    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("updated");

    const [id, chunks, vectors, source] = embeddingApi.replaceEmbeddings.mock.calls[0] ?? [];
    expect(id).toBe(RESUME_ID);
    expect((chunks as Array<{ chunkType: string }>).map((c) => c.chunkType)).toEqual(["SUMMARY", "SKILLS"]);
    expect(vectors).toHaveLength(2);
    expect(source).toEqual({ model: "gemini-embedding-001", contentHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
  });

  it("skips the model call when the content and model are unchanged", async () => {
    await ensureResumeEmbeddings(RESUME_ID);
    embeddingApi.generateEmbeddings.mockClear();

    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("skipped");
    expect(embeddingApi.generateEmbeddings).not.toHaveBeenCalled();
  });

  it("re-embeds when the resume text or the model changes", async () => {
    await ensureResumeEmbeddings(RESUME_ID);

    state.snapshot = snapshotWith("Backend developer who also does DevOps");
    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("updated");

    state.model = "another-768-model";
    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("updated");
    expect(embeddingApi.generateEmbeddings).toHaveBeenCalledTimes(3);
  });

  it("reports a deleted or missing resume as missing without embedding", async () => {
    state.snapshot = snapshotWith("x", new Date());
    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("missing");

    state.snapshot = { ...snapshotWith("x"), resume: undefined };
    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("missing");
    expect(embeddingApi.generateEmbeddings).not.toHaveBeenCalled();
  });

  it("removes stored vectors when the resume has no content left", async () => {
    await ensureResumeEmbeddings(RESUME_ID);
    state.snapshot = { ...snapshotWith(""), skills: [] };

    expect(await ensureResumeEmbeddings(RESUME_ID)).toBe("missing");
    expect(state.deleted).toBe(1);
  });

  it("runs refreshes of the same resume one after the other", async () => {
    const results = await Promise.all([
      ensureResumeEmbeddings(RESUME_ID),
      ensureResumeEmbeddings(RESUME_ID),
      ensureResumeEmbeddings(RESUME_ID),
    ]);

    expect(state.maxActive).toBe(1);
    expect(results).toEqual(["updated", "skipped", "skipped"]);
  });
});

describe("refreshResumeEmbedding", () => {
  it("reports provider failures as skipped instead of throwing", async () => {
    embeddingApi.generateEmbeddings.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:11434"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(ensureResumeEmbeddings(RESUME_ID)).rejects.toThrow("ECONNREFUSED");
    expect(await refreshResumeEmbedding(RESUME_ID)).toBe("skipped");
  });
});
