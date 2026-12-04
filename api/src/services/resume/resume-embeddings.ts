/**
 * Resume embeddings come from the job suggestion pipeline: each resume is
 * embedded section by section (job_suggestor.resume_embeddings), the same way
 * jobs are, so resumes can be matched against jobs and against each other.
 * This module keeps the names the resume routes already use.
 */
export {
  findSimilarResumes,
  refreshResumeEmbedding,
  type ResumeEmbeddingStatus,
  type SimilarResume,
} from "@/modules/jobs/embeddings/resumeEmbedding.service";