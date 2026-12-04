import { beforeEach, describe, expect, it, vi } from "vitest";

const repos = vi.hoisted(() => ({
  findByResumeId: vi.fn(),
  findSimilarJobChunks: vi.fn(),
  bestSimilarityByJob: vi.fn(),
  findManyWithRawJob: vi.fn(),
}));

vi.mock("../../embeddings/embedding.repository.js", () => ({
  embeddingRepository: { findByResumeId: repos.findByResumeId },
}));
vi.mock("../repositories/recommendation.repository.js", () => ({
  recommendationRepository: {
    findSimilarJobChunks: repos.findSimilarJobChunks,
    bestSimilarityByJob: repos.bestSimilarityByJob,
  },
}));
vi.mock("../../pipeline/repositories/job.repository.js", () => ({
  jobRepository: { findManyWithRawJob: repos.findManyWithRawJob },
}));

const { recommendationService } = await import("./recommendation.service.js");

const RESUME_SKILLS = ["TypeScript", "Node.js", "PostgreSQL", "Docker", "AWS"];

function job(id: string, title: string, skills: Record<string, string[]>) {
  return {
    id,
    canonicalData: {
      job: { title },
      company: { name: "Acme" },
      location: { city: "Pune", country: "India" },
      skills,
    },
    rawJob: { jobUrl: `https://example.com/${id}`, scrapedAt: new Date("2026-11-20T00:00:00Z") },
  };
}

// Raw similarities per job for the resume's summary / experience sections.
const SIMILARITY: Record<string, number> = {
  backend: 0.68, // strong skill overlap, average fit
  sales: 0.74, // no technical skills listed, strong fit
  ml: 0.79, // shares none of the resume's skills, best fit
};

beforeEach(() => {
  Object.values(repos).forEach((fn) => fn.mockReset());
  repos.findSimilarJobChunks.mockResolvedValue(Object.keys(SIMILARITY).map((jobId) => ({ jobId, chunkType: "JOB_SUMMARY", chunkIndex: 0, similarity: 0 })));
  repos.bestSimilarityByJob.mockImplementation(async (_embedding: number[], _types: string[], ids: string[]) =>
    ids.map((jobId) => ({ jobId, similarity: SIMILARITY[jobId] ?? 0 })),
  );
  repos.findManyWithRawJob.mockResolvedValue([
    job("backend", "Backend Engineer", { languages: ["TypeScript"], backend: ["Node.js"], database: ["PostgreSQL"], devops: ["Kubernetes"] }),
    job("sales", "Account Manager", { softSkills: ["Negotiation"] }),
    job("ml", "ML Engineer", { languages: ["Python"], ai: ["PyTorch", "TensorFlow"] }),
  ]);
});

const chunks = [
  { chunkType: "SUMMARY", embedding: [0.1] },
  { chunkType: "SKILLS", embedding: [0.2] },
  { chunkType: "EXPERIENCE", embedding: [0.3] },
];

describe("recommendationService.rank", () => {
  it("ranks skill evidence first: zero-overlap jobs never outrank matching ones", async () => {
    const ranked = await recommendationService.rank(chunks, RESUME_SKILLS);

    expect(ranked.map((r) => [r.jobId, r.matchPercentage, r.breakdown.band])).toEqual([
      ["backend", 81, "skills_matched"], // 40 + 60 * (0.7 * 3/4 + 0.3 * 0.52)
      ["sales", 46, "skills_unknown"], // 60 * 0.76
      ["ml", 29, "no_skill_match"], // 30 * 0.96
    ]);
    expect(ranked[0]).toMatchObject({
      matchedSkills: ["TypeScript", "Node.js", "PostgreSQL"],
      missingSkills: ["Kubernetes"],
      matchReasons: ["Matches 3 of 4 listed skills", "Your summary and experience partly fit the role"],
      jobUrl: "https://example.com/backend",
      location: "Pune, India",
    });
    expect(ranked[2]?.matchReasons[0]).toBe("None of the job's 3 listed skills are on your resume");
  });

  it("builds candidates per resume section and scores each candidate's best section similarity", async () => {
    await recommendationService.rank(chunks, RESUME_SKILLS);

    expect(repos.findSimilarJobChunks).toHaveBeenCalledTimes(3);
    expect(repos.findSimilarJobChunks).toHaveBeenCalledWith([0.1], ["JOB_SUMMARY", "RESPONSIBILITIES"], 50);
    expect(repos.bestSimilarityByJob).toHaveBeenCalledWith([0.3], ["RESPONSIBILITIES", "REQUIREMENTS", "JOB_SUMMARY"], ["backend", "sales", "ml"]);
    expect(repos.findManyWithRawJob).toHaveBeenCalledWith(["backend", "sales", "ml"]);
  });

  it("falls back to the skills embedding for a skills-only resume", async () => {
    const ranked = await recommendationService.rank([{ chunkType: "SKILLS", embedding: [0.2] }], RESUME_SKILLS);

    expect(ranked[0]).toMatchObject({ jobId: "backend", breakdown: { band: "skills_matched" } });
    expect(ranked[0]?.breakdown.semanticFit).toBeCloseTo(0.52);
  });

  it("returns nothing for a resume without embeddings", async () => {
    repos.findByResumeId.mockResolvedValue([]);

    expect(await recommendationService.recommend("resume-1", RESUME_SKILLS)).toEqual([]);
    expect(repos.findSimilarJobChunks).not.toHaveBeenCalled();
  });
});
