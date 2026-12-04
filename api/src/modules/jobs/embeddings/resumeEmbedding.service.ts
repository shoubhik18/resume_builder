import { createHash } from "crypto";

import { and, desc, eq, isNull } from "drizzle-orm";

import { db as gethiredDb, sqlClient } from "@/db";
import { resumes } from "@/db/schema";
import { getResumeSnapshot } from "@/services/resume/resume-snapshot";

import { db } from "../db/client.js";
import { resumeEmbeddings } from "../db/schema.js";
import { fromResumeSnapshot } from "../resumes/fromResumeSnapshot.js";
import { embeddingRepository } from "./embedding.repository.js";
import { embeddingService } from "./embedding.service.js";

import type { ResumeChunk } from "./types.js";

export type ResumeEmbeddingStatus = "missing" | "skipped" | "updated";

export type SimilarResume = {
  id: string;
  name: string;
  similarity: number;
};

/** How many of a user's resumes the similar-resumes view compares. */
const MAX_COMPARED_RESUMES = 20;

/** Same model and same section text give the same hash, so the refresh is skipped. */
export function resumeContentHash(model: string, chunks: ResumeChunk[]): string {
  const hash = createHash("sha256").update(model);
  for (const chunk of chunks) {
    hash.update(`\n\u0000${chunk.chunkType}\n${chunk.chunkContent}`);
  }
  return hash.digest("hex");
}

async function refresh(resumeId: string): Promise<ResumeEmbeddingStatus> {
  const snapshot = await getResumeSnapshot(resumeId);
  if (!snapshot.resume || snapshot.resume.deletedAt) return "missing";

  const chunks = embeddingService.format(fromResumeSnapshot(snapshot));
  if (chunks.length === 0) {
    // Nothing left to embed: drop vectors of content that no longer exists.
    await db.delete(resumeEmbeddings).where(eq(resumeEmbeddings.resumeId, resumeId));
    return "missing";
  }

  const model = embeddingService.model;
  const contentHash = resumeContentHash(model, chunks);

  const [stored] = await db
    .select({ contentHash: resumeEmbeddings.contentHash, model: resumeEmbeddings.model })
    .from(resumeEmbeddings)
    .where(eq(resumeEmbeddings.resumeId, resumeId))
    .limit(1);
  if (stored?.contentHash === contentHash && stored.model === model) return "skipped";

  const vectors = await embeddingService.generateEmbeddings(chunks);
  await embeddingRepository.replaceEmbeddings(resumeId, chunks, vectors, { model, contentHash });
  return "updated";
}

const inFlight = new Map<string, Promise<ResumeEmbeddingStatus>>();

/**
 * Embeds a GetHired resume section by section when its content or the
 * embedding model changed. Refreshes of the same resume run one after the
 * other (edits fire them in quick succession). Throws when the provider or
 * the database fails.
 */
export function ensureResumeEmbeddings(resumeId: string): Promise<ResumeEmbeddingStatus> {
  const previous = inFlight.get(resumeId);
  const next = (previous ? previous.then(noop, noop) : Promise.resolve()).then(() => refresh(resumeId));
  inFlight.set(resumeId, next);
  const cleanup = () => {
    if (inFlight.get(resumeId) === next) inFlight.delete(resumeId);
  };
  next.then(cleanup, cleanup);
  return next;
}

function noop() {}

let embeddingOutageLogged = false;

/** Like ensureResumeEmbeddings, but never throws: failures are logged and reported as "skipped". */
export async function refreshResumeEmbedding(resumeId: string): Promise<ResumeEmbeddingStatus> {
  try {
    return await ensureResumeEmbeddings(resumeId);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/fetch failed|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|GEMINI_EMBEDDING_NOT_CONFIGURED|Gemini embeddings failed/i.test(message)) {
      if (!embeddingOutageLogged) {
        embeddingOutageLogged = true;
        console.warn("Resume embeddings skipped: Gemini embeddings are not configured or could not be reached. Similar-resume matching waits until that succeeds.");
      }
      return "skipped";
    }
    console.error("Resume embedding refresh failed:", message);
    return "skipped";
  }
}

/**
 * The user's other resumes ranked by similarity to this one: for every section
 * of this resume, the closest section of the same type in the other resume;
 * the score is the average over this resume's sections (a missing type counts 0).
 */
export async function findSimilarResumes(resumeId: string, userId: string, limit = 5): Promise<SimilarResume[]> {
  await refreshResumeEmbedding(resumeId);

  const others = await gethiredDb
    .select({ id: resumes.id })
    .from(resumes)
    .where(and(eq(resumes.userId, userId), isNull(resumes.deletedAt)))
    .orderBy(desc(resumes.updatedAt))
    .limit(MAX_COMPARED_RESUMES);
  for (const other of others) {
    if (other.id !== resumeId) await refreshResumeEmbedding(other.id);
  }

  const rows = await sqlClient<SimilarResume[]>`
    WITH target AS (
      SELECT id, "chunkType", embedding
      FROM job_suggestor.resume_embeddings
      WHERE "resumeId" = ${resumeId}::uuid
    ),
    best AS (
      SELECT other."resumeId" AS resume_id, t.id AS target_chunk,
             max(1 - (other.embedding <=> t.embedding)) AS similarity
      FROM target t
      JOIN job_suggestor.resume_embeddings other
        ON other."chunkType" = t."chunkType" AND other."resumeId" <> ${resumeId}::uuid
      JOIN resumes r
        ON r.id = other."resumeId" AND r.user_id = ${userId}::uuid AND r.deleted_at IS NULL
      GROUP BY other."resumeId", t.id
    )
    SELECT r.id, r.name, (sum(b.similarity) / (SELECT count(*) FROM target))::float8 AS similarity
    FROM best b
    JOIN resumes r ON r.id = b.resume_id
    GROUP BY r.id, r.name
    ORDER BY similarity DESC
    LIMIT ${limit}
  `;

  return rows.map((row) => ({ id: row.id, name: row.name, similarity: Number(row.similarity) }));
}
