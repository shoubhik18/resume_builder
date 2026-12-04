import { count, desc, eq } from "drizzle-orm";

import { db as gethiredDb } from "@/db";
import { resumes } from "@/db/schema";
import { getOwnedResumeId, getResumeSnapshot } from "@/services/resume/resume-snapshot";

import { db } from "./db/client.js";
import { ingestedJobs, jobs, rawJobs } from "./db/schema.js";
import { ensureResumeEmbeddings } from "./embeddings/resumeEmbedding.service.js";
import { toJobSummary, toRecommendationJob } from "./jobs.mappers";
import type { JobListQuery } from "./jobs.schema";
import type { JobListResponse, RecommendationsResponse } from "./jobs.types";
import { jobQueryService } from "./pipeline/services/jobQuery.service.js";
import { technicalSkills } from "./recommendation/scoring.js";
import { recommendIndiaJobs, isIndiaIngestionConfigured } from "./ingestion/indiaIngestion.service.js";
import { recommendationService } from "./recommendation/services/recommendation.service.js";
import { fromResumeSnapshot } from "./resumes/fromResumeSnapshot.js";
import { ApiError } from "./utils/apiError.js";

export type RecommendationResult =
  | { status: "ok"; body: RecommendationsResponse }
  | { status: "confirmation_required" };

export class JobsService {
  async listJobs({ limit, offset }: JobListQuery): Promise<JobListResponse> {
    const [ingestedCount] = await db.select({ total: count() }).from(ingestedJobs);
    const ingestedTotal = ingestedCount?.total ?? 0;

    if (ingestedTotal > 0) {
      const [rows, totals] = await Promise.all([
        db
          .select()
          .from(ingestedJobs)
          .orderBy(desc(ingestedJobs.postedAt), desc(ingestedJobs.createdAt))
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(ingestedJobs),
      ]);
      return {
        jobs: rows.map((row) => ({
          id: row.id,
          title: row.title,
          company: row.company,
          location: row.location ?? undefined,
          employmentType: row.employmentType ?? undefined,
          workMode: row.workMode ?? undefined,
          summary: row.description.slice(0, 200) || undefined,
          url: row.applyUrl,
          platform: row.source,
          compensation: row.compensationText ?? undefined,
          postedDate: row.postedAt?.toISOString(),
          skills: row.skills ?? [],
        })),
        total: totals[0]?.total ?? 0,
        limit,
        offset,
      };
    }

    const [rows, totals] = await Promise.all([
      db
        .select({
          id: jobs.id,
          canonical: jobs.canonicalData,
          jobUrl: rawJobs.jobUrl,
          platform: rawJobs.platform,
          scrapedAt: rawJobs.scrapedAt,
        })
        .from(jobs)
        .innerJoin(rawJobs, eq(jobs.rawJobId, rawJobs.id))
        .orderBy(desc(rawJobs.scrapedAt), desc(jobs.id))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(jobs),
    ]);

    return { jobs: rows.map(toJobSummary), total: totals[0]?.total ?? 0, limit, offset };
  }

  /** Full canonical job (the web app's JobDetail shape). Throws a 404 ApiError when absent. */
  async getJob(id: string) {
    return jobQueryService.getById(id);
  }

  /**
   * Jobs that match one of the user's resumes. Like the resume job-matches
   * view, it needs a confirmed experience level first.
   */
  async recommendForResume(resumeId: string, userId: string): Promise<RecommendationResult> {
    if (!(await getOwnedResumeId(resumeId, userId))) {
      throw new ApiError(404, "Resume not found.");
    }

    const [confirmation] = await gethiredDb
      .select({ experienceLevel: resumes.experienceLevel, atsScore: resumes.atsScore })
      .from(resumes)
      .where(eq(resumes.id, resumeId))
      .limit(1);
    if (!confirmation?.experienceLevel || typeof confirmation.atsScore !== "number") {
      return { status: "confirmation_required" };
    }

    const resume = fromResumeSnapshot(await getResumeSnapshot(resumeId));
    const resumeSkills = technicalSkills(resume.skills, [
      ...resume.projects.flatMap((project) => project.technologies),
      ...resume.experience.flatMap((entry) => entry.technologies),
    ]);

    if (isIndiaIngestionConfigured()) {
      const india = await recommendIndiaJobs(resumeId, userId, resume, resumeSkills);
      return {
        status: "ok",
        body: {
          jobs: india.jobs,
          total: india.total,
          ingestionStatus: india.ingestionStatus,
          publishersUsed: india.publishersUsed,
        },
      };
    }

    let recommended: Awaited<ReturnType<typeof recommendationService.recommend>> = [];
    try {
      await ensureResumeEmbeddings(resumeId);
      recommended = await recommendationService.recommend(resumeId, resumeSkills);
    } catch (error) {
      console.warn(
        "Scraped-job recommendations skipped (embeddings unavailable):",
        error instanceof Error ? error.message : error,
      );
    }
    const items = recommended.map(toRecommendationJob);

    return {
      status: "ok",
      body: {
        jobs: items,
        total: items.length,
        ingestionStatus: items.length > 0 ? "ok" : "no_keys",
      },
    };
  }
}

export const jobsService = new JobsService();
