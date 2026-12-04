import { env } from "@/config/env";

import type { CanonicalJob } from "../../pipeline/schemas/canonicalJob.schema.js";

import { embeddingRepository } from "../../embeddings/embedding.repository.js";
import { jobRepository } from "../../pipeline/repositories/job.repository.js";
import { recommendationRepository } from "../repositories/recommendation.repository.js";
import {
  hybridScore,
  matchReasons,
  SECTION_TARGETS,
  semanticFit,
  skillOverlap,
  technicalSkills,
  type MatchBand,
  type ResumeChunkType,
  type SectionSimilarities,
} from "../scoring.js";
import { compareJobsDateFirst } from "../sortPostedDate.js";

/** Nearest job sections fetched per resume section to build the candidate set. */
const CANDIDATES_PER_SECTION = 50;

const MAX_RECOMMENDATIONS = 20;

export interface ResumeChunkVector {
  chunkType: string;
  embedding: number[];
}

export interface RecommendedJob {
  jobId: string;

  /** 0-100, see recommendation/scoring.ts */
  matchPercentage: number;

  title: string;

  company: string;

  location: string;

  canonical: CanonicalJob;

  jobUrl: string | null;

  postedAt: Date | null;

  matchedSkills: string[];

  missingSkills: string[];

  matchReasons: string[];

  breakdown: {
    band: MatchBand;
    skillCoverage: number;
    semanticFit: number;
    requiredSkills: number;
  };
}

function isResumeChunkType(type: string): type is ResumeChunkType {
  return Object.prototype.hasOwnProperty.call(SECTION_TARGETS, type);
}

class RecommendationService {
  /** Jobs for a stored resume. resumeSkills: the resume's technical skills. */
  async recommend(resumeId: string, resumeSkills: readonly string[]): Promise<RecommendedJob[]> {
    const chunks = await embeddingRepository.findByResumeId(resumeId);
    return this.rank(chunks, resumeSkills);
  }

  /**
   * Ranks jobs for a resume's section embeddings and skills:
   * 1. candidates: the nearest job sections for every resume section;
   * 2. the best similarity per resume section for every candidate;
   * 3. hybrid score (skill overlap first, calibrated semantic fit second).
   */
  async rank(
    chunks: readonly ResumeChunkVector[],
    resumeSkills: readonly string[],
    limit = MAX_RECOMMENDATIONS,
  ): Promise<RecommendedJob[]> {
    const sections = chunks.filter((chunk): chunk is ResumeChunkVector & { chunkType: ResumeChunkType } =>
      isResumeChunkType(chunk.chunkType),
    );
    if (sections.length === 0) return [];

    const candidateIds = new Set<string>();
    for (const chunk of sections) {
      const hits = await recommendationRepository.findSimilarJobChunks(
        chunk.embedding,
        SECTION_TARGETS[chunk.chunkType],
        CANDIDATES_PER_SECTION,
      );
      for (const hit of hits) candidateIds.add(hit.jobId);
    }
    if (candidateIds.size === 0) return [];
    const ids = [...candidateIds];

    const similarities = new Map<string, SectionSimilarities>();
    for (const chunk of sections) {
      const rows = await recommendationRepository.bestSimilarityByJob(
        chunk.embedding,
        SECTION_TARGETS[chunk.chunkType],
        ids,
      );
      for (const row of rows) {
        const current = similarities.get(row.jobId) ?? {};
        current[chunk.chunkType] = Math.max(current[chunk.chunkType] ?? 0, row.similarity);
        similarities.set(row.jobId, current);
      }
    }

    const resumeSections = new Set(sections.map((chunk) => chunk.chunkType));
    const jobs = await jobRepository.findManyWithRawJob(ids);

    return jobs
      .map((job): RecommendedJob => {
        const canonical = job.canonicalData as CanonicalJob;
        const overlap = skillOverlap(resumeSkills, technicalSkills(canonical.skills));
        const scored = hybridScore({
          overlap,
          semanticFit: semanticFit(similarities.get(job.id) ?? {}, resumeSections),
          resumeSkillCount: resumeSkills.length,
        });

        const location = [canonical.location?.city, canonical.location?.state, canonical.location?.country]
          .filter(Boolean)
          .join(", ");

        return {
          jobId: job.id,
          matchPercentage: scored.score,
          title: canonical.job.title,
          company: canonical.company.name,
          location: location || "Unknown",
          canonical,
          jobUrl: job.rawJob?.jobUrl ?? null,
          postedAt: job.rawJob?.scrapedAt ?? null,
          matchedSkills: overlap.matched,
          missingSkills: overlap.missing,
          matchReasons: matchReasons(overlap, scored),
          breakdown: {
            band: scored.band,
            skillCoverage: Number(scored.skillCoverage.toFixed(3)),
            semanticFit: Number(scored.semanticFit.toFixed(3)),
            requiredSkills: overlap.required,
          },
        };
      })
      .filter((job) => job.matchedSkills.length >= env.jobMinMatchedSkills)
      .sort((a, b) =>
        compareJobsDateFirst(
          { matchScore: a.matchPercentage, matchedSkills: a.matchedSkills, postedAt: a.postedAt },
          { matchScore: b.matchPercentage, matchedSkills: b.matchedSkills, postedAt: b.postedAt },
        ),
      )
      .slice(0, limit);
  }
}

export const recommendationService = new RecommendationService();
