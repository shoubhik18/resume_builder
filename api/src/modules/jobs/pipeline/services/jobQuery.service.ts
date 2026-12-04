import { ApiError } from "../../utils/apiError.js";

import type { CanonicalJob } from "../schemas/canonicalJob.schema.js";

import { findIngestedById } from "../../ingestion/ingestedJob.repository.js";
import { jobRepository } from "../repositories/job.repository.js";

class JobQueryService {
  async getById(jobId: string) {
    const ingested = await findIngestedById(jobId);
    if (ingested) {
      return {
        id: ingested.id,
        job: {
          title: ingested.title,
          summary: ingested.description.slice(0, 280) || null,
          description: ingested.description,
          employmentType: ingested.employmentType,
          workMode: ingested.workMode,
        },
        company: { name: ingested.company },
        location: ingested.location ? { city: ingested.location } : undefined,
        skills: { technical: ingested.skills ?? [] },
        compensation: ingested.compensationText
          ? {
              currency: "INR",
              minimumSalary: ingested.salaryMinInr,
              maximumSalary: ingested.salaryMaxInr,
            }
          : undefined,
        jobUrl: ingested.applyUrl,
        publisher: ingested.publisher,
        source: ingested.source,
        createdAt: ingested.createdAt,
      };
    }

    const job = await jobRepository.findById(jobId);

    if (!job) {
      throw new ApiError(404, "Job not found");
    }

    const canonical = job.canonicalData as CanonicalJob;

    
    return {
      id: job.id,

      job: canonical.job,

      company: canonical.company,

      location: canonical.location,

      requirements: canonical.requirements,

      skills: canonical.skills,

      responsibilities: canonical.responsibilities,

      compensation: canonical.compensation,

      benefits: canonical.benefits,

      metadata: canonical.metadata,

      jobUrl: job.rawJob?.jobUrl ?? null,

      createdAt: job.createdAt,
    };
  }
}

export const jobQueryService = new JobQueryService();
