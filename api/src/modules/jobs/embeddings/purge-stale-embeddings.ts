import { sqlClient } from "@/db";

import { GEMINI_EMBEDDING_MODEL } from "./gemini.provider.js";

/**
 * Drops vectors from the previous embedding model. Job rows have no model
 * column, so they are cleared in the same pass as stale resume rows.
 */
export async function purgeStaleEmbeddings(): Promise<void> {
  const removedResumes = await sqlClient`
    DELETE FROM job_suggestor.resume_embeddings
    WHERE model <> ${GEMINI_EMBEDDING_MODEL}
    RETURNING id
  `;
  if (removedResumes.length === 0) return;

  const removedJobs = await sqlClient`
    DELETE FROM job_suggestor.job_embeddings
    RETURNING id
  `;
  console.log(
    `Cleared ${removedResumes.length} resume embeddings and ${removedJobs.length} job embeddings from the previous embedding model.`,
  );
}
